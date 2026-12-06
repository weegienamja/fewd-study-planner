import { randomUUID } from "node:crypto";
import { userDB, taskDB } from "../db/database.js";
import {
  activeReservation,
  defaultAvailability,
  periodsFor,
  validateAvailability,
} from "../../shared/availability.js";
import { studyPlan, horizon } from "../../shared/schedule.js";
import { moveDay, validDeadline } from "../../shared/taskViews.js";
import { fieldsOnly, plainText, TaskInputError } from "../../shared/validation.js";
import { TaskConflict } from "./taskModel.js";

export async function preferences(userId) {
  const user = await userDB.findOne(
    { _id: userId },
    { availability: 1, reservations: 1, planVersion: 1, weeklyHours: 1 },
  );
  return {
    settings: user.availability ?? defaultAvailability(user.weeklyHours),
    custom: Boolean(user.availability),
    reservations: user.reservations ?? [],
    version: user.planVersion ?? 0,
  };
}
const forecasts = new WeakMap();
function transitionDates(today, zone) {
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZoneName: "longOffset",
    });
  } catch {
    throw new TaskInputError("Select a valid time zone.");
  }
  const start = Date.parse(today + "T00:00:00Z") - 86400000;
  const changes = new Set();
  let previous;
  for (let n = 0; n < (horizon + 3) * 4; n++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(start + n * 21600000).map((p) => [p.type, p.value]),
    );
    if (previous && previous.timeZoneName !== parts.timeZoneName) {
      let right = start + n * 21600000,
        left = right - 21600000;
      while (right - left > 60000) {
        const middle = left + Math.floor((right - left) / 120000) * 60000;
        const offset = formatter.formatToParts(middle).find((p) => p.type === "timeZoneName").value;
        if (offset === previous.timeZoneName) left = middle;
        else right = middle;
      }
      for (const stamp of [right - 60000, right]) {
        const local = Object.fromEntries(formatter.formatToParts(stamp).map((p) => [p.type, p.value]));
        changes.add([local.year, local.month, local.day].join("-"));
      }
    }
    previous = parts;
  }
  return [...changes].filter((day) => day >= today && day <= moveDay(today, horizon - 1));
}
export function forecast(tasks, prefs, today, minute, zone) {
  const key = [prefs.version, JSON.stringify(prefs.settings), today, minute, zone].join("|");
  const cached = forecasts.get(tasks);
  if (cached?.key === key) return cached.plan;
  const plan = studyPlan(
    tasks,
    prefs.settings,
    prefs.reservations,
    today,
    minute,
    transitionDates(today, zone),
  );
  forecasts.set(tasks, { key, plan });
  return plan;
}
export async function savePlanning(userId, body) {
  fieldsOnly(body, ["version", "action", "settings", "session", "id"]);
  const prefs = await preferences(userId);
  if (!Number.isSafeInteger(body.version) || body.version !== prefs.version)
    throw new TaskConflict("Availability or sessions changed. Reopen this view and try again.");
  const allowed =
    body.action === "availability"
      ? ["version", "action", "settings"]
      : body.action === "remove"
        ? ["version", "action", "id"]
        : ["version", "action", "session", "id"];
  fieldsOnly(body, allowed);
  let update;
  if (body.action === "availability") {
    update = { availability: validateAvailability(body.settings) };
  } else if (body.action === "remove" || body.action === "reserve") {
    if (
      body.id !== undefined &&
      (typeof body.id !== "string" || !prefs.reservations.some((r) => r.id === body.id))
    )
      throw new TaskInputError("Select an existing session.");
    const remaining = prefs.reservations.filter((r) => r.id !== body.id);
    if (body.action === "remove" && !body.id) throw new TaskInputError("Select a session to remove.");
    if (body.action === "reserve") {
      const s = body.session;
      fieldsOnly(s, ["day", "start", "end", "title", "taskId", "partId"]);
      if (
        !validDeadline(s.day) ||
        !Number.isInteger(s.start) ||
        !Number.isInteger(s.end) ||
        s.start < 0 ||
        s.end > 1440 ||
        s.start >= s.end
      )
        throw new TaskInputError("Choose a date and an end time after the start.");
      const taskId = s.taskId ?? "",
        partId = s.partId ?? "";
      if (typeof taskId !== "string" || typeof partId !== "string" || (!taskId && partId))
        throw new TaskInputError("Choose an available task.");
      if (remaining.length >= 500) throw new TaskInputError("Remove an old reservation before adding another.");
      const near = remaining.filter((r) => r.day >= moveDay(s.day, -1) && r.day <= moveDay(s.day, 1));
      const candidateIds = [...new Set(near.map((r) => r.taskId).filter(Boolean))];
      const owners = candidateIds.length
        ? await taskDB.find(
            { userId, _id: { $in: candidateIds }, deletedAt: { $exists: false }, status: { $ne: "completed" } },
            { subtasks: 1 },
          )
        : [];
      const active = new Map(owners.map((t) => [t._id, t]));
      for (const r of near) {
        if (!activeReservation(r, active)) continue;
        const offset = r.day === s.day ? 0 : r.day < s.day ? -1440 : 1440;
        if (s.start < offset + r.end + prefs.settings.rest && offset + r.start < s.end + prefs.settings.rest)
          throw new TaskInputError("This time overlaps another session or its break.");
      }
      let title = "";
      if (taskId) {
        const task = await taskDB.findOne({ _id: taskId, userId, deletedAt: { $exists: false } });
        if (
          !task ||
          task.status === "completed" ||
          (task.subtasks?.length ? !task.subtasks.some((c) => c.id === partId && !c.done) : Boolean(partId))
        )
          throw new TaskInputError("Choose an unfinished task or subtask in your account.");
        if (
          !periodsFor(prefs.settings, s.day).some(([a, b]) => s.start >= a && s.end <= b) ||
          s.end - s.start > prefs.settings.session
        )
          throw new TaskInputError("Choose a session within your availability and preferred duration.");
      } else title = plainText(s.title, "a commitment name", 120);
      remaining.push({
        id: body.id || randomUUID(),
        day: s.day,
        start: s.start,
        end: s.end,
        taskId,
        partId,
        title,
      });
    }
    update = { reservations: remaining };
  } else throw new TaskInputError("Choose a planning action.");
  const version = prefs.version
    ? { planVersion: prefs.version }
    : { $or: [{ planVersion: 0 }, { planVersion: { $exists: false } }] };
  const changed = await userDB.update({ _id: userId, ...version }, { $set: update, $inc: { planVersion: 1 } });
  if (!changed) throw new TaskConflict("The plan changed while saving. Review the latest version.");
  return { version: prefs.version + 1 };
}
