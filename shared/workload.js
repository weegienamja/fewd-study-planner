import { moveDay, validDeadline } from "./taskViews.js";

export function weekOf(day) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  const monday = moveDay(day, -((weekday + 6) % 7));
  return { start: monday, end: moveDay(monday, 6), previous: moveDay(monday, -7), next: moveDay(monday, 7) };
}

function hundredths(value) {
  const hours = Number(value);
  return Number.isFinite(hours) && hours > 0 ? Math.round(hours * 100) : 0;
}

export function summariseWorkload(tasks, week, today) {
  const open = tasks.filter(task => task.status !== "completed" && validDeadline(task.deadline))
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title) ||
      (a._id || "").localeCompare(b._id || ""));
  const nearest = (open.find(task => task.deadline >= today) ?? open.at(-1))?.deadline;
  const currentWeek = today >= week.start && today <= week.end;
  const due = open.filter(task => task.deadline <= week.end && (currentWeek || task.deadline >= week.start));
  const completed = tasks.filter(task => task.status === "completed" && validDeadline(task.deadline) &&
    task.deadline >= week.start && task.deadline <= week.end).length;
  const carryover = { count: 0, hours: 0 };
  const modules = new Map();
  let remaining = 0;
  let missing = 0;
  for (const task of due) {
    const name = task.module || "Unassigned";
    const row = modules.get(name) ?? { name, tasks: 0, remaining: 0, missing: 0 };
    const estimate = hundredths(task.estimatedHours);
    const left = Math.max(0, estimate - hundredths(task.actualHours));
    if (task.deadline < week.start) {
      carryover.count++;
      carryover.hours += left;
    }
    row.tasks++;
    row.remaining += left;
    remaining += left;
    if (!estimate) { row.missing++; missing++; }
    modules.set(name, row);
  }
  const rows = [...modules.values()].sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));
  return { due, rows, remaining, missing, nearest, completed, carryover };
}
