import { taskDB } from "../db/database.js";
import { emptyFilters, filterTasks, suggestedMonth, validDeadline } from "../../shared/taskViews.js";
import { summariseWorkload, weekOf } from "../../shared/workload.js";
import { TaskInputError } from "./taskModel.js";

const pageSize = 10;
const alphabetical = (a, b) => (a.deadline || "").localeCompare(b.deadline || "") ||
  a.title.localeCompare(b.title) || a._id.localeCompare(b._id);

function pageOf(tasks, requested) {
  const pages = Math.max(1, Math.ceil(tasks.length / pageSize));
  const page = Math.min(requested, pages);
  const start = (page - 1) * pageSize;
  return { items: tasks.slice(start, start + pageSize), page, pages, count: tasks.length, pageSize };
}

function calendarSummary(matches, query, today) {
  const dated = matches.filter(task => validDeadline(task.deadline));
  const nearestMonth = suggestedMonth(dated, today);
  const month = validDeadline(query.month + "-01") ? query.month : nearestMonth;
  const inMonth = dated.filter(task => task.deadline.startsWith(month)).sort(alphabetical);
  const days = {};
  for (const task of inMonth) {
    const day = days[task.deadline] ??= { count: 0, title: task.title };
    day.count++;
  }
  const day = validDeadline(query.day) && days[query.day] ? query.day : "";
  return { details: { month, day, days, nearestMonth, dated: dated.length }, tasks: day ? inMonth.filter(task => task.deadline === day) : inMonth };
}

export async function getPlannerView(userId, query) {
  const { view = "list", today } = query;
  const requested = Number(query.page ?? 1);
  if (!["list", "calendar", "workload"].includes(view) || !validDeadline(today) ||
      !Number.isSafeInteger(requested) || requested < 1) throw new TaskInputError("Invalid planner view or page.");
  const filters = { ...emptyFilters };
  for (const key of Object.keys(filters)) {
    if (query[key] !== undefined && typeof query[key] !== "string") throw new TaskInputError("Invalid filter.");
    filters[key] = query[key] || "";
  }
  const all = await taskDB.find({ userId }, { notes: 0, tags: 0, userId: 0, createdAt: 0, updatedAt: 0 });
  const account = { total: all.length, completed: all.filter(t => t.status === "completed").length,
    modules: [...new Set(all.map(t => t.module).filter(Boolean))].sort((a, b) => a.localeCompare(b)) };
  if (view === "workload") {
    const week = weekOf(validDeadline(query.weekDay) ? query.weekDay : today);
    const { due, ...summary } = summariseWorkload(all, week, today);
    return { view, account, week, summary, ...pageOf(due, requested) };
  }
  const matches = filterTasks(all, filters, today);
  if (view === "calendar") {
    const { details, tasks } = calendarSummary(matches, query, today);
    return { view, account, matched: matches.length, calendar: details, ...pageOf(tasks, requested) };
  }
  matches.sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed") || alphabetical(a, b));
  return { view, account, matched: matches.length, ...pageOf(matches, requested) };
}
