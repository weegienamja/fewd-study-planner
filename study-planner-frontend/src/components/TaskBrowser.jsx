import { useState } from "react";
import { emptyFilters, invalidRange } from "../../../shared/taskViews.js";
import TaskCalendar from "./TaskCalendar";
import TaskList from "./TaskList";
import WeeklyWorkload from "./WeeklyWorkload";

export default function TaskBrowser({ data, query: filters, changeQuery, today, notice, ...actions }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { view, account, matched, items, page, pages } = data;
  const active = Boolean(
    filters.search.trim() ||
      filters.module ||
      filters.status ||
      filters.deadline ||
      filters.priority ||
      filters.risk ||
      filters.effort ||
      filters.sort,
  );
  const modules = new Set(account.modules);
  if (filters.module) modules.add(filters.module);
  const setFilter = (name, value) => changeQuery({ [name]: value, month: "", day: "" });
  const clear = () => changeQuery({ ...emptyFilters, month: "", day: "" });

  return (
    <section className="task-browser" aria-label="Task workspace">
      <h2 className="visually-hidden">
        {view === "calendar" ? "Calendar deadlines" : view === "workload" ? "Weekly estimates" : "Task list"}
      </h2>
      {view !== "workload" && (
        <button
          className="secondary filter-toggle"
          aria-expanded={filtersOpen}
          aria-controls="task-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          {filtersOpen ? "Hide search and filters" : "Search and filter tasks"}
        </button>
      )}
      <fieldset id="task-filters" className="task-filters" hidden={view === "workload"}>
        <legend className="visually-hidden">Search and filter tasks</legend>
        <label className="search-field">
          Search tasks
          <input
            type="search"
            maxLength={400}
            placeholder="Title, module or description"
            value={filters.search}
            onChange={(event) => setFilter("search", event.target.value)}
          />
        </label>
        <label>
          Filter by module
          <select value={filters.module} onChange={(event) => setFilter("module", event.target.value)}>
            <option value="">All modules</option>
            {[...modules]
              .sort((a, b) => a.localeCompare(b))
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
        <label>
          Filter by deadline
          <select value={filters.deadline} onChange={(event) => setFilter("deadline", event.target.value)}>
            <option value="">Any deadline</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="week">Next 7 days</option>
            <option value="range">Date range</option>
          </select>
        </label>
        <label>
          Filter by status
          <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
            <option value="">All statuses</option>
            <option value="not-started">Not started</option>
            <option value="underway">Underway</option>
            <option value="completed">Completed</option>
          </select>
        </label>
        <details className="more-filters">
          <summary>More filters and sorting</summary>
          <div className="inline-fields">
            {[
              ["priority", "Priority", ["high", "medium", "low"]],
              [
                "risk",
                "Deadline feasibility",
                [
                  "On track",
                  "Limited capacity",
                  "Infeasible",
                  "Overdue",
                  "Estimate required",
                  "Beyond horizon",
                ],
              ],
              ["effort", "Remaining effort", ["missing", "short", "long"]],
              ["sort", "Sort tasks", ["deadline", "priority", "title", "progress", "effort"]],
            ].map(([key, label, options]) => (
              <label key={key}>
                {label}
                <select value={filters[key]} onChange={(e) => setFilter(key, e.target.value)}>
                  <option value="">{key === "sort" ? "Open tasks first" : "Any"}</option>
                  {options.map((value) => (
                    <option key={value} value={value}>
                      {{
                        short: "Up to 2 hours",
                        long: "Over 2 hours",
                        missing: "Estimate needed",
                        effort: "Remaining effort",
                      }[value] || value[0].toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </details>
        {filters.deadline === "range" && (
          <div className="deadline-range">
            <label>
              Due from
              <input
                type="date"
                value={filters.from}
                max={filters.to || "9999-12-31"}
                onChange={(event) => setFilter("from", event.target.value)}
              />
            </label>
            <label>
              Due through
              <input
                type="date"
                value={filters.to}
                min={filters.from || "0001-01-01"}
                onChange={(event) => setFilter("to", event.target.value)}
              />
            </label>
            {invalidRange(filters) && <p role="alert">The end date must be on or after the start date.</p>}
          </div>
        )}
      </fieldset>
      {view !== "workload" && active && (
        <div className="filter-summary">
          <span role="status">
            {matched} of {account.total} tasks match
          </span>
          <button type="button" className="secondary" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
      <p className="list-notice" role="status">
        {notice}
      </p>
      {view === "workload" ? (
        <WeeklyWorkload
          data={data}
          day={filters.weekDay || today}
          onDay={(weekDay) => changeQuery({ weekDay })}
          {...actions}
        />
      ) : view === "calendar" ? (
        <TaskCalendar
          data={data}
          today={today}
          changeQuery={changeQuery}
          emptyMessage={active ? "No tasks match your filters." : "You haven’t added any tasks yet."}
          {...actions}
        />
      ) : active && !matched ? (
        <p className="empty">No tasks match your filters.</p>
      ) : (
        <TaskList tasks={items} {...actions} />
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Task pages">
          <button className="secondary" disabled={page === 1} onClick={() => changeQuery({ page: page - 1 })}>
            Previous page
          </button>
          <span role="status">
            Page {page} of {pages} · {data.count} tasks
          </span>
          <button
            className="secondary"
            disabled={page === pages}
            onClick={() => changeQuery({ page: page + 1 })}
          >
            Next page
          </button>
        </nav>
      )}
    </section>
  );
}
