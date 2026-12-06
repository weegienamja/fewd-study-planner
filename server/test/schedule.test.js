import test from "node:test";
import assert from "node:assert/strict";
import { defaultAvailability, validateAvailability } from "../../shared/availability.js";
import { studyPlan } from "../../shared/schedule.js";
import { effort } from "../../shared/effort.js";

const today = "2028-02-28",
  settings = defaultAvailability(10);
const task = (id, changes = {}) => ({
  _id: id,
  title: id,
  priority: "medium",
  status: "underway",
  deadline: today,
  estimatedHours: 1,
  actualHours: 0,
  ...changes,
});
const run = (tasks, options = settings, locks = [], day = today) => studyPlan(tasks, options, locks, day);
test("missing, explicitly zero, completed and ambiguous legacy estimates", () => {
  const tasks = [
    task("missing", { estimatedHours: null }),
    task("legacy", { estimatedHours: 0 }),
    task("zero", { estimatedHours: 0, estimateSpecified: true }),
    task("finished", { status: "completed" }),
  ];
  const p = run(tasks);
  assert.equal(p.unknown, 2);
  assert.equal(p.risks.get("zero").missing, 0);
  assert.equal(p.risks.has("finished"), false);
  assert.equal(p.recommendations.length, 0);
});
test("equal deadlines use priority, compete for minutes and respect session breaks", () => {
  const tasks = [task("A", { priority: "low" }), task("B", { priority: "high" })];
  const p = run(tasks);
  assert.deepEqual(
    p.recommendations.map((s) => [s.taskId, s.start, s.end]),
    [
      ["B", 960, 1010],
      ["B", 1020, 1030],
      ["A", 1040, 1080],
    ],
  );
  assert.equal(p.risks.get("A").shortfall, 20);
  assert.deepEqual(run([...tasks].reverse()), p);
  assert.equal(run(tasks, defaultAvailability(0)).shortfall, 120);
});
test("locked work reserves effort exactly once and commitments compete for time", () => {
  const locks = [
    { id: "s", taskId: "A", day: today, start: 960, end: 990 },
    { id: "c", title: "Lecture", day: today, start: 1010, end: 1040 },
  ];
  const p = run([task("A")], settings, locks);
  assert.equal(p.allocated, 60);
  assert.equal(
    p.recommendations.reduce((n, s) => n + s.end - s.start, 0),
    30,
  );
  const conflict = run([task("A")], settings, [...locks, { ...locks[1], id: "c2", start: 980 }]);
  assert.ok(conflict.locked.every((s) => s.issue === "Time conflict"));
  assert.equal(run([], settings, [locks[0]]).locked.length, 0);
});
test("new deadlines, exceptions, elapsed minutes, overdue recovery and horizon limits", () => {
  const unavailable = { ...settings, exceptions: { [today]: [] } };
  assert.equal(run([task("a")], unavailable).allocated, 0);
  assert.equal(run([task("a", { deadline: "2028-02-29" })], unavailable).recommendations[0].day, "2028-02-29");
  assert.equal(studyPlan([task("a")], settings, [], today, 1070).allocated, 10);
  assert.equal(run([task("a", { deadline: "2028-02-27" })]).risks.get("a").risk, "Overdue");
  assert.equal(
    run([task("a", { deadline: "9999-12-31", estimatedHours: 10000 })]).risks.get("a").risk,
    "Beyond horizon",
  );
  assert.equal(run([task("a", { deadline: "9999-12-31" })], settings, [], "9999-12-31").end, "9999-12-31");
  assert.throws(() =>
    validateAvailability({
      ...settings,
      exceptions: {
        [today]: [
          [0, 100],
          [90, 120],
        ],
      },
    }),
  );
});
test("children replace parent estimates, track progress and schedule outstanding work by subtask", () => {
  const parent = task("p", {
    estimatedHours: 100,
    subtasks: [
      { id: "a", title: "Notes", estimatedHours: 2, done: true },
      { id: "b", title: "Draft", estimatedHours: 1.25, actualHours: 0.25, done: false },
    ],
  });
  assert.deepEqual(effort(parent), { estimated: 325, recorded: 25, remaining: 100, missing: 0, progress: 50 });
  assert.ok(run([parent]).recommendations.every((s) => s.partId === "b"));
});
test("ten thousand tasks never overlap, exceed capacity or generate after their deadline", () => {
  const tasks = Array.from({ length: 10000 }, (_, i) =>
    task(String(i), { deadline: "2028-03-" + String(1 + (i % 20)).padStart(2, "0") }),
  );
  const p = run(tasks),
    last = new Map();
  for (const s of p.recommendations) {
    assert.ok(s.start >= (last.get(s.day) ?? 0));
    assert.ok(s.end <= 1080 && s.start >= 960 && s.end - s.start <= 50);
    assert.ok(s.day <= s.deadline);
    last.set(s.day, s.end + 10);
  }
  assert.equal(p.required, p.shortfall + p.allocated);
  assert.ok(p.allocated <= p.available);
  assert.equal(p.risks.size, 10000);
});
test("breaks span adjacent availability periods, midnight and recently finished reservations", () => {
  const cfg = {
    ...settings,
    session: 30,
    rest: 10,
    exceptions: { [today]: [[1380, 1440]], "2028-02-29": [[0, 120]] },
  };
  const p = run([task("a", { estimatedHours: 2, deadline: "2028-02-29" })], cfg, [
    { id: "late", day: today, start: 1410, end: 1440, title: "Meeting" },
  ]);
  assert.equal(p.recommendations.find((s) => s.day === "2028-02-29").start, 10);
  const current = studyPlan(
    [task("a")],
    settings,
    [{ id: "m", day: today, start: 960, end: 990, title: "Class" }],
    today,
    993,
  );
  assert.equal(current.recommendations[0].start, 1000);
});
test("logged effort affects sorting progress without marking a standalone task complete", () => {
  assert.equal(effort(task("half", { estimatedHours: 2, actualHours: 1 })).progress, 50);
  assert.equal(effort(task("over", { estimatedHours: 1, actualHours: 2 })).progress, 99);
  assert.equal(effort(task("done", { status: "completed" })).progress, 100);
});
