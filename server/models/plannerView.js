import { activeReservation } from "../../shared/availability.js";
import { fieldsOnly } from "../../shared/validation.js";
import { preferences, forecast } from "./planning.js";
import { effort } from "../../shared/effort.js";
import { capacityForWeek } from "../../shared/availability.js";
import { taskSnapshot } from "./taskSnapshot.js";
import { emptyFilters, filterTasks, suggestedMonth, validDeadline } from "../../shared/taskViews.js";
import { summariseWorkload, weekOf } from "../../shared/workload.js";
import { TaskInputError } from "./taskModel.js";

const pageSize = 10;
const analysedTasks = new WeakMap();
const alphabetical = (a, b) =>
  (a.deadline || "").localeCompare(b.deadline || "") ||
  a.title.localeCompare(b.title) ||
  a._id.localeCompare(b._id);

function compareTasks(a, b, sort) {
  const ranks = { high: 0, medium: 1, low: 2 };
  if (sort === "title") return a.title.localeCompare(b.title) || alphabetical(a, b);
  if (sort === "priority") return ranks[a.priority] - ranks[b.priority] || alphabetical(a, b);
  if (sort === "progress") return b.effort.progress - a.effort.progress || alphabetical(a, b);
  if (sort === "effort") return b.effort.remaining - a.effort.remaining || alphabetical(a, b);
  if (sort === "deadline" || sort === "calendar") return alphabetical(a, b);
  return Number(a.status === "completed") - Number(b.status === "completed") || alphabetical(a, b);
}

function pageOf(tasks, requested) {
  const pages = Math.max(1, Math.ceil(tasks.length / pageSize));
  const page = Math.min(requested, pages);
  const start = (page - 1) * pageSize;
  return { items: tasks.slice(start, start + pageSize), page, pages, count: tasks.length, pageSize };
}

function calendarSummary(matches, query, today) {
  const dated = matches.filter((task) => validDeadline(task.deadline));
  const nearestMonth = suggestedMonth(dated, today);
  const month = validDeadline(query.month + "-01") ? query.month : nearestMonth;
  const weekly = query.calMode === "week";
  const period = weekOf(validDeadline(query.calDay) ? query.calDay : today);
  const inMonth = dated
    .filter((task) =>
      weekly ? task.deadline >= period.start && task.deadline <= period.end : task.deadline.startsWith(month),
    )
    .sort((a, b) => compareTasks(a, b, query.sort || "calendar"));
  const days = {};
  for (const task of inMonth) {
    const day = (days[task.deadline] ??= { count: 0, title: task.title });
    day.count++;
  }
  const day =
    validDeadline(query.day) &&
    (weekly ? query.day >= period.start && query.day <= period.end : query.day.startsWith(month))
      ? query.day
      : "";
  return {
    details: { month, day, days, weekly, period, nearestMonth, dated: dated.length },
    tasks: day ? inMonth.filter((task) => task.deadline === day) : inMonth,
  };
}

