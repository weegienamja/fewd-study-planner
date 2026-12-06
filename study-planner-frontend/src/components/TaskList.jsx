import { useRef, useState } from "react";
import TaskForm from "./TaskForm";

const monthYear = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
function Deadline({ value }) {
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime())) return <span className="deadline">{value || "No date"}</span>;
  const month = monthYear.format(date);
  const day = date.getUTCDate();
  return (
    <time className="deadline" dateTime={value}>
      <span className="visually-hidden">
        Due {day} {month}
      </span>
      <strong aria-hidden="true">{day}</strong>
      <span aria-hidden="true">{month}</span>
    </time>
  );
}

function TaskItem({ task, onEdit, onStatus, onDelete }) {
  const [mode, setMode] = useState("view");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const editButton = useRef(null);
  const deleteButton = useRef(null);

  function open(mode) {
    setError("");
    setMode(mode);
  }

  function close() {
    const trigger = mode === "edit" ? editButton : deleteButton;
    open("view");
    requestAnimationFrame(() => trigger.current?.focus());
  }

  async function run(action) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err.message || "Could not update this task. Please try again.");
    } finally {
      setPending(false);
    }
  }

  if (mode === "edit") {
    return (
      <li className="task-editor">
        <TaskForm task={task} onSave={(fields, version) => onEdit(task._id, fields, version)} onClose={close} />
      </li>
    );
  }

  return (
    <li className={task.status === "completed" ? "task-done" : undefined}>
      <Deadline value={task.deadline} />
      <div className="task-copy">
        <h3>{task.title}</h3>
        <p className="task-meta">
          {task.module} <span className={"priority " + task.priority}>{task.priority} priority</span>
        </p>
        {task.analysis && (
          <details className="risk-label">
            <summary>
              {task.analysis.risk}
              {task.analysis.shortfall > 0 && " · " + task.analysis.shortfall + " min unscheduled"}
            </summary>
            <p>
              {task.analysis.required} min required · {task.analysis.allocated} min allocated within 28 days.{" "}
              {task.analysis.spare} min spare before the deadline within this plan.
            </p>
            {task.analysis.missing > 0 && <p>Add an estimate for the outstanding work.</p>}
          </details>
        )}
        {task.subtasks?.length > 0 && (
          <p>
            {task.subtasks.filter((c) => c.done).length} of {task.subtasks.length} subtasks complete
          </p>
        )}
        {task.description && <p>{task.description}</p>}
      </div>
      {mode === "delete" ? (
        <div className="delete-confirmation">
          <p>Delete “{task.title}”?</p>
          <div className="task-actions">
            <button type="button" className="secondary" disabled={pending} autoFocus onClick={close}>
              Cancel
            </button>
            <button
              type="button"
              className="danger"
              disabled={pending}
              onClick={() => run(() => onDelete(task))}
            >
              {pending ? "Deleting…" : "Confirm delete"}
            </button>
          </div>
        </div>
      ) : (
        <div className="task-controls">
          <label>
            Status
            <select
              aria-label={`Status for ${task.title}`}
              value={task.status ?? "not-started"}
              disabled={pending}
              onChange={(event) => {
                const status = event.target.value;
                run(() => onStatus(task._id, status, task.version ?? 0));
              }}
            >
              <option value="not-started">Not started</option>
              <option value="underway">Underway</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          <div className="task-actions">
            <button
              type="button"
              className="secondary"
              ref={editButton}
              disabled={pending}
              onClick={() => open("edit")}
            >
              Edit
            </button>
            <button
              type="button"
              className="delete-action"
              ref={deleteButton}
              disabled={pending}
              onClick={() => open("delete")}
            >
              Delete
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </li>
  );
}

export default function TaskList({ tasks, onEdit, onStatus, onDelete }) {
  if (!tasks.length) return <p className="empty">You haven’t added any tasks yet.</p>;
  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <TaskItem key={task._id} task={task} onEdit={onEdit} onStatus={onStatus} onDelete={onDelete} />
      ))}
    </ul>
  );
}
