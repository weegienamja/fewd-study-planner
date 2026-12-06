import { useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { changeTaskStatus, createTask, deleteTask, editTask, getView } from "../services/api";
import { emptyFilters } from "../../../shared/taskViews.js";
import { useToday } from "../useToday";
import TaskForm from "../components/TaskForm";
import TaskBrowser from "../components/TaskBrowser";
import PlannerHeader from "../components/PlannerHeader";

const views = { list: "Your tasks", calendar: "Deadline calendar", workload: "Weekly workload" };

export default function Dashboard() {
  const { userId, logout, refresh } = useContext(AuthContext);
  const today = useToday();
  const [query, setQuery] = useState({ ...emptyFilters, view: "list", page: 1, month: "", day: "", weekDay: "" });
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const newTaskButton = useRef(null);
  const params = new URLSearchParams({ ...query, today }).toString();

  function changeQuery(fields) {
    setQuery(current => ({ ...current, page: 1, ...fields }));
  }

  useEffect(() => {
    const controller = new AbortController();
    getView(userId, params, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setLoadError("");
      if (result.page < Number(new URLSearchParams(params).get("page"))) {
        setQuery(current => ({ ...current, page: result.page }));
      }
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err.status === 401) void refresh();
      else setLoadError("Your tasks could not be loaded.");
    });
    return () => controller.abort();
  }, [userId, params, revision, refresh]);

  async function save(request, message) {
    try {
      await request;
      setNotice(message);
    } catch (err) {
      if (err.status === 401) void refresh();
      if (err.status !== 404) throw err;
      setNotice("This task is no longer in your list.");
    }
    setRevision(value => value + 1);
  }

  function closeForm() {
    setCreating(false);
    newTaskButton.current?.focus();
  }
  const account = data?.account;
  return (
    <>
      <PlannerHeader title={views[query.view]} onSignOut={logout}
        detail={account && `${account.total - account.completed} open · ${account.completed} completed`}>
        <button className="new-task" ref={newTaskButton} disabled={!data} aria-expanded={creating}
          onClick={() => setCreating(true)}><span aria-hidden="true">+</span> New task</button>
      </PlannerHeader>
      <main className="wrap planner" id="planner-content" tabIndex="-1">
        <div className="view-switch" role="group" aria-label="Task view">
          {Object.keys(views).map(key => <button key={key} aria-pressed={query.view === key}
            onClick={() => changeQuery({ view: key })}>{key[0].toUpperCase() + key.slice(1)}</button>)}
        </div>
        {loadError && <div role="alert">{loadError} <button className="secondary" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
        <div className={creating ? "workspace composing" : "workspace"}>
          {creating && <TaskForm onSave={fields => save(createTask(userId, fields), `Added “${fields.title}”.`)} onClose={closeForm} />}
          {data?.view === query.view
            ? <TaskBrowser data={data} query={query} today={today} changeQuery={changeQuery} notice={notice}
                onEdit={(id, fields) => save(editTask(userId, id, fields), "Task details saved.")}
                onStatus={(id, status) => save(changeTaskStatus(userId, id, status), "Task status updated.")}
                onDelete={task => save(deleteTask(userId, task._id), `Deleted “${task.title}”.`)} />
            : !loadError && <p role="status">Loading your tasks…</p>}
        </div>
      </main>
    </>
  );
}
