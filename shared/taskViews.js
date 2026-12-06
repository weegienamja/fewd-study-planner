// Deadlines are calendar dates. UTC arithmetic keeps them on the same day in every time zone.
export function validDeadline(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function localDay(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export const emptyFilters = {
  search: "",
  module: "",
  status: "",
  deadline: "",
  from: "",
  to: "",
  priority: "",
  risk: "",
  effort: "",
  sort: "",
};

export function moveDay(day, offset) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  if (date.getUTCFullYear() < 1) return "0001-01-01";
  if (date.getUTCFullYear() > 9999) return "9999-12-31";
  return date.toISOString().slice(0, 10);
}

export function invalidRange(filters) {
  return filters.deadline === "range" && filters.from && filters.to && filters.from > filters.to;
}

export function filterTasks(tasks, filters, today) {
  if (invalidRange(filters)) return [];
  const terms = filters.search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let from = "";
  let to = "";
  if (filters.deadline === "today" || filters.deadline === "week") {
    from = today;
    to = filters.deadline === "week" ? moveDay(today, 6) : today;
  } else if (filters.deadline === "range") {
    from = filters.from;
    to = filters.to;
  }

  return tasks.filter((task) => {
    const status = task.status ?? "not-started";
    if (filters.status && status !== filters.status) return false;
    if (filters.priority && task.priority !== filters.priority) return false;
    if (filters.risk && task.analysis?.risk !== filters.risk) return false;
    if (filters.effort === "missing" && !task.effort?.missing) return false;
    if (filters.effort === "short" && (task.effort?.missing || task.effort?.remaining > 200)) return false;
    if (filters.effort === "long" && task.effort?.remaining <= 200) return false;
    if (filters.module && task.module !== filters.module) return false;
    if (filters.deadline) {
      if (!validDeadline(task.deadline)) return false;
      if (filters.deadline === "overdue" && (task.deadline >= today || status === "completed")) return false;
      if ((from && task.deadline < from) || (to && task.deadline > to)) return false;
    }
    const text = [task.title, task.module, task.description].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

export function suggestedMonth(tasks, today) {
  const month = today.slice(0, 7);
  let next = "";
  let last = "";
  for (const { deadline } of tasks) {
    if (!validDeadline(deadline)) continue;
    if (deadline.startsWith(month)) return month;
    if (deadline > today && (!next || deadline < next)) next = deadline;
    if (deadline < today && deadline > last) last = deadline;
  }
  return (next || last || today).slice(0, 7);
}

export function adjacentMonth(month, offset) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function calendarWeeks(month) {
  const first = new Date(month + "-01T00:00:00Z");
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const daysInMonth = last.getUTCDate();
  const weeks = [];
  for (let start = 1 - mondayOffset; start <= daysInMonth; start += 7) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const day = start + i;
        return day < 1 || day > daysInMonth ? "" : month + "-" + String(day).padStart(2, "0");
      }),
    );
  }
  return weeks;
}
