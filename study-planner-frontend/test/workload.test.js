import assert from "node:assert/strict";
import test from "node:test";
import { summariseWorkload, weekOf } from "../../shared/workload.js";

test("Monday to Sunday weeks include year and leap-day boundaries", () => {
  assert.deepEqual(weekOf("2027-01-03"), {
    start: "2026-12-28", end: "2027-01-03", previous: "2026-12-21", next: "2027-01-04",
  });
  assert.equal(weekOf("2028-02-29").end, "2028-03-05");
  assert.equal(weekOf("9999-12-31").end, "9999-12-31");
});

test("uses unfinished work due in the week and distinguishes missing estimates from zero hours left", () => {
  const base = { title: "Lab", module: "Web", deadline: "2028-02-29", status: "underway" };
  const records = [
    { ...base, estimatedHours: "3.15", actualHours: "1.05" },
    { ...base, estimatedHours: 2, actualHours: 3 },
    { ...base, module: "Networks" },
    { ...base, estimatedHours: 99, status: "completed" },
    { ...base, estimatedHours: 99, deadline: "2028-03-06" },
    { ...base, estimatedHours: 99, deadline: null },
  ];
  const summary = summariseWorkload(records, weekOf(base.deadline), base.deadline);
  assert.equal(summary.remaining, 210);
  assert.equal(summary.missing, 1);
  assert.equal(summary.due.length, 3);
  assert.deepEqual(summary.rows.map(row => [row.name, row.remaining, row.missing]), [["Web", 210, 0], ["Networks", 0, 1]]);
  assert.equal(summariseWorkload(records, weekOf("2028-03-20"), "2028-03-20").nearest, "2028-03-06");
});

test("earlier unfinished hours carry into the current week once, across year boundaries", () => {
  const today = "2029-01-03";
  const lab = { title: "Lab", module: "Web", deadline: "2028-12-30", estimatedHours: 10, actualHours: 2 };
  const tasks = [lab, { ...lab, estimatedHours: 0 }, { ...lab, status: "completed" },
    { ...lab, deadline: "2029-01-01", estimatedHours: 3 }, { ...lab, deadline: "2029-01-09" }];
  const current = summariseWorkload(tasks, weekOf(today), today);
  assert.deepEqual(current.carryover, { count: 2, hours: 800 });
  assert.deepEqual([current.remaining, current.due.length, current.missing, current.completed], [900, 3, 1, 0]);
  const last = summariseWorkload(tasks, weekOf(lab.deadline), today);
  assert.deepEqual([last.carryover.count, last.remaining, last.completed], [0, 800, 1]);
  const next = summariseWorkload(tasks, weekOf("2029-01-09"), today);
  assert.deepEqual([next.carryover.count, next.remaining, next.due.length], [0, 800, 1]);
});
