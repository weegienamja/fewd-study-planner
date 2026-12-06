import { useContext, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { moveDay, adjacentMonth, calendarWeeks, validDeadline } from "../../../shared/taskViews.js";
import { clockTime } from "../../../shared/availability.js";
import TaskList from "./TaskList";

const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" });
const dateLabel = (iso, formatter) => formatter.format(new Date(iso + "T00:00:00Z"));

export default function TaskCalendar({ data, today, changeQuery, emptyMessage, onAddDate, ...actions }) {
  const { userId, refresh } = useContext(AuthContext);
  const [exportError, setExportError] = useState("");
  async function download() {
    setExportError("");
    try {
      const response = await fetch("/api/tasks/calendar.ics", {
        headers: { "X-Planner-Account": userId },
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 401) {
        await refresh();
        return;
      }
      if (!response.ok || !response.headers.get("content-type")?.includes("text/calendar"))
        throw new Error("The server could not export the calendar.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "study-planner.ics";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setExportError(err.message);
    }
  }
  const { month, day: selectedDay, days, nearestMonth, dated, weekly, period } = data.calendar;
  const setSelected = (day) => changeQuery({ month, day });
  const monthName = dateLabel(month + "-01", monthFormat);

  function changeMonth(value) {
    if (!validDeadline(value + "-01")) return;
    changeQuery({ month: value, day: "" });
  }

  return (
    <div className="calendar">
      <div className="calendar-nav">
        <label>
          Calendar interval
          <select
            value={weekly ? "week" : "month"}
            onChange={(e) =>
              changeQuery({
                calMode: e.target.value,
                calDay: selectedDay || today,
                month: weekly ? period.start.slice(0, 7) : month,
                day: "",
              })
            }
          >
            <option value="month">Month</option>
            <option value="week">Week</option>
          </select>
        </label>
        <button type="button" className="secondary" onClick={download}>
          Export calendar (.ics)
        </button>
        {exportError && <p role="alert">{exportError}</p>}
      </div>
      {weekly ? (
        <div className="calendar-nav">
          <button
            className="secondary"
            disabled={period.start === "0001-01-01"}
            onClick={() => changeQuery({ calDay: period.previous, day: "" })}
          >
            Previous week
          </button>
          <strong>
            {period.start} to {period.end}
          </strong>
          <button
            className="secondary"
            disabled={period.end === "9999-12-31"}
            onClick={() => changeQuery({ calDay: period.next, day: "" })}
          >
            Next week
          </button>
          <button className="secondary" onClick={() => changeQuery({ calDay: today, day: "" })}>
            Today
          </button>
        </div>
      ) : (
        <div className="calendar-nav">
          <input
            aria-label="Calendar month"
            type="month"
            min="0001-01"
            max="9999-12"
            value={month}
            onChange={(event) => changeMonth(event.target.value)}
          />
          <div role="group" aria-label="Calendar navigation">
            <button
              type="button"
              className="secondary"
              aria-label="Previous month"
              disabled={month === "0001-01"}
              onClick={() => changeMonth(adjacentMonth(month, -1))}
            >
              ‹
            </button>
            <button type="button" className="secondary" onClick={() => changeMonth(today.slice(0, 7))}>
              Today
            </button>
            <button
              type="button"
              className="secondary"
              aria-label="Next month"
              disabled={month === "9999-12"}
              onClick={() => changeMonth(adjacentMonth(month, 1))}
            >
              ›
            </button>
          </div>
        </div>
      )}
      <table className="month-grid" aria-label={monthName + " deadlines"}>
        <thead>
          <tr>
            {weekdayNames.map((day) => (
              <th scope="col" key={day}>
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(weekly
            ? [
                Array.from({ length: 7 }, (_, i) =>
                  i && moveDay(period.start, i) === moveDay(period.start, i - 1)
                    ? ""
                    : moveDay(period.start, i),
                ),
              ]
            : calendarWeeks(month)
          ).map((week) => (
            <tr key={week.find(Boolean)}>
              {week.map((date, column) => {
                if (!date) return <td key={column} className="outside-month" />;
                const number = Number(date.slice(-2));
                const count = days[date]?.count || 0;
                const sessions = data.sessions.filter((s) => s.day === date).length;
                const dayLabel = dateLabel(date, dayFormat);
                return (
                  <td key={column} className={date === today ? "is-today" : undefined}>
                    {count || sessions ? (
                      <button
                        type="button"
                        className="day-with-tasks"
                        aria-current={date === today ? "date" : undefined}
                        aria-pressed={date === selectedDay}
                        aria-label={`${dayLabel}, ${count} ${count === 1 ? "task" : "tasks"}${sessions ? ", " + sessions + " study sessions" : ""}`}
                        onClick={() => setSelected(date === selectedDay ? "" : date)}
                      >
                        <span className="day-number">{number}</span>
                        <span className="day-task-title">{days[date]?.title}</span>
                        {sessions > 0 && (
                          <span className="extra-tasks">
                            {sessions} study {sessions === 1 ? "session" : "sessions"}
                          </span>
                        )}
                        {count > 1 && <span className="extra-tasks">+{count - 1} more</span>}
                        <span className="day-count" aria-hidden="true">
                          {count}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="empty-day"
                        aria-label={dayLabel}
                        aria-pressed={date === selectedDay}
                        onClick={() => setSelected(date)}
                      >
                        {number}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {selectedDay && (
        <div className="agenda-heading">
          <button className="secondary" onClick={() => onAddDate(selectedDay)}>
            Add task for {selectedDay}
          </button>{" "}
          <button className="secondary" onClick={() => setSelected("")}>
            {weekly ? "Show whole week" : "Show whole month"}
          </button>
        </div>
      )}
      {data.sessions.length > 0 && (
        <section>
          <h3>Reserved study time</h3>
          <ul className="plain-list">
            {data.sessions
              .filter((s) => !selectedDay || s.day === selectedDay)
              .map((s) => (
                <li key={s.id}>
                  {s.day} · {clockTime(s.start)} to {clockTime(s.end)} · {s.title}
                </li>
              ))}
          </ul>
        </section>
      )}
      {data.count > 0 ? (
        <>
          <div className="agenda-heading">
            <h3>
              {selectedDay
                ? dateLabel(selectedDay, dayFormat)
                : weekly
                  ? "Deadlines this week"
                  : monthName + " deadlines"}
            </h3>
          </div>
          <TaskList tasks={data.items} {...actions} />
        </>
      ) : (
        <div className="month-empty">
          <p className="empty">
            {selectedDay
              ? "No deadlines on the selected date."
              : data.matched
                ? "No matching deadlines in this period."
                : emptyMessage}
          </p>
          {dated > 0 && (
            <button
              type="button"
              className="secondary"
              onClick={() => changeQuery({ month: nearestMonth, calMode: "month", day: "" })}
            >
              Go to a matching deadline
            </button>
          )}
        </div>
      )}
      {dated < data.matched && <p className="empty">Tasks without a valid deadline appear in the list view.</p>}
    </div>
  );
}
