import { validDeadline } from "./taskViews.js";

function moveDay(day, offset) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  if (date.getUTCFullYear() < 1) return "0001-01-01";
  if (date.getUTCFullYear() > 9999) return "9999-12-31";
  return date.toISOString().slice(0, 10);
}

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
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title));
  const nearest = (open.find(task => task.deadline >= today) ?? open.at(-1))?.deadline;
  const due = open.filter(task => task.deadline >= week.start && task.deadline <= week.end);
  const modules = new Map();
  let remaining = 0;
  let missing = 0;
  for (const task of due) {
    const name = task.module || "Unassigned";
    const row = modules.get(name) ?? { name, tasks: 0, remaining: 0, missing: 0 };
    const estimate = hundredths(task.estimatedHours);
    const left = Math.max(0, estimate - hundredths(task.actualHours));
    row.tasks++;
    row.remaining += left;
    remaining += left;
    if (!estimate) { row.missing++; missing++; }
    modules.set(name, row);
  }
  const rows = [...modules.values()].sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));
  return { due, rows, remaining, missing, nearest };
}
