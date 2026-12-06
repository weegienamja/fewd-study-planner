import { useState } from "react";
import { clockTime, validateAvailability, weekdays } from "../../../shared/availability.js";
const display = (periods) => periods.map(([a, b]) => clockTime(a) + "-" + clockTime(b)).join(", ");
function readPeriods(text) {
  if (!text.trim()) return [];
  return text.split(",").map((period) => {
    const match = /^\s*(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})\s*$/.exec(period);
    if (!match || Number(match[2]) >= 60 || Number(match[4]) >= 60)
      throw new Error("Use 24-hour times, for example 09:00-11:30, 14:00-15:00.");
    return [Number(match[1]) * 60 + Number(match[2]), Number(match[3]) * 60 + Number(match[4])];
  });
}
export default function Availability({ data, onPlan, onReload }) {
  const [exceptions, setExceptions] = useState(() =>
    Object.entries(data.settings.exceptions).map(([day, periods]) => ({
      id: day,
      day,
      periods: display(periods),
    })),
  );
  const [version, setVersion] = useState(data.version);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setSaving(true);
    try {
      const dated = {};
      for (const row of exceptions) {
        const day = form.get("day-" + row.id);
        if (Object.hasOwn(dated, day)) throw new Error("Use one exception per date.");
        dated[day] = readPeriods(form.get("periods-" + row.id));
      }
      const settings = {
        week: weekdays.map((day) => readPeriods(form.get(day))),
        exceptions: dated,
        session: Number(form.get("session")),
        rest: Number(form.get("rest")),
      };
      validateAvailability(settings);
      const result = await onPlan({ action: "availability", settings, version });
      setVersion(result.version);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="availability" onSubmit={submit}>
      <h2>Weekly study periods</h2>
      {data.version > version && (
        <p role="status">
          Planning settings changed in another tab.{" "}
          <button type="button" className="secondary" onClick={onReload}>
            Reload saved availability
          </button>
        </p>
      )}
      <p id="period-help">
        Use local times, for example 09:00-11:30, 14:00-15:00. Leave unavailable days blank.
      </p>
      <fieldset disabled={saving}>
        <legend className="visually-hidden">Available periods by weekday</legend>
        {weekdays.map((day, i) => (
          <label className="day-setting" key={day}>
            {day}
            <input name={day} aria-describedby="period-help" defaultValue={display(data.settings.week[i])} />
          </label>
        ))}
        <div className="field-pair">
          <label>
            Maximum session (minutes)
            <input
              name="session"
              type="number"
              min="5"
              max="240"
              required
              defaultValue={data.settings.session}
            />
          </label>
          <label>
            Break (minutes)
            <input name="rest" type="number" min="0" max="120" required defaultValue={data.settings.rest} />
          </label>
        </div>
        <h2>Date exceptions</h2>
        <p>A dated entry replaces that weekday's usual periods.</p>
        {exceptions.map((row) => (
          <div className="inline-fields" key={row.id}>
            <label>
              Exception date
              <input name={"day-" + row.id} type="date" required defaultValue={row.day} />
            </label>
            <label>
              Available periods
              <input name={"periods-" + row.id} defaultValue={row.periods} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => setExceptions(exceptions.filter((x) => x.id !== row.id))}
            >
              Remove date
            </button>
          </div>
        ))}
        <div className="task-actions">
          <button
            type="button"
            className="secondary"
            onClick={() => setExceptions([...exceptions, { id: crypto.randomUUID(), day: "", periods: "" }])}
          >
            Add date exception
          </button>
          <button>{saving ? "Saving…" : "Save availability"}</button>
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
