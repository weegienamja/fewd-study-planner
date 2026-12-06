import { moveDay, validDeadline } from "./taskViews.js";
import { fieldsOnly, TaskInputError } from "./validation.js";
export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const clockTime = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
export function defaultAvailability(hours) {
  const minutes = Math.round((hours ?? 10) * 60);
  const days = minutes > 5 * 1440 ? 7 : 5;
  const week = weekdays.map((_, index) => {
    const length = index < days ? Math.floor(minutes / days) + Number(index < minutes % days) : 0;
    const start = Math.min(16 * 60, 1440 - length);
    return length ? [[start, start + length]] : [];
  });
  return { week, exceptions: {}, session: 50, rest: 10 };
}
export function periodsFor(settings, day) {
  return settings.exceptions[day] ?? settings.week[(new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7];
}
export function capacityForWeek(settings, start, end) {
  let total = 0;
  for (let day = start; day <= end; ) {
    for (const [a, b] of periodsFor(settings, day)) total += b - a;
    if (day === end) break;
    day = moveDay(day, 1);
  }
  return total;
}
function validatePeriods(periods) {
  if (!Array.isArray(periods) || periods.length > 8)
    throw new TaskInputError("Use up to eight periods per day.");
  let end = 0;
  for (const pair of periods) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every(Number.isInteger) ||
      pair[0] < end ||
      pair[0] >= pair[1] ||
      pair[1] > 1440
    )
      throw new TaskInputError("Enter ordered, separate time periods between 00:00 and 24:00.");
    end = pair[1];
  }
}
export function validateAvailability(settings) {
  fieldsOnly(settings, ["week", "exceptions", "session", "rest"]);
  if (
    !Array.isArray(settings.week) ||
    settings.week.length !== 7 ||
    !Number.isInteger(settings.session) ||
    settings.session < 5 ||
    settings.session > 240 ||
    !Number.isInteger(settings.rest) ||
    settings.rest < 0 ||
    settings.rest > 120
  )
    throw new TaskInputError(
      "Use seven weekdays, sessions of 5 to 240 minutes and breaks of 0 to 120 minutes.",
    );
  settings.week.forEach(validatePeriods);
  if (
    !settings.exceptions ||
    typeof settings.exceptions !== "object" ||
    Array.isArray(settings.exceptions) ||
    Object.keys(settings.exceptions).length > 120
  )
    throw new TaskInputError("Use up to 120 dated exceptions.");
  for (const [day, periods] of Object.entries(settings.exceptions)) {
    if (!validDeadline(day)) throw new TaskInputError("Enter a valid exception date.");
    validatePeriods(periods);
  }
  return settings;
}
export function activeReservation(item, byId) {
  if (!item.taskId) return true;
  const task = byId.get(item.taskId);
  return Boolean(
    task &&
      task.status !== "completed" &&
      (!item.partId || task.subtasks?.some((c) => c.id === item.partId && !c.done)),
  );
}