function calendarSessions(reservations, tasks, calendar) {
  const byId = new Map(tasks.map((t) => [t._id, t]));
  return reservations
    .filter((s) =>
      calendar.weekly
        ? s.day >= calendar.period.start && s.day <= calendar.period.end
        : s.day.startsWith(calendar.month),
    )
    .filter((s) => activeReservation(s, byId))
    .map((s) => ({ ...s, title: byId.get(s.taskId)?.title ?? s.title }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
}

export async function getPlannerView(userId, query) {
  fieldsOnly(query, [
    ...Object.keys(emptyFilters),
    "view",
    "today",
    "minute",
    "zone",
    "page",
    "calMode",
    "calDay",
    "weekDay",
    "month",
    "day",
  ]);
  const { view = "list", today } = query;
  for (const key of ["day", "calDay", "weekDay", "from", "to"])
    if (query[key] && !validDeadline(query[key])) throw new TaskInputError("Use a valid date.");
  if (query.month && !validDeadline(query.month + "-01"))
    throw new TaskInputError("Use a valid calendar month.");
  const choices = {
    calMode: ["week", "month"],
    priority: ["high", "medium", "low"],
    effort: ["short", "long", "missing"],
    sort: ["deadline", "priority", "title", "progress", "effort"],
    status: ["underway", "not-started", "completed"],
    risk: ["On track", "Overdue", "Infeasible", "Limited capacity", "Beyond horizon", "Estimate required"],
    deadline: ["range", "today", "week", "overdue"],
  };
  for (const [key, allowed] of Object.entries(choices))
    if (query[key] && !allowed.includes(query[key]))
      throw new TaskInputError("Choose a valid " + key + " filter.");
  const requested = Number(query.page ?? 1);
  if (
    !["list", "calendar", "workload", "plan", "availability", "overview"].includes(view) ||
    !validDeadline(today) ||
    !Number.isSafeInteger(requested) ||
    requested < 1
  )
    throw new TaskInputError("Invalid planner view or page.");
  const filters = { ...emptyFilters };
  for (const key of Object.keys(filters)) {
    if (query[key] !== undefined && typeof query[key] !== "string") throw new TaskInputError("Invalid filter.");
    if ((query[key]?.length ?? 0) > 400) throw new TaskInputError("Use a shorter filter.");
    filters[key] = query[key] || "";
  }
  const [tasks, prefs] = await Promise.all([taskSnapshot(userId), preferences(userId)]);
  const minute = Number(query.minute ?? 0),
    zone = query.zone || "UTC";
  if (!Number.isInteger(minute) || minute < 0 || minute > 1440 || typeof zone !== "string" || zone.length > 80)
    throw new TaskInputError("Invalid local time.");
  const plan = forecast(tasks, prefs, today, minute, zone);
  let all = analysedTasks.get(plan);
  if (!all) {
    all = tasks.map((task) => ({ ...task, effort: effort(task), analysis: plan.risks.get(task._id) }));
    analysedTasks.set(plan, all);
  }
  const account = {
    total: all.length,
    completed: all.filter((t) => t.status === "completed").length,
    modules: [...new Set(all.map((t) => t.module).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  };
  if (view === "availability")
    return { view, account, items: [], settings: prefs.settings, version: prefs.version, page: 1 };
  if (view === "plan" || view === "overview") {
    const schedule = { ...plan, risks: undefined };
    const attention = all
      .filter((t) => t.analysis && (t.analysis.risk !== "On track" || t.analysis.missing))
      .sort(alphabetical);
    const modules = new Map();
    for (const t of all) {
      const row = modules.get(t.module) ?? { name: t.module, estimated: 0, recorded: 0, remaining: 0 };
      for (const field of ["estimated", "recorded", "remaining"]) row[field] += t.effort[field];
      modules.set(t.module, row);
    }
    const week = weekOf(today);
    const upcoming = all
      .filter((t) => t.status !== "completed" && t.deadline >= today)
      .sort(alphabetical)
      .slice(0, 5);
    return {
      view,
      account,
      schedule,
      version: prefs.version,
      modules: [...modules.values()].sort((a, b) => b.remaining - a.remaining),
      weekCapacity: capacityForWeek(prefs.settings, week.start, week.end),
      overdue: attention.filter((t) => t.deadline < today).length,
      upcoming,
      ...pageOf(attention, requested),
    };
  }
  if (view === "workload") {
    const week = weekOf(validDeadline(query.weekDay) ? query.weekDay : today);
    const { due, ...summary } = summariseWorkload(all, week, today);
    return {
      view,
      account,
      week,
      summary,
      customCapacity: prefs.custom ? capacityForWeek(prefs.settings, week.start, week.end) / 60 : null,
      ...pageOf(due, requested),
    };
  }
  const matches = filterTasks(all, filters, today);
  if (view === "calendar") {
    const { details, tasks } = calendarSummary(matches, query, today);
    return {
      view,
      account,
      matched: matches.length,
      calendar: details,
      sessions: calendarSessions(prefs.reservations, all, details),
      ...pageOf(tasks, requested),
    };
  }
  matches.sort((a, b) => compareTasks(a, b, filters.sort));
  return { view, account, matched: matches.length, ...pageOf(matches, requested) };
}
