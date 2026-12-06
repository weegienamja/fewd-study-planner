import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { defaultAvailability } from "../../shared/availability.js";

test("account-owned reservations and versioned changes persist across a server restart", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "planner-api-"));
  let child, closed, base;
  async function start(mode) {
    child = spawn(process.execPath, ["server/app.js"], {
      env: { ...process.env, PORT: "0", PLANNER_DATA_DIR: directory, NODE_ENV: mode },
      stdio: ["ignore", "pipe", "inherit"],
      windowsHide: true,
    });
    closed = once(child, "close");
    base = await new Promise((resolve, reject) => {
      child.stdout.on("data", (s) => {
        const url = String(s).match(/http:\/\/127\.0\.0\.1:\d+/);
        if (url) resolve(url[0]);
      });
      closed.then(() => reject(Error("Server stopped before startup")), reject);
    });
  }
  t.after(async () => {
    child?.kill();
    if (closed) await closed;
    await rm(directory, { recursive: true, force: true, maxRetries: 3 });
  });
  await start("test");
  function api(path, method = "GET", body, cookie, headers = {}) {
    return fetch(base + "/api" + path, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  const cookieOf = (r) => r.headers.getSetCookie()[0].split(";")[0];
  async function login(name) {
    const data = { username: name, password: "Passphrase for local test only" };
    assert.equal((await api("/users/register", "POST", data)).status, 201);
    return cookieOf(await api("/users/login", "POST", data));
  }
  const a = await login("student-A"),
    b = await login("student-B");
  const view = "/tasks/view?today=2028-03-01&view=plan";
  assert.equal((await api(view)).status, 401);
  assert.equal((await api(view, "GET", undefined, "study_planner_session=expired-example")).status, 401);
  const fields = {
    title: "Lab practical",
    module: "Science",
    deadline: "2028-03-02",
    subtasks: [{ id: "section", title: "Analysis", estimatedHours: 1, done: false }],
  };
  for (const extra of [
    { userId: "other" },
    { title: "x".repeat(201) },
    { estimatedHours: 10001 },
    { tags: Array(21).fill("lab") },
    { subtasks: [{ ...fields.subtasks[0], userId: "other" }] },
  ]) {
    assert.equal((await api("/tasks", "POST", { ...fields, ...extra }, a)).status, 400);
  }
  assert.equal((await api("/tasks", "POST", { ...fields, notes: "x".repeat(34000) }, a)).status, 413);
  assert.equal((await api("/tasks", "POST", fields, a, { Origin: "https://unrelated.example" })).status, 403);
  const task = await (await api("/tasks", "POST", fields, a)).json(),
    path = "/tasks/" + task._id;
  assert.equal((await api(path, "PUT", { title: "Without version" }, a)).status, 428);
  const own = { "If-Match": String(task.version) };
  assert.equal((await api(path, "PUT", { title: "Different account" }, b, own)).status, 404);
  const changed = await (await api(path, "PUT", { title: "Revised practical" }, a, own)).json();
  assert.equal(changed.task.version, 2);
  assert.equal((await api(path, "PUT", { title: "Old draft" }, a, own)).status, 409);
  const session = { taskId: task._id, partId: "section", day: "2028-03-01", start: 960, end: 990 };
  const reserve = { action: "reserve", version: 0, session };
  assert.equal((await api("/tasks/planning", "PUT", reserve, b)).status, 400);
  assert.equal((await api("/tasks/planning", "PUT", reserve, a)).status, 200);
  assert.equal((await api("/tasks/planning", "PUT", reserve, a)).status, 409);
  const settings = defaultAvailability(12);
  assert.equal(
    (await api("/tasks/planning", "PUT", { action: "availability", version: 1, settings }, a)).status,
    200,
  );
  const demo = cookieOf(await api("/users/login", "POST", { username: "testuser", password: "password123" }));
  child.kill();
  await closed;
  await start("production");
  assert.deepEqual(await (await api("/config")).json(), { demo: false });
  assert.equal(
    (await api("/users/login", "POST", { username: "testuser", password: "password123" })).status,
    401,
  );
  assert.equal((await api(view, "GET", undefined, demo)).status, 401);
  const prodLogin = await api("/users/login", "POST", {
    username: "student-A",
    password: "Passphrase for local test only",
  });
  assert.match(prodLogin.headers.getSetCookie()[0], /; Secure/i);
  const result = await (await api(view, "GET", undefined, a)).json();
  assert.equal(result.version, 2);
  assert.equal(result.schedule.locked[0].title, "Revised practical / Analysis");
  assert.equal((await (await api(view, "GET", undefined, b)).json()).account.total, 0);
  assert.equal(
    (await api("/tasks/calendar.ics", "GET", undefined, a)).headers.get("x-content-type-options"),
    "nosniff",
  );
  const deleted = await (await api(path, "DELETE", undefined, a, { "If-Match": "2" })).json();
  assert.equal((await (await api(view, "GET", undefined, a)).json()).schedule.locked.length, 0);
  assert.equal(
    (await api(path + "/restore", "POST", {}, b, { "If-Match": String(deleted.version) })).status,
    404,
  );
  assert.equal(
    (await api(path + "/restore", "POST", {}, a, { "If-Match": String(deleted.version) })).status,
    200,
  );
  assert.equal((await (await api(view, "GET", undefined, a)).json()).schedule.locked.length, 1);
});
