import { useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { changeTaskStatus, createTask, deleteTask, editTask, getTasks } from "../services/api";
import TaskForm from "../components/TaskForm";
import TaskBrowser from "../components/TaskBrowser";
import PlannerHeader from "../components/PlannerHeader";

const views = { list: "Your tasks", calendar: "Deadline calendar", workload: "Weekly workload" };

export default function Dashboard() {
  const { token, logout } = useContext(AuthContext);
  const [tasks, setTasks] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState("list");
  const completed = tasks?.filter(task => task.status === "completed").length;
  const newTaskButton = useRef(null);

  function closeForm() {
    setCreating(false);
    newTaskButton.current?.focus();
  }

  useEffect(() => {
    const controller = new AbortController();
    getTasks(token, controller.signal).then(setTasks).catch((err) => {
      if (controller.signal.aborted) return;
      if (err.status === 401) logout(token);
      else setLoadError("Your tasks could not be loaded.");
    });
    return () => controller.abort();
  }, [token, logout, attempt]);

  async function checkRequest(request, id) {
    try {
      return await request;
    } catch (err) {
      if (err.status === 401) logout(token);
      if (err.status === 404 && id) {
        setTasks((current) => current.filter((item) => item._id !== id));
        setNotice("This task is no longer in your list.");
      }
      throw err;
    }
  }

  async function addTask(fields) {
    const saved = await checkRequest(createTask(token, fields));
    setTasks((current) => [saved, ...current]);
    setNotice(`Added “${saved.title}”.`);
  }

  async function applyUpdate(id, request, message) {
    const { task } = await checkRequest(request, id);
    setTasks((current) => current.map((item) => item._id === id ? task : item));
    setNotice(message);
  }

  async function removeTask(task) {
    await checkRequest(deleteTask(token, task._id), task._id);
    setTasks((current) => current.filter((item) => item._id !== task._id));
    setNotice(`Deleted “${task.title}”.`);
  }

  return (
    <>
      <PlannerHeader title={views[view]} onSignOut={() => logout(token)}
        detail={tasks && `${tasks.length - completed} open · ${completed} completed`}>
        <button className="new-task" ref={newTaskButton} disabled={tasks === null} aria-expanded={creating}
          onClick={() => setCreating(true)}><span aria-hidden="true">+</span> New task</button>
      </PlannerHeader>
      <main className="wrap planner" id="planner-content" tabIndex="-1">
        <div className="view-switch" role="group" aria-label="Task view">
          {Object.keys(views).map(key => <button key={key} aria-pressed={view === key}
            onClick={() => setView(key)}>{key[0].toUpperCase() + key.slice(1)}</button>)}
        </div>
        {loadError && <div role="alert">{loadError} <button className="secondary" onClick={() => {
          setLoadError(""); setAttempt((value) => value + 1);
        }}>Retry</button></div>}
        {tasks === null
          ? !loadError && <p role="status">Loading your tasks…</p>
          : <div className={creating ? "workspace composing" : "workspace"}>
              {creating && <TaskForm onSave={addTask} onClose={closeForm} />}
              <TaskBrowser view={view} tasks={tasks} notice={notice}
                onEdit={(id, fields) => applyUpdate(id, editTask(token, id, fields), "Task details saved.")}
                onStatus={(id, status) => applyUpdate(id, changeTaskStatus(token, id, status), "Task status updated.")}
                onDelete={removeTask} />
            </div>}
      </main>
    </>
  );
}
