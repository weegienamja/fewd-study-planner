import { useContext, useEffect, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { getStudyTime, saveStudyTime } from "../services/api";
import { validDeadline } from "../taskViews";
import { summariseWorkload, weekOf } from "../workload";
import TaskList from "./TaskList";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateLabel = (day) => dateFormat.format(new Date(day + "T00:00:00Z"));
const hours = (hundredths) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(hundredths / 100);

export default function WeeklyWorkload({ tasks, today, ...actions }) {
  const { token, logout } = useContext(AuthContext);
  const [chosen, setChosen] = useState("");
  const [capacity, setCapacity] = useState();
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const day = chosen || today;
  const week = weekOf(day);
  const { due, rows, remaining, missing, nearest } = summariseWorkload(tasks, week, today);
  const balance = capacity == null ? null : Math.round(capacity * 100) - remaining;

  useEffect(() => {
    const controller = new AbortController();
    getStudyTime(token, controller.signal).then(({ weeklyHours }) => {
      if (controller.signal.aborted) return;
      setCapacity(weeklyHours);
      setInput(weeklyHours == null ? "" : String(weeklyHours));
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err.status === 401) logout(token);
      else setError("Weekly study time could not be loaded.");
    });
    return () => controller.abort();
  }, [token, logout, retry]);

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { weeklyHours } = await saveStudyTime(token, input === "" ? null : Number(input));
      setCapacity(weeklyHours);
    } catch (err) {
      if (err.status === 401) logout(token);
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
    <section className="workload" aria-labelledby="workload-heading">
      <h3 id="workload-heading">Weekly workload</h3>
      <p>Remaining study hours for unfinished tasks due Monday to Sunday, across all your modules.</p>
      <div className="week-nav">
        <label>Week containing<input type="date" value={day} min="0001-01-01" max="9999-12-31"
          onChange={event => { if (validDeadline(event.target.value)) setChosen(event.target.value); }} /></label>
        <div className="task-actions">
          <button type="button" className="secondary" disabled={week.start === "0001-01-01"} onClick={() => setChosen(week.previous)}>Previous week</button>
          <button type="button" className="secondary" onClick={() => setChosen("")}>This week</button>
          <button type="button" className="secondary" disabled={week.end === "9999-12-31"} onClick={() => setChosen(week.next)}>Next week</button>
        </div>
      </div>
      <div className="workload-summary">
        <h4>{dateLabel(week.start)} – {dateLabel(week.end)}</h4>
        <p className="hours-total"><strong>{hours(remaining)} h</strong> remaining</p>
        {capacity !== undefined && <p role="status">{comparison}</p>}
        {missing > 0 && <p className="missing-estimate">{missing} {missing === 1 ? "task has" : "tasks have"} no estimate. Their hours are excluded from the total.</p>}
      </div>
      <form className="study-time" onSubmit={save}>
        <label>Usual weekly study time (hours)<input type="number" min="0" max="168" step="0.01" placeholder="Hours per week"
          value={input} disabled={capacity === undefined || saving} onChange={event => setInput(event.target.value)} /></label>
        <button disabled={saving || capacity === undefined || (input === "" ? null : Number(input)) === capacity}>
          {saving ? "Saving…" : "Save study time"}
        </button>
      </form>
      {error && <p role="alert">{error} {capacity === undefined && <button className="secondary" onClick={() => {
        setError(""); setRetry(n => n + 1);
      }}>Retry</button>}</p>}
      {due.length > 0 ? <>
        <table className="workload-table">
          <caption>Work by module</caption>
          <thead><tr><th scope="col">Module</th><th scope="col">Open tasks</th><th scope="col">Estimated hours left</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.tasks}</td>
            <td>{row.missing === row.tasks ? "Unestimated" : hours(row.remaining) + " h"}{row.missing > 0 && row.missing < row.tasks ? " + unestimated" : ""}</td></tr>)}</tbody>
        </table>
        <h4>Tasks due this week</h4>
        <TaskList tasks={due} {...actions} />
      </> : <div className="month-empty"><p>No unfinished tasks are due this week.</p>
        {nearest && <button type="button" className="secondary" onClick={() => setChosen(nearest)}>Go to an unfinished deadline</button>}
      </div>}
    </section>
  );
}
