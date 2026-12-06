import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import express from "express";

let model;
let db;
let directory;
const fields = { title: "Revise hooks", module: "FEWD", deadline: "2028-02-29", priority: "high" };

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "planner-test-"));
  process.env.PLANNER_DATA_DIR = directory;
  model = await import("../models/taskModel.js");
  db = (await import("../db/database.js")).taskDB;
});

after(async () => {
  delete process.env.PLANNER_DATA_DIR;
  await rm(directory, { recursive: true, force: true });
});

test("only the owner can list, change or remove a saved task", async () => {
  const task = await model.createTask("first-account", fields);
  const other = await model.createTask("second-account", fields);
  // Older starter versions could leave a row without a known owner.
  await db.insert({ title: "Unassigned sample" });

  const firstTasks = await model.getTasksByUser("first-account");
  const secondTasks = await model.getTasksByUser("second-account");
  assert.deepEqual(firstTasks.map((item) => item._id), [task._id]);
  assert.deepEqual(secondTasks.map((item) => item._id), [other._id]);
  assert.equal(firstTasks[0].status, "not-started");
  assert.equal(await model.updateTask("second-account", task._id, { title: "Another title" }), 0);
  assert.equal(await model.updateTask("second-account", task._id, { status: "completed" }), 0);
  assert.equal(await model.deleteTask("second-account", task._id), 0);
  assert.deepEqual((await model.getTasksByUser("first-account"))[0], task);
  assert.equal(await model.updateTask("first-account", task._id, { status: "underway" }), 1);
  assert.equal((await model.getTasksByUser("first-account"))[0].status, "underway");
  assert.equal(await model.deleteTask("first-account", task._id), 1);
  assert.deepEqual(await model.getTasksByUser("first-account"), []);
});

test("starting again preserves demo edits and other accounts' tasks", async () => {
  const { seedDemo } = await import("../db/seed.js");
  const { findUser } = await import("../models/userModel.js");
  const personal = await model.createTask("private-account", fields);
  await seedDemo();
  const demo = await findUser({ username: "testuser" });
  const examples = await model.getTasksByUser(demo._id);
  assert.equal(examples.length, 3);
  await model.deleteTask(demo._id, examples[0]._id);
  await seedDemo();
  assert.equal((await model.getTasksByUser(demo._id)).length, 2);
  assert.deepEqual(await model.getTasksByUser("private-account"), [personal]);
});

test("invalid task fields are rejected before save", async () => {
  for (const change of [
    { title: " " }, { module: "" }, { priority: "unknown" },
    { deadline: "2027-02-29" }, { deadline: "2026-04-31" }, { deadline: "" },
    { estimatedHours: -2 }, { actualHours: "not a number" }, { actualHours: 0.123 },
  ]) {
    assert.throws(() => model.createTask("validation-account", { ...fields, ...change }), model.TaskInputError);
  }
  assert.deepEqual(await model.getTasksByUser("validation-account"), []);
});

test("the API persists a creator's task edits, status changes and deletion", async (t) => {
  const app = express();
  app.use(express.json());
  app.use("/api/users", (await import("../routes/users.js")).default);
  app.use("/api/tasks", (await import("../routes/tasks.js")).default);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port + "/api";

  async function post(path, data, token) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = token;
    return fetch(base + path, { method: "POST", headers, body: JSON.stringify(data) });
  }
  async function signIn(username) {
    const credentials = { username, password: "local-test-password" };
    assert.equal((await post("/users/register", credentials)).status, 201);
    const response = await post("/users/login", credentials);
    assert.equal(response.status, 200);
    return (await response.json()).token;
  }
  async function list(token) {
    const response = await fetch(base + "/tasks", { headers: { Authorization: token } });
    assert.equal(response.status, 200);
    return response.json();
  }

  const first = await signIn("api-user-one");
  const second = await signIn("api-user-two");
  await t.test("weekly study time is private and supports zero, decimals and clearing", async () => {
    const url = base + "/users/me/study-time";
    const read = async token => (await fetch(url, { headers: { Authorization: token } })).json();
    const save = weeklyHours => fetch(url, { method: "PUT", headers: { Authorization: first, "Content-Type": "application/json" }, body: JSON.stringify({ weeklyHours }) });
    assert.equal((await fetch(url)).status, 401);
    assert.deepEqual(await read(first), {weeklyHours: null});
    for (const value of [0, 12.5, null]) {
      assert.equal((await save(value)).status, 200);
      assert.deepEqual(await read(first), { weeklyHours: value });
      assert.deepEqual(await read(second), { weeklyHours: null });
    }
    assert.equal((await save(169)).status, 400);
  });
  const response = await post("/tasks", fields, first);
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.deepEqual((await list(first)).map(task => task._id), [saved._id]);
  assert.deepEqual(await list(second), []);

  const taskUrl = base + "/tasks/" + saved._id;
  const headers = { Authorization: first, "Content-Type": "application/json" };
  const edit = await fetch(taskUrl, {
    method: "PUT", headers, body: JSON.stringify({ title: "  Revise components  ", description: "Lecture six" }),
  });
  assert.equal(edit.status, 200);
  const edited = (await edit.json()).task;
  assert.equal(edited.title, "Revise components");
  assert.equal(edited.module, fields.module);
  assert.equal(edited.description, "Lecture six");
  assert.deepEqual((await list(first))[0], edited);

  for (const status of ["underway", "completed", "not-started"]) {
    const changed = await fetch(taskUrl + "/status", { method: "PATCH", headers, body: JSON.stringify({ status }) });
    assert.equal(changed.status, 200);
    assert.equal((await changed.json()).task.status, status);
    assert.equal((await list(first))[0].status, status);
  }

  assert.equal((await fetch(taskUrl, { method: "DELETE", headers })).status, 200);
  assert.deepEqual(await list(first), []);
  const stale = await fetch(taskUrl, { method: "PUT", headers, body: JSON.stringify({ title: "Late edit" }) });
  assert.equal(stale.status, 404);
});
