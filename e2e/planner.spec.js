import { randomUUID } from "node:crypto";
import { test, expect } from "./fixtures.js";

const passphrase = "Three open books on the desk";
const day = "2028-03-02";

async function signIn(page, username, password = passphrase) {
  await page.goto("/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "New task" })).toBeEnabled();
}

async function account(page) {
  const username = "student-" + randomUUID();
  await expect(
    await page.request.post("/api/users/register", { data: { username, password: passphrase } }),
  ).toBeOK();
  await signIn(page, username);
}

async function addTask(page, title, fields = {}) {
  const data = { title, module: "Web", deadline: day, priority: "medium", ...fields };
  await expect(await page.request.post("/api/tasks", { data })).toBeOK();
}

test("registration, cookie sessions, account isolation and sign-out across tabs", async ({
  page,
  context,
  browserName,
}) => {
  const username = "student-" + randomUUID();
  await page.goto("/register");
  await page.evaluate(() => globalThis.localStorage.setItem("token", "retired-session-format"));
  await page.reload();
  await page.getByLabel("Username").fill(username);
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(password).toBeFocused();
  await password.fill(passphrase);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  const loginResponse = page.waitForResponse((r) => r.url().endsWith("/api/users/login"));
  await signIn(page, username);
  const header = await (await loginResponse).headerValue("set-cookie");
  expect(header).toMatch(/; SameSite=Strict/i);
  const cookie = (await context.cookies()).find((item) => item.name === "study_planner_session");
  expect(cookie).toMatchObject({ httpOnly: true, path: "/api" });
  // WinCairo reports None in its cookie inspector, and sends the cookie on navigation. Check the server-side navigation guard below.
  if (browserName !== "webkit" || process.platform !== "win32") expect(cookie.sameSite).toBe("Strict");
  const away = await context.newPage();
  await away.goto(page.url().replace("127.0.0.1", "localhost"));
  const protectedURL = new URL("/api/users/session", page.url()).href;
  await away.evaluate((url) => {
    const a = globalThis.document.createElement("a");
    a.href = url;
    a.textContent = "Session check";
    globalThis.document.body.append(a);
  }, protectedURL);
  const navigation = away.waitForResponse((r) => r.url() === protectedURL);
  await away.getByRole("link", { name: "Session check" }).click();
  expect((await navigation).status()).toBe(401);
  await away.close();
  expect(await page.evaluate(() => globalThis.localStorage.getItem("token"))).toBeNull();
  await addTask(page, "Private lab notes");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Private lab notes" })).toBeVisible();
  const otherTab = await context.newPage();
  await otherTab.goto("/dashboard");
  await expect(otherTab.getByRole("heading", { name: "Private lab notes" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(otherTab.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await signIn(page, "testuser", "password123");
  await expect(page.locator(".task-list > li")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Private lab notes" })).toHaveCount(0);
});

test("a mobile user can create, edit, filter, find a calendar deadline and delete a task", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await account(page);
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Network lab");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Network lab");
  await page.getByLabel("Module", { exact: true }).fill("Networks");
  await page.getByLabel("Deadline", { exact: true }).fill(day);
  await page.getByRole("button", { name: "Create task" }).click();
  await page.getByRole("button", { name: /2 March 2028, 1 task/ }).click();
  await expect(page.getByRole("button", { name: "Show whole month" })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Routing practical");
  await page.getByRole("button", { name: "Save changes" }).click();
  const status = page.getByLabel("Status for Routing practical");
  await status.selectOption("underway");
  await expect(status).toHaveValue("underway");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("button", { name: "Search and filter tasks" }).click();
  await page.getByLabel("Search tasks").fill("missing");
  await expect(page.getByText("No tasks match your filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Routing practical" })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText(/added any tasks yet/)).toBeVisible();
});

test("the current week's workload carries eight hours forward and shows capacity and completion", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2028-03-01T12:00:00Z"));
  await account(page);
  await addTask(page, "Last week's lab", { deadline: "2028-02-24", estimatedHours: 10, actualHours: 2 });
  await addTask(page, "This week's lab", { estimatedHours: 2 });
  await addTask(page, "Next week's lab", { deadline: "2028-03-08", estimatedHours: 1 });
  await page.getByRole("button", { name: "Workload", exact: true }).click();
  await expect(page.getByText("Includes 8 h carried over from 1 overdue task.")).toBeVisible();
  await expect(page.getByText("10 h remaining")).toBeVisible();
  await page.getByLabel("Usual weekly study time (hours)").fill("9");
  await page.getByRole("button", { name: "Save study time" }).click();
  await expect(page.getByText("1 h over your weekly study time.")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: /Planned hours.*10 of 9/ })).toBeVisible();
  await page.getByLabel("Status for This week's lab").selectOption("completed");
  await expect(
    page.getByRole("progressbar", { name: /Tasks due this week completed.*1 of 1/ }),
  ).toHaveAttribute("value", "1");
  await expect(page.getByText("8 h remaining")).toBeVisible();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByText("1 h remaining")).toBeVisible();
  await expect(page.getByText(/Includes .* carried over/)).toHaveCount(0);
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await page.getByLabel("Status for Last week's lab").selectOption("completed");
  await expect(page.getByText("0 h remaining")).toBeVisible();
  await expect(page.getByText(/Includes .* carried over/)).toHaveCount(0);
});

test("list, day agenda and workload paginate without losing totals or search results", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2028-03-01T12:00:00Z"));
  await account(page);
  for (let n = 1; n <= 11; n++) await addTask(page, "Lab " + String(n).padStart(2, "0"), { estimatedHours: 1 });
  await page.reload();
  const tasks = page.locator(".task-list > li");
  await expect(tasks).toHaveCount(10);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(tasks).toHaveCount(1);
  await expect(tasks).toContainText(["Lab 11"]);
  await page.getByLabel("Search tasks").fill("Lab 01");
  await expect(tasks).toContainText(["Lab 01"]);
  await expect(page.getByText("1 of 11 tasks match")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: /2 March 2028, 11 tasks/ }).click();
  await expect(tasks).toHaveCount(10);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(tasks).toHaveCount(1);
  await page.getByRole("button", { name: "Workload", exact: true }).click();
  await expect(page.getByText("11 h remaining")).toBeVisible();
  await expect(tasks).toHaveCount(10);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(tasks).toHaveCount(1);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(tasks).toHaveCount(10);
  await expect(page.getByText("10 h remaining")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Task pages" })).toHaveCount(0);
});

test("the seven-day filter includes 31 December 9999 when viewed on the 29th", async ({ page }) => {
  await page.clock.setFixedTime(new Date("9999-12-29T12:00:00Z"));
  await account(page);
  await addTask(page, "Final deadline", { deadline: "9999-12-31" });
  await addTask(page, "Previous deadline", { deadline: "9999-12-28" });
  await page.getByLabel("Filter by deadline").selectOption("week");
  await expect(page.getByText("1 of 2 tasks match")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final deadline" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Previous deadline" })).toHaveCount(0);
});
