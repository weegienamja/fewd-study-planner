import { effort } from "./effort.js";
import { moveDay, validDeadline } from "./taskViews.js";

export function weekOf(day) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  const monday = moveDay(day, -((weekday + 6) % 7));
  return { start: monday, end: moveDay(monday, 6), previous: moveDay(monday, -7), next: moveDay(monday, 7) };
}

export function summariseWorkload(tasks, week, today) {
  const open = tasks
    .filter((task) => task.status !== "completed" && validDeadline(task.deadline))
    .sort(
      (a, b) =>
        a.deadline.localeCompare(b.deadline) ||
        a.title.localeCompare(b.title) ||
        (a._id || "").localeCompare(b._id || ""),
    );
  const nearest = (open.find((task) => task.deadline >= today) ?? open.at(-1))?.deadline;
  const currentWeek = today >= week.start && today <= week.end;
  const due = open.filter((task) => task.deadline <= week.end && (currentWeek || task.deadline >= week.start));
  const completed = tasks.filter(
    (task) =>
      task.status === "completed" &&
      validDeadline(task.deadline) &&
      task.deadline >= week.start &&
      task.deadline <= week.end,
  ).length;
  const carryover = { count: 0, hours: 0 };
  const modules = new Map();
  let remaining = 0;
  let missing = 0;
  for (const task of due) {
    const name = task.module || "Unassigned";
    const row = modules.get(name) ?? { name, tasks: 0, remaining: 0, missing: 0 };
    const { remaining: left, missing: unknown } = effort(task);
    if (task.deadline < week.start) {
      carryover.count++;
      carryover.hours += left;
    }
    row.tasks++;
    row.remaining += left;
    remaining += left;
    if (unknown) {
      row.missing++;
      missing++;
    }
    modules.set(name, row);
  }
  const rows = [...modules.values()].sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));
  return { due, rows, remaining, missing, nearest, completed, carryover };
}
