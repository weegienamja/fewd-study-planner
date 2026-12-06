import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import express from "express";
import cookieParser from "cookie-parser";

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
  assert.deepEqual(
    firstTasks.map((item) => item._id),
    [task._id],
  );
  assert.deepEqual(
    secondTasks.map((item) => item._id),
    [other._id],
  );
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
    { title: " " },
    { module: "" },
    { priority: "unknown" },
    { deadline: "2027-02-29" },
    { deadline: "2026-04-31" },
    { deadline: "" },
    { estimatedHours: -2 },
    { actualHours: "not a number" },
    { actualHours: 0.123 },
  ]) {
    assert.throws(() => model.createTask("validation-account", { ...fields, ...change }), model.TaskInputError);
  }
  assert.deepEqual(await model.getTasksByUser("validation-account"), []);
});

test("the API persists a creator's task edits, status changes and deletion", async (t) => {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use("/api/users", (await import("../routes/users.js")).default);
  app.use("/api/tasks", (await import("../routes/tasks.js")).default);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port + "/api";

  async function post(path, data, cookie) {
    const headers = { "Content-Type": "application/json" };
    if (cookie) headers.Cookie = cookie;
    return fetch(base + path, { method: "POST", headers, body: JSON.stringify(data) });
  }
  async function signIn(username) {
    const credentials = { username, password: "local-test-password" };
    assert.equal((await post("/users/register", credentials)).status, 201);
    const response = await post("/users/login", credentials);
    assert.equal(response.status, 200);
    assert.deepEqual(Object.keys(await response.json()), ["userId"]);
    const header = response.headers.getSetCookie()[0];
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Strict/);
    return header.split(";")[0];
  }
  async function list(cookie) {
    const response = await fetch(base + "/tasks", { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);
    return response.json();
  }

  const first = await signIn("api-user-one");
  const second = await signIn("api-user-two");
  await t.test("weekly study time is private and supports zero, decimals and clearing", async () => {
    const url = base + "/users/me/study-time";
    const read = async (cookie) => (await fetch(url, { headers: { Cookie: cookie } })).json();
    const save = (weeklyHours) =>
      fetch(url, {
        method: "PUT",
        headers: { Cookie: first, "Content-Type": "application/json" },
        body: JSON.stringify({ weeklyHours }),
      });
    assert.equal((await fetch(url)).status, 401);
    assert.deepEqual(await read(first), { weeklyHours: null });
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
  assert.deepEqual(
    (await list(first)).map((task) => task._id),
    [saved._id],
  );
  assert.deepEqual(await list(second), []);
  const viewUrl = base + "/tasks/view?today=2028-02-29";
  const readView = (cookie) => fetch(viewUrl, { headers: { Cookie: cookie } });
  assert.deepEqual(
    (await (await readView(first)).json()).items.map((task) => task._id),
    [saved._id],
  );
  assert.equal((await (await readView(second)).json()).account.total, 0);
  assert.equal((await fetch(viewUrl + "&page=0", { headers: { Cookie: first } })).status, 400);
  assert.equal(
    (await fetch(viewUrl, { headers: { Cookie: second, "X-Planner-Account": saved.userId } })).status,
    401,
  );

  const taskUrl = base + "/tasks/" + saved._id;
  const headers = { Cookie: first, "Content-Type": "application/json", "If-Match": String(saved.version) };
  const edit = await fetch(taskUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({ title: "  Revise components  ", description: "Lecture six" }),
  });
  assert.equal(edit.status, 200);
  const edited = (await edit.json()).task;
  assert.equal(edited.title, "Revise components");
  assert.equal(edited.module, fields.module);
  assert.equal(edited.description, "Lecture six");
  assert.deepEqual((await list(first))[0], edited);

  headers["If-Match"] = String(edited.version);
  for (const status of ["underway", "completed", "not-started"]) {
    const changed = await fetch(taskUrl + "/status", {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status }),
    });
    assert.equal(changed.status, 200);
    const updated = (await changed.json()).task;
    assert.equal(updated.status, status);
    headers["If-Match"] = String(updated.version);
    assert.equal((await list(first))[0].status, status);
  }

  assert.equal((await fetch(taskUrl, { method: "DELETE", headers })).status, 200);
  assert.deepEqual(await list(first), []);
  const stale = await fetch(taskUrl, { method: "PUT", headers, body: JSON.stringify({ title: "Late edit" }) });
  assert.equal(stale.status, 404);

  await t.test("sessions expire and revoke, signup rules apply and auth attempts are limited", async () => {
    assert.equal((await post("/users/logout", {}, first)).status, 200);
    assert.equal((await fetch(base + "/users/session", { headers: { Cookie: first } })).status, 401);
    assert.equal((await fetch(base + "/users/session", { headers: { Cookie: second } })).status, 200);
    for (const password of ["too short", "x".repeat(20), "x".repeat(72) + "y", "hello"]) {
      assert.equal((await post("/users/register", { username: "weak", password })).status, 400);
    }
    const limited = await post("/users/register", {
      username: "extra",
      password: "long enough for a passphrase",
    });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("Retry-After")) > 0);
    const existing = await post("/users/login", { username: "testuser", password: "password123" });
    assert.equal(existing.status, 200);
    const { userId } = await existing.json();
    const { sessionDB } = await import("../db/database.js");
    const cookie = existing.headers.getSetCookie()[0].split(";")[0];
    const stored = await sessionDB.findOne({ userId });
    assert.ok(stored.expiresAt > new Date());
    assert.notEqual(stored._id, cookie.split("=")[1]);
    await sessionDB.update({ _id: stored._id }, { $set: { expiresAt: new Date(0) } });
    assert.equal((await fetch(viewUrl, { headers: { Cookie: cookie } })).status, 401);
    for (let i = 0; i < 10; i++) {
      assert.equal(
        (await post("/users/login", { username: "unused-test-account", password: "example" })).status,
        401,
      );
    }
    assert.equal(
      (await post("/users/login", { username: "unused-test-account", password: "example" })).status,
      429,
    );
  });
});
