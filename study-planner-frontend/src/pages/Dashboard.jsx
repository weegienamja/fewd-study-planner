import { useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import Availability from "../components/Availability";
import Overview from "../components/Overview";
import StudyPlan from "../components/StudyPlan";
import {
  restoreTask,
  savePlanning,
  changeTaskStatus,
  createTask,
  deleteTask,
  editTask,
  getView,
} from "../services/api";
import { emptyFilters } from "../../../shared/taskViews.js";
import { useToday } from "../useToday";
import TaskForm from "../components/TaskForm";
import TaskBrowser from "../components/TaskBrowser";
import PlannerHeader from "../components/PlannerHeader";

const views = {
  list: "Your tasks",
  calendar: "Deadline calendar",
  workload: "Weekly workload",
  plan: "Study plan",
  overview: "Overview",
  availability: "Availability",
};

const names = {
  list: "List",
  calendar: "Calendar",
  workload: "Workload",
  plan: "Study plan",
  overview: "Overview",
  availability: "Availability",
};
const preferenceKeys = ["priority", "risk", "effort", "sort", "status", "deadline"];
function savedFilters(id) {
  try {
    const stored = JSON.parse(localStorage.getItem("planner-filters-" + id) || "{}");
    return Object.fromEntries(
      preferenceKeys.filter((k) => typeof stored?.[k] === "string").map((k) => [k, stored[k]]),
    );
  } catch {
    return {};
  }
}
export default function Dashboard() {
  const { userId, logout, refresh } = useContext(AuthContext);
  const today = useToday();
  const [query, setQuery] = useState(() => ({
    ...emptyFilters,
    ...savedFilters(userId),
    view: "list",
    page: 1,
    month: "",
    day: "",
    weekDay: "",
    calMode: "month",
    calDay: "",
  }));
  const [data, setData] = useState(null);
  const [undoError, setUndoError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const newTaskButton = useRef(null);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const [undo, setUndo] = useState(null);
  const [formDay, setFormDay] = useState("");
  const [search, setSearch] = useState(query.search);
  const [minute, setMinute] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  const syncKey = "planner-updated-" + userId;
  useEffect(() => {
    function sync(e) {
      if (e.key === syncKey) setRevision((n) => n + 1);
    }
    function time() {
      const d = new Date();
      setMinute(d.getHours() * 60 + d.getMinutes());
    }
    const timer = setInterval(time, 30000);
    window.addEventListener("storage", sync);
    window.addEventListener("focus", time);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", time);
    };
  }, [syncKey]);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.search), 220);
    return () => clearTimeout(timer);
  }, [query.search]);
  const params = new URLSearchParams({
    ...query,
    search,
    today,
    minute,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }).toString();
  function openForm(day = "") {
    setFormDay(day);
    setCreating(true);
  }

  const filtersToStore = JSON.stringify(Object.fromEntries(preferenceKeys.map((k) => [k, query[k]])));
  useEffect(() => {
    localStorage.setItem("planner-filters-" + userId, filtersToStore);
  }, [userId, filtersToStore]);
  function changeQuery(fields) {
    setQuery((current) => ({ ...current, page: 1, ...fields }));
  }

  useEffect(() => {
    const controller = new AbortController();
    getView(userId, params, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoadError("");
        if (result.page < Number(new URLSearchParams(params).get("page"))) {
          setQuery((current) => ({ ...current, page: result.page }));
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err.status === 401) void refresh();
        else setLoadError(err.message);
      });
    return () => controller.abort();
  }, [userId, params, revision, refresh]);

  async function save(request, message) {
    try {
      const result = await request;
      setNotice(message);
      localStorage.setItem(syncKey, crypto.randomUUID());
      setRevision((value) => value + 1);
      return result;
    } catch (err) {
      if (err.status === 401) void refresh();
      if ([404, 409].includes(err.status)) setRevision((n) => n + 1);
      throw err;
    }
  }

  function closeForm() {
    setCreating(false);
    newTaskButton.current?.focus();
  }
  const account = data?.account;
  return (
    <>
      <PlannerHeader
        title={views[query.view]}
        onSignOut={logout}
        detail={account && `${account.total - account.completed} open · ${account.completed} completed`}
      >
        <button
          className="new-task"
          ref={newTaskButton}
          disabled={!data}
          aria-expanded={creating}
          onClick={() => openForm()}
        >
          <span aria-hidden="true">+</span> New task
        </button>
      </PlannerHeader>
      <main className="wrap planner" id="planner-content" tabIndex="-1">
        <div className="view-switch" role="group" aria-label="Task view">
          {Object.keys(views).map((key) => (
            <button key={key} aria-pressed={query.view === key} onClick={() => changeQuery({ view: key })}>
              {names[key]}
            </button>
          ))}
        </div>
        {undo && (
          <div className="undo-bar" role="status">
            Deleted “{undo.title}”.{" "}
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await save(restoreTask(userId, undo.id, undo.version), "Task restored.");
                  setUndo(null);
                  setUndoError("");
                } catch (err) {
                  setUndoError(err.message);
                }
              }}
            >
              Undo deletion
            </button>
            {undoError && <span role="alert">{undoError}</span>}
          </div>
        )}
        {loadError && (
          <div role="alert">
            {loadError}{" "}
            <button className="secondary" onClick={() => setRevision((value) => value + 1)}>
              Retry
            </button>
          </div>
        )}
        <div className={creating ? "workspace composing" : "workspace"}>
          {creating && (
            <TaskForm
              initialDay={formDay}
              onSave={(fields) => save(createTask(userId, fields), `Added “${fields.title}”.`)}
              onClose={closeForm}
            />
          )}
          {["plan", "availability", "overview"].includes(query.view) && notice && <p role="status">{notice}</p>}
          {data?.view === query.view ? (
            query.view === "availability" ? (
              <Availability
                key={settingsRevision}
                onReload={() => setSettingsRevision((n) => n + 1)}
                data={data}
                onPlan={(payload) => save(savePlanning(userId, payload), "Availability saved.")}
              />
            ) : query.view === "plan" ? (
              <StudyPlan
                data={data}
                onPlan={(payload) => save(savePlanning(userId, payload), "Study plan updated.")}
              />
            ) : query.view === "overview" ? (
              <Overview data={data} />
            ) : (
              <TaskBrowser
                onAddDate={openForm}
                data={data}
                query={query}
                today={today}
                changeQuery={changeQuery}
                notice={notice}
                onEdit={(id, fields, version) =>
                  save(editTask(userId, id, fields, version), "Task details saved.")
                }
                onStatus={(id, status, version) =>
                  save(changeTaskStatus(userId, id, status, version), "Task status updated.")
                }
                onDelete={async (task) => {
                  const result = await save(deleteTask(userId, task._id, task.version ?? 0), "");
                  setUndo({ id: task._id, title: task.title, version: result.version });
                }}
              />
            )
          ) : (
            !loadError && <p role="status">Loading your tasks…</p>
          )}
        </div>
        {["plan", "overview"].includes(query.view) && data?.view === query.view && data.pages > 1 && (
          <nav className="pager" aria-label="Attention pages">
            <button
              className="secondary"
              disabled={data.page === 1}
              onClick={() => changeQuery({ page: data.page - 1 })}
            >
              Previous tasks
            </button>
            <span>
              Page {data.page} of {data.pages}
            </span>
            <button
              className="secondary"
              disabled={data.page === data.pages}
              onClick={() => changeQuery({ page: data.page + 1 })}
            >
              Next tasks
            </button>
          </nav>
        )}
      </main>
    </>
  );
}
