import { useEffect, useRef, useState } from "react";
import { clockTime } from "../../../shared/availability.js";
import { moveDay } from "../../../shared/taskViews.js";

import { duration, dayLabel } from "../planLabels";
const minutes = (value) => (value === "24:00" ? 1440 : Number(value.slice(0, 2)) * 60 + Number(value.slice(3)));
function SessionForm({ item, today, onSave, onClose, busy }) {
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus();
  }, [item]);
  function submit(event) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    onSave({
      day: f.get("day"),
      start: minutes(f.get("start")),
      end: minutes(f.get("end")),
      taskId: item.taskId || "",
      partId: item.partId || "",
      title: f.get("title") || "",
    });
  }
  return (
    <form className="session-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend ref={heading} tabIndex={-1}>
          {item.taskId ? item.title : "Study commitment"}
        </legend>
        {!item.taskId && (
          <label>
            Commitment name
            <input name="title" required maxLength={120} defaultValue={item.title} />
          </label>
        )}
        <div className="inline-fields">
          <label>
            Session date
            <input
              name="day"
              type="date"
              min={today}
              max={moveDay(today, 27)}
              required
              defaultValue={item.day || today}
            />
          </label>
          <label>
            Start time
            <input name="start" type="time" required defaultValue={clockTime(item.start ?? 960)} />
          </label>
          <label>
            End time
            <input
              name="end"
              required
              pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00"
              defaultValue={clockTime(item.end ?? 1010)}
            />
          </label>
        </div>
        <div className="task-actions">
          <button>Save session</button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}
export function Attention({ items }) {
  return (
    <section>
      <h2>Deadlines needing attention</h2>
      {items.length ? (
        <ul className="decision-list">
          {items.map((t) => (
            <li key={t._id}>
              <div>
                <strong>{t.title}</strong>
                <small>
                  {t.module} · {dayLabel(t.deadline)}
                </small>
              </div>
              <div>
                {t.analysis.risk}
                {t.analysis.shortfall > 0 && <small>{duration(t.analysis.shortfall)} unscheduled</small>}
                {t.analysis.missing > 0 && <small>Add an effort estimate</small>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>No deadlines currently need attention.</p>
      )}
    </section>
  );
}
export default function StudyPlan({ data, onPlan }) {
  const { schedule: p } = data;
  const [offset, setOffset] = useState(0),
    [editing, setEditing] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [sessionPage, setSessionPage] = useState(1);
  const start = moveDay(p.today, offset),
    end = moveDay(start, 6);
  const sessions = [...p.locked, ...p.recommendations]
    .filter((s) => s.day >= start && s.day <= end)
    .sort((a, b) => a.day.localeCompare(b.day) || a.start - b.start);
  const pages = Math.max(1, Math.ceil(sessions.length / 20));
  const page = Math.min(sessionPage, pages);
  const visible = sessions.slice((page - 1) * 20, page * 20);
  function move(offset) {
    setSessionPage(1);
    setOffset(offset);
  }
  async function save(action) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onPlan({ ...action, version: editing?.version ?? data.version });
      setEditing(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="planning-layout">
      <section>
        <h2>Study sessions</h2>
        <p>Earlier deadlines come first. Priority breaks ties. Accept a recommendation to lock its time.</p>
        <div className="period-nav">
          <button className="secondary" disabled={!offset} onClick={() => move(offset - 7)}>
            Previous 7 days
          </button>
          <strong>
            {dayLabel(start)} to {dayLabel(end)}
          </strong>
          <button
            className="secondary"
            disabled={offset >= 21 || end === p.end}
            onClick={() => move(offset + 7)}
          >
            Next 7 days
          </button>
        </div>
        {sessions.length ? (
          <ol className="session-list">
            {visible.map((s, i) => (
              <li key={s.id || [s.day, s.start, s.taskId].join("/")}>
                <div className="session-time">
                  {i === 0 || visible[i - 1].day !== s.day ? <strong>{dayLabel(s.day)}</strong> : null}
                  <span>
                    {clockTime(s.start)} to {clockTime(s.end)}
                  </span>
                </div>
                <div>
                  <strong>{s.title}</strong>
                  <small>
                    {s.issue || (!s.taskId ? "Commitment" : s.id ? "Locked session" : "Recommended")}{" "}
                    {s.deadline && "· " + s.priority + " priority · due " + s.deadline}
                  </small>
                </div>
                <div className="task-actions">
                  {!s.id && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        save({
                          action: "reserve",
                          session: {
                            taskId: s.taskId,
                            partId: s.partId,
                            day: s.day,
                            start: s.start,
                            end: s.end,
                          },
                        })
                      }
                    >
                      Accept
                    </button>
                  )}
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => {
                      setError("");
                      setEditing({ ...s, version: data.version });
                    }}
                  >
                    Reschedule
                  </button>
                  {s.id && (
                    <button
                      className="delete-action"
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setEditing({ ...s, remove: true, version: data.version });
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p>No sessions in this period.</p>
        )}
        {pages > 1 && (
          <nav className="pager" aria-label="Study session pages">
            <button disabled={page === 1} onClick={() => setSessionPage(page - 1)}>
              Earlier sessions
            </button>
            <span>
              {page} of {pages}
            </span>
            <button disabled={page === pages} onClick={() => setSessionPage(page + 1)}>
              Later sessions
            </button>
          </nav>
        )}
        <button
          className="secondary"
          onClick={() => {
            setError("");
            setEditing({ version: data.version });
          }}
        >
          Add commitment
        </button>
        {editing &&
          (editing.remove ? (
            <div className="session-form">
              <p>Remove this reservation for {editing.title}?</p>
              <button disabled={busy} onClick={() => save({ action: "remove", id: editing.id })}>
                Confirm removal
              </button>{" "}
              <button className="secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          ) : (
            <SessionForm
              key={editing.id || editing.title || "new"}
              item={editing}
              today={p.today}
              onSave={(session) => save({ action: "reserve", id: editing.id, session })}
              onClose={() => setEditing(null)}
              busy={busy}
            />
          ))}
        {error && <p role="alert">{error}</p>}
      </section>
      <aside>
        <h2>28-day allocation</h2>
        <dl className="ledger">
          {Object.entries({
            Required: p.required,
            "Available study time": p.available,
            Allocated: p.allocated,
            "Free capacity": p.free,
            Unscheduled: p.shortfall,
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{duration(v)}</dd>
            </div>
          ))}
        </dl>
        {p.shortfall > 0 && <p>Review commitments or open another study period to cover the shortfall.</p>}
        {p.unknown > 0 && <p>{p.unknown} outstanding estimates needed.</p>}
        {p.clockChanges.length > 0 && (
          <p>Clock-change dates are reserved for manual review: {p.clockChanges.join(", ")}.</p>
        )}
      </aside>
      <Attention items={data.items} />
    </div>
  );
}
