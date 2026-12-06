import { useState } from "react";
import { adjacentMonth, calendarWeeks, suggestedMonth, validDeadline } from "../taskViews";
import TaskList from "./TaskList";

const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" });
const dateLabel = (iso, formatter) => formatter.format(new Date(iso + "T00:00:00Z"));

export default function TaskCalendar({ tasks, month, today, onMonth, emptyMessage, ...actions }) {
  const [selected, setSelected] = useState("");
  const dated = tasks.filter((task) => validDeadline(task.deadline));
  const inMonth = dated.filter((task) => task.deadline.slice(0, 7) === month)
    .sort((a, b) => a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title));
  const byDay = new Map();
  for (const task of inMonth) {
    if (!byDay.has(task.deadline)) byDay.set(task.deadline, []);
    byDay.get(task.deadline).push(task);
  }
  const selectedDay = byDay.has(selected) ? selected : "";
  const monthName = dateLabel(month + "-01", monthFormat);

  function changeMonth(value) {
    if (!validDeadline(value + "-01")) return;
    setSelected("");
    onMonth(value);
  }

  return (
    <div className="calendar">
      <div className="calendar-nav">
        <input aria-label="Calendar month" type="month" min="0001-01" max="9999-12" value={month}
          onChange={(event) => changeMonth(event.target.value)} />
        <div role="group" aria-label="Calendar navigation">
          <button type="button" className="secondary" aria-label="Previous month" disabled={month === "0001-01"}
            onClick={() => changeMonth(adjacentMonth(month, -1))}>‹</button>
          <button type="button" className="secondary" onClick={() => changeMonth(today.slice(0, 7))}>Today</button>
          <button type="button" className="secondary" aria-label="Next month" disabled={month === "9999-12"}
            onClick={() => changeMonth(adjacentMonth(month, 1))}>›</button>
        </div>
      </div>
      <table className="month-grid" aria-label={monthName + " deadlines"}>
        <thead><tr>{weekdayNames.map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead>
        <tbody>
          {calendarWeeks(month).map((week) => <tr key={week.find(Boolean)}>
            {week.map((date, column) => {
              if (!date) return <td key={column} className="outside-month" />;
              const entries = byDay.get(date) || [];
              const number = Number(date.slice(-2));
              const count = entries.length;
              const dayLabel = dateLabel(date, dayFormat);
              return <td key={column} className={date === today ? "is-today" : undefined}>
                {count ? <button type="button" className="day-with-tasks" aria-current={date === today ? "date" : undefined}
                  aria-pressed={date === selectedDay} aria-label={`${dayLabel}, ${count} ${count === 1 ? "task" : "tasks"}`}
                  onClick={() => setSelected(date === selectedDay ? "" : date)}>
                  <span className="day-number">{number}</span>
                  <span className="day-task-title">{entries[0].title}</span>
                  {count > 1 && <span className="extra-tasks">+{count - 1} more</span>}
                  <span className="day-count" aria-hidden="true">{count}</span>
                </button> : <time className="day-number" dateTime={date} aria-current={date === today ? "date" : undefined}>{number}</time>}
              </td>;
            })}
          </tr>)}
        </tbody>
      </table>
      {inMonth.length > 0 ? <>
        <div className="agenda-heading">
          <h3>{selectedDay ? dateLabel(selectedDay, dayFormat) : monthName + " deadlines"}</h3>
          {selectedDay && <button type="button" className="secondary" onClick={() => setSelected("")}>Show whole month</button>}
        </div>
        <TaskList tasks={selectedDay ? byDay.get(selectedDay) : inMonth} {...actions} />
      </> : <div className="month-empty">
        <p className="empty">{tasks.length ? "No matching deadlines in " + monthName + "." : emptyMessage}</p>
        {dated.length > 0 && <button type="button" className="secondary" onClick={() => changeMonth(suggestedMonth(dated, today))}>Go to a matching deadline</button>}
      </div>}
      {dated.length < tasks.length && <p className="empty">Tasks without a valid deadline appear in the list view.</p>}
    </div>
  );
}
