import assert from "node:assert/strict";
import test from "node:test";
import { adjacentMonth, calendarWeeks, emptyFilters, filterTasks, suggestedMonth, validDeadline } from "../../shared/taskViews.js";

const today = "2028-02-28";
const tasks = [
  { title: "Read notes", module: "Networks", description: "Routing lab", status: "underway", deadline: "2028-02-27" },
  { title: "Submit draft", module: "Networks", description: "Routing report", status: "completed", deadline: "2028-02-27" },
  { title: "Practical", module: "Web", description: "React", status: "not-started", deadline: today },
  { title: "Revise", module: "Web", description: "Module notes", status: "not-started", deadline: "2028-02-29" },
  { title: "Presentation", module: "Web", status: "underway", deadline: "2028-03-05" },
  { title: "Mock exam", module: "Networks", deadline: "2028-03-06" },
  { title: "Undated task", module: "Web" },
];
const find = (filters) => filterTasks(tasks, { ...emptyFilters, ...filters }, today).map((task) => task.title);

test("keywords can span fields and combine with module, date and status", () => {
  const filters = { search: "  ROUTING   notes ", module: "Networks", status: "underway", deadline: "overdue" };
  assert.deepEqual(find(filters), ["Read notes"]);
  assert.deepEqual(find({ ...filters, status: "completed" }), []);
  assert.equal(find({}).length, tasks.length);
});

test("deadline boundaries include leap day and skip undated tasks", () => {
  assert.deepEqual(find({ deadline: "today" }), ["Practical"]);
  assert.deepEqual(find({ deadline: "overdue" }), ["Read notes"]);
  assert.deepEqual(find({ deadline: "week" }), ["Practical", "Revise", "Presentation"]);
  assert.deepEqual(find({ deadline: "range", from: today, to: "2028-02-29" }), ["Practical", "Revise"]);
  assert.deepEqual(find({ deadline: "range", from: "2028-03-06" }), ["Mock exam"]);
  assert.deepEqual(find({ deadline: "range", to: "2028-02-27" }), ["Read notes", "Submit draft"]);
  assert.deepEqual(find({ deadline: "range", from: "2028-03-01", to: today }), []);
});

test("calendar uses Monday columns, correctly sized months and year boundaries", () => {
  const leap = calendarWeeks("2028-02");
  assert.equal(leap[0][1], "2028-02-01");
  assert.equal(leap.at(-1)[1], "2028-02-29");
  assert.equal(leap.flat().filter(Boolean).length, 29);
  assert.equal(calendarWeeks("2027-02").length, 4);
  assert.equal(calendarWeeks("2026-03").length, 6);
  assert.equal(adjacentMonth("2027-12", 1), "2028-01");
  assert.equal(adjacentMonth("2028-01", -1), "2027-12");
  assert.equal(validDeadline("2027-02-29"), false);
  assert.equal(validDeadline("0001-02-01"), true);
});

test("calendar opens on relevant deadlines in current, future and historical data", () => {
  assert.equal(suggestedMonth(tasks, today), "2028-02");
  assert.equal(suggestedMonth(tasks, "2027-12-15"), "2028-02");
  assert.equal(suggestedMonth(tasks, "2028-07-03"), "2028-03");
  assert.equal(suggestedMonth([{ deadline: null }], today), "2028-02");
});

test("next seven days includes the final supported date", () => {
  const records = ["9999-12-28", "9999-12-29", "9999-12-31"].map(deadline => ({ deadline }));
  const filters = { ...emptyFilters, deadline: "week" };
  assert.deepEqual(filterTasks(records, filters, "9999-12-29"), records.slice(1));
  assert.deepEqual(filterTasks(records, filters, "9999-12-31"), records.slice(2));
});
