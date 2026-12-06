import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { getStudyTime, saveStudyTime } from "../services/api";
import { validDeadline } from "../../../shared/taskViews.js";
import TaskList from "./TaskList";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dateLabel = (day) => dateFormat.format(new Date(day + "T00:00:00Z"));
const hours = (hundredths) =>
  new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(hundredths / 100);

export default function WeeklyWorkload({ data, day, onDay, ...actions }) {
  const { userId, refresh } = useContext(AuthContext);
  const [usualCapacity, setCapacity] = useState();
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const { week, summary, items, count } = data;
  const { rows, remaining, missing, nearest, carryover, completed } = summary;
  const scheduled = completed + count - carryover.count;
  const capacity = data.customCapacity == null ? usualCapacity : Number(data.customCapacity.toFixed(2));
  const balance = capacity == null ? null : Math.round(capacity * 100) - remaining;

  useEffect(() => {
    const controller = new AbortController();
    function synchronise(event) {
      if (event.key === "planner-updated-" + userId) setRetry((n) => n + 1);
    }
    window.addEventListener("storage", synchronise);
    getStudyTime(userId, controller.signal)
      .then(({ weeklyHours }) => {
        if (controller.signal.aborted) return;
        setCapacity(weeklyHours);
        setInput(weeklyHours == null ? "" : String(weeklyHours));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err.status === 401) void refresh();
        else setError("Weekly study time could not be loaded.");
      });
    return () => {
      controller.abort();
      window.removeEventListener("storage", synchronise);
    };
  }, [userId, refresh, retry]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { weeklyHours } = await saveStudyTime(userId, input === "" ? null : Number(input));
      setCapacity(weeklyHours);
      localStorage.setItem("planner-updated-" + userId, crypto.randomUUID());
    } catch (err) {
      if (err.status === 401) void refresh();
      else setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  let comparison = "Set your weekly study time to compare it with this workload.";
  if (balance === 0) comparison = "The estimated work uses all your available time.";
  if (balance !== null && balance < 0) comparison = hours(-balance) + " h over your weekly study time.";
  if (balance !== null && balance > 0) comparison = hours(balance) + " h available after estimated work.";

  return (
    <section className="workload" aria-label="Workload breakdown">
      <p>
        The current week includes unfinished work from earlier weeks. Other weeks show tasks due in the selected
        week.
      </p>
      <div className="week-nav">
        <label>
          Week containing
          <input
            type="date"
            value={day}
            min="0001-01-01"
            max="9999-12-31"
            onChange={(event) => {
              if (validDeadline(event.target.value)) onDay(event.target.value);
            }}
          />
        </label>
        <div className="task-actions">
          <button
            type="button"
            className="secondary"
            disabled={week.start === "0001-01-01"}
            onClick={() => onDay(week.previous)}
          >
            Previous week
          </button>
          <button type="button" className="secondary" onClick={() => onDay("")}>
            This week
          </button>
          <button
            type="button"
            className="secondary"
            disabled={week.end === "9999-12-31"}
            onClick={() => onDay(week.next)}
          >
            Next week
          </button>
        </div>
      </div>
      <div className="workload-summary">
        <h3>
          {dateLabel(week.start)} – {dateLabel(week.end)}
        </h3>
        <p className="hours-total">
          <strong>{hours(remaining)} h</strong> remaining
        </p>
        {carryover.count > 0 && (
          <p>
            Includes {hours(carryover.hours)} h carried over from {carryover.count} overdue{" "}
            {carryover.count === 1 ? "task" : "tasks"}.
          </p>
        )}
        {capacity > 0 && (
          <label className="work-meter">
            Planned hours against capacity · {hours(remaining)} of {capacity} h
            <progress value={Math.min(remaining / 100, capacity)} max={capacity} />
          </label>
        )}
        {capacity !== undefined && <p role="status">{comparison}</p>}
        {scheduled > 0 && (
          <label className="work-meter">
            Tasks due this week completed · {completed} of {scheduled}
            <progress value={completed} max={scheduled} />
          </label>
        )}
        {missing > 0 && (
          <p className="missing-estimate">
            {missing} {missing === 1 ? "task has" : "tasks have"} no estimate. Their hours are excluded from the
            total.
          </p>
        )}
      </div>
      {data.customCapacity != null ? (
        <p>Capacity from your daily availability: {capacity} h.</p>
      ) : (
        <form className="study-time" onSubmit={save}>
          <label>
            Usual weekly study time (hours)
            <input
              type="number"
              min="0"
              max="168"
              step="0.01"
              placeholder="Hours per week"
              value={input}
              disabled={capacity === undefined || saving}
              onChange={(event) => setInput(event.target.value)}
            />
          </label>
          <button
            disabled={saving || capacity === undefined || (input === "" ? null : Number(input)) === capacity}
          >
            {saving ? "Saving…" : "Save study time"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert">
          {error}{" "}
          {capacity === undefined && (
            <button
              className="secondary"
              onClick={() => {
                setError("");
                setRetry((n) => n + 1);
              }}
            >
              Retry
            </button>
          )}
        </p>
      )}
      {count > 0 ? (
        <>
          <table className="workload-table">
            <caption>Work by module</caption>
            <thead>
              <tr>
                <th scope="col">Module</th>
                <th scope="col">Open tasks</th>
                <th scope="col">Estimated hours left</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>{row.tasks}</td>
                  <td>
                    {row.missing === row.tasks ? "Unestimated" : hours(row.remaining) + " h"}
                    {row.missing > 0 && row.missing < row.tasks ? " + unestimated" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>{carryover.count ? "Unfinished tasks, earliest deadline first" : "Tasks due this week"}</h3>
          <TaskList tasks={items} {...actions} />
        </>
      ) : (
        <div className="month-empty">
          <p>No unfinished tasks are due this week.</p>
          {nearest && (
            <button type="button" className="secondary" onClick={() => onDay(nearest)}>
              Go to an unfinished deadline
            </button>
          )}
        </div>
      )}
    </section>
  );
}
