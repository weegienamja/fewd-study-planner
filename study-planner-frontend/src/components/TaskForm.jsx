import { estimateOf } from "../../../shared/effort.js";
import { useId, useState } from "react";

export default function TaskForm({ task, onSave, onClose }) {
  const headingId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    for (const name of ["title", "module", "description"]) fields[name] = fields[name].trim();
    fields.estimatedHours = fields.estimatedHours === "" ? null : Number(fields.estimatedHours);
    fields.actualHours = Number(fields.actualHours || 0);
    setError("");
    setSaving(true);
    try {
      if (task) {
        // Send only the fields edited here so a change in another tab can survive.
        const changes = Object.fromEntries(Object.entries(fields).filter(([name, value]) => {
          if (name === "estimatedHours") return value !== (estimateOf(task) === null ? null : Number(task.estimatedHours));
          const previous = typeof value === "number" ? Number(task[name] || 0) : (task[name] ?? "");
          return value !== previous;
        }));
        if (Object.keys(changes).length) await onSave(changes);
      } else {
        await onSave(fields);
      }
      onClose();
    } catch (err) {
      setError(err.message || "Could not save the task. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby={headingId}>
      <h2 id={headingId}>{task ? "Edit task" : "Create a task"}</h2>
      <form onSubmit={submit} onChange={() => setError("")}>
        <fieldset disabled={saving}>
          <label>Title<input maxLength={200} name="title" defaultValue={task?.title} autoFocus required pattern=".*\S.*" /></label>
          <label>Module<input maxLength={100} name="module" defaultValue={task?.module} required pattern=".*\S.*" /></label>
          <label>Description <span className="optional">(optional)</span><textarea maxLength={4000} name="description" defaultValue={task?.description} rows="3" /></label>
          <div className="field-pair">
            <label>Deadline<input type="date" name="deadline" defaultValue={task?.deadline} required min="0001-01-01" max="9999-12-31" /></label>
            <label>Priority<select name="priority" defaultValue={task?.priority ?? "medium"}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select></label>
          </div>
          <div className="field-pair">
            <label>Estimated hours<input type="number" name="estimatedHours" min="0" max="10000" step="0.01"
              placeholder="Optional" defaultValue={task && estimateOf(task) !== null ? task.estimatedHours : ""} /></label>
            <label>Hours already spent<input type="number" name="actualHours" min="0" max="10000" step="0.01"
              placeholder="Optional" defaultValue={task?.actualHours || ""} /></label>
          </div>
          <div className="task-actions">
            <button type="submit" disabled={saving}>{saving ? "Saving…" : task ? "Save changes" : "Create task"}</button>
            <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </form>
    </section>
  );
}
