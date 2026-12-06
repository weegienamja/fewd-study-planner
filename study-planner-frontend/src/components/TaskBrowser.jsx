import { useEffect, useState } from "react";
import { emptyFilters, filterTasks, invalidRange, localDay, suggestedMonth } from "../taskViews";
import TaskCalendar from "./TaskCalendar";
import TaskList from "./TaskList";
import WeeklyWorkload from "./WeeklyWorkload";

function useToday() {
  const [today, setToday] = useState(localDay);
  useEffect(() => {
    let timer;
    function update() {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDay(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(update, midnight - now);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return today;
}

export default function TaskBrowser({ view, tasks, notice, ...actions }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [chosenMonth, setChosenMonth] = useState("");
  const today = useToday();
  const matches = filterTasks(tasks, filters, today).sort((a, b) =>
    Number(a.status === "completed") - Number(b.status === "completed") ||
    (a.deadline || "").localeCompare(b.deadline || "") || a.title.localeCompare(b.title)
  );
  const active = Boolean(filters.search.trim() || filters.module || filters.status || filters.deadline);
  const modules = new Set(tasks.map((task) => task.module).filter(Boolean));
  // Keep the selection available if its last task is edited or deleted.
  if (filters.module) modules.add(filters.module);
  const month = chosenMonth || suggestedMonth(matches, today);

  function setFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
    setChosenMonth("");
  }

  function clear() {
    setFilters(emptyFilters);
    setChosenMonth("");
  }

  return (
    <section className="task-browser" aria-label="Task workspace">
      {view !== "workload" && <button className="secondary filter-toggle" aria-expanded={filtersOpen}
        aria-controls="task-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
        {filtersOpen ? "Hide search and filters" : "Search and filter tasks"}
      </button>}
      <fieldset id="task-filters" className="task-filters" hidden={view === "workload"}>
        <legend className="visually-hidden">Search and filter tasks</legend>
        <label className="search-field">Search tasks
          <input type="search" placeholder="Title, module or description" value={filters.search}
            onChange={(event) => setFilter("search", event.target.value)} />
        </label>
        <label>Filter by module
          <select value={filters.module} onChange={(event) => setFilter("module", event.target.value)}>
            <option value="">All modules</option>
            {[...modules].sort((a, b) => a.localeCompare(b)).map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>Filter by deadline
          <select value={filters.deadline} onChange={(event) => setFilter("deadline", event.target.value)}>
            <option value="">Any deadline</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="week">Next 7 days</option>
            <option value="range">Date range</option>
          </select>
        </label>
        <label>Filter by status
          <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
            <option value="">All statuses</option><option value="not-started">Not started</option>
            <option value="underway">Underway</option><option value="completed">Completed</option>
          </select>
        </label>
        {filters.deadline === "range" && <div className="deadline-range">
          <label>Due from<input type="date" value={filters.from} max={filters.to || "9999-12-31"}
            onChange={(event) => setFilter("from", event.target.value)} /></label>
          <label>Due through<input type="date" value={filters.to} min={filters.from || "0001-01-01"}
            onChange={(event) => setFilter("to", event.target.value)} /></label>
          {invalidRange(filters) && <p role="alert">The end date must be on or after the start date.</p>}
        </div>}
      </fieldset>
      {view !== "workload" && active && <div className="filter-summary">
        <span role="status">{matches.length} of {tasks.length} tasks match</span>
        <button type="button" className="secondary" onClick={clear}>Clear filters</button>
      </div>}
      <p className="list-notice" role="status">{notice}</p>
      {view === "workload" ? <WeeklyWorkload tasks={tasks} today={today} {...actions} />
        : view === "calendar"
        ? <TaskCalendar month={month} today={today} tasks={matches} onMonth={setChosenMonth}
            emptyMessage={active ? "No tasks match your filters." : "You haven’t added any tasks yet."} {...actions} />
        : active && !matches.length ? <p className="empty">No tasks match your filters.</p>
        : <TaskList tasks={matches} {...actions} />}
    </section>
  );
}
