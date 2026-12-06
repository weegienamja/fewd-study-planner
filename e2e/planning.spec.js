import axe from "axe-core";
import { test, expect } from "./fixtures.js";

async function start(page) {
  await page.clock.setFixedTime(new Date("2028-03-01T08:00:00Z"));
  const credentials = { username: "planner-test", password: "Long library passphrase for testing" };
  await expect(await page.request.post("/api/users/register", { data: credentials })).toBeOK();
  await expect(await page.request.post("/api/users/login", { data: credentials })).toBeOK();
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "New task" })).toBeEnabled();
}
const view = (page, name) => page.getByRole("button", { name, exact: true }).click();
test("subtask effort, availability, acceptance, rescheduling, export and persistent undo", async ({
  page,
  context,
}) => {
  await start(page);
  await view(page, "New task");
  await page.getByLabel("Title", { exact: true }).fill("Physics practical");
  await page.getByLabel("Module", { exact: true }).fill("Physics");
  await page.getByLabel("Deadline", { exact: true }).fill("2028-03-03");
  await page.getByText("Subtasks", { exact: true }).click();
  await view(page, "Add subtask");
  await page.getByLabel("Subtask title").fill("Calculate uncertainty");
  await page.getByLabel("Subtask estimate (h)").fill("1");
  await view(page, "Create task");
  await expect(page.getByText("0 of 1 subtasks complete")).toBeVisible();
  await view(page, "Availability");
  await page.getByLabel("Wednesday", { exact: true }).fill("09:00-10:00, 14:00-15:00");
  await page.getByLabel("Maximum session (minutes)").fill("60");
  await view(page, "Save availability");
  await expect(page.getByText("Availability saved.")).toBeVisible();
  await view(page, "Study plan");
  const sessions = page.locator(".session-list li");
  await expect(sessions.first()).toContainText("09:00 to 10:00");
  await expect(sessions.first()).toContainText("Calculate uncertainty");
  await sessions.first().getByRole("button", { name: "Accept" }).click();
  await expect(sessions.first()).toContainText("Locked session");
  await sessions.first().getByRole("button", { name: "Reschedule" }).click();
  await page.getByLabel("Start time").fill("14:00");
  await page.getByLabel("End time").fill("15:00");
  await view(page, "Save session");
  await expect(sessions.first()).toContainText("14:00 to 15:00");
  await view(page, "Calendar");
  await page.getByLabel("Calendar interval").selectOption("week");
  await expect(page.getByText(/2028-03-01 · 14:00 to 15:00/)).toBeVisible();
  const exported = await page.request.get("/api/tasks/calendar.ics");
  expect(await exported.text()).toContain("DTSTART:20280301T140000");
  await page.getByRole("button", { name: "Thursday, 2 March 2028", exact: true }).click();
  await view(page, "Add task for 2028-03-02");
  await expect(page.getByLabel("Deadline", { exact: true })).toHaveValue("2028-03-02");
  await view(page, "Cancel");
  await view(page, "List");
  const tab = await context.newPage();
  await tab.goto("/dashboard");
  await expect(tab.getByRole("heading", { name: "Physics practical" })).toBeVisible();
  await view(page, "Delete");
  await view(page, "Confirm delete");
  await expect(tab.getByText(/added any tasks yet/)).toBeVisible();
  await view(page, "Undo deletion");
  await expect(tab.getByRole("heading", { name: "Physics practical" })).toBeVisible();
  await page.getByLabel("Status for Physics practical").selectOption("completed");
  await expect(page.getByText("1 of 1 subtasks complete")).toBeVisible();
  await view(page, "Overview");
  await expect(page.locator(".ledger")).toContainText("1 of 1");
  await expect(page.getByText("No upcoming sessions.")).toBeVisible();
});
test("a stale editor keeps its draft and reports another tab's change", async ({ page, context }) => {
  await start(page);
  await page.request.post("/api/tasks", {
    data: { title: "First title", module: "Biology", deadline: "2028-03-02" },
  });
  await page.reload();
  await view(page, "Edit");
  await page.getByLabel("Title", { exact: true }).fill("Unsaved draft");
  const tab = await context.newPage();
  await tab.goto("/dashboard");
  await view(tab, "Edit");
  await tab.getByLabel("Title", { exact: true }).fill("Saved by second tab");
  await view(tab, "Save changes");
  await expect(tab.getByRole("heading", { name: "Saved by second tab" })).toBeVisible();
  await view(page, "Save changes");
  await expect(page.getByRole("alert")).toContainText(/changed/);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Unsaved draft");
  await view(page, "Cancel");
  await expect(page.getByRole("heading", { name: "Saved by second tab" })).toBeVisible();
});
test("calendar and settings support keyboard navigation, readable errors and accessible names", async ({
  page,
}) => {
  await start(page);
  await view(page, "Availability");
  await page.getByLabel("Monday", { exact: true }).fill("09:00-10:30, 10:00-11:00");
  await view(page, "Save availability");
  await expect(page.getByRole("alert")).toContainText("separate time periods");
  await page.getByLabel("Monday", { exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Tuesday", { exact: true })).toBeFocused();
  const snapshot = await page.locator("main").ariaSnapshot();
  expect(snapshot).toContain("Weekly study periods");
  expect(snapshot).toContain("Monday");
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () =>
    (
      await globalThis.axe.run(globalThis.document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"] },
      })
    ).violations.map((v) => v.id),
  );
  expect(violations).toEqual([]);
});
test("temporary server errors offer recovery and search sends one debounced request", async ({ page }) => {
  await start(page);
  await page.route("**/api/tasks/view?**", (route) =>
    route.fulfill({ status: 503, contentType: "text/plain", body: "Offline" }),
  );
  await view(page, "Calendar");
  await expect(page.getByRole("alert")).toContainText("503");
  await page.unroute("**/api/tasks/view?**");
  await view(page, "Retry");
  await expect(page.getByLabel("Calendar interval")).toBeVisible();
  await view(page, "List");
  const requests = [];
  page.on("request", (r) => {
    if (r.url().includes("/tasks/view?")) requests.push(new URL(r.url()).searchParams.get("search"));
  });
  await page.getByLabel("Search tasks").pressSequentially("ecology", { delay: 20 });
  await expect(page.getByText("No tasks match your filters.")).toBeVisible();
  await expect.poll(() => requests.filter(Boolean)).toEqual(["ecology"]);
});
test("advanced filters and sort order survive reload without sharing search text", async ({ page }) => {
  await start(page);
  for (const task of [
    { title: "Final essay", priority: "high", estimatedHours: 10 },
    { title: "Archive readings", priority: "low", estimatedHours: 0 },
    { title: "Research notes", priority: "medium", estimatedHours: null },
  ]) {
    await expect(
      await page.request.post("/api/tasks", { data: { ...task, module: "History", deadline: "2028-03-01" } }),
    ).toBeOK();
  }
  await page.reload();
  await page.getByText("More filters and sorting").click();
  await page.getByRole("combobox", { name: "Remaining effort", exact: true }).selectOption("short");
  await expect(page.getByText("1 of 3 tasks match")).toBeVisible();
  await expect(page.locator(".task-list h3")).toHaveText(["Archive readings"]);
  await page.getByRole("combobox", { name: "Remaining effort", exact: true }).selectOption("");
  await page.getByRole("combobox", { name: "Deadline feasibility", exact: true }).selectOption("Infeasible");
  await expect(page.locator(".task-list h3")).toHaveText(["Final essay"]);
  await view(page, "Clear filters");
  await page.getByRole("combobox", { name: "Sort tasks", exact: true }).selectOption("title");
  await expect(page.locator(".task-list h3")).toHaveText(["Archive readings", "Final essay", "Research notes"]);
  await page.getByLabel("Search tasks").fill("private search phrase");
  await expect(page.getByText("No tasks match your filters.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Search tasks")).toHaveValue("");
  await page.getByText("More filters and sorting").click();
  await expect(page.getByRole("combobox", { name: "Sort tasks", exact: true })).toHaveValue("title");
});
test("long task content and task forms fit all six requested widths", async ({ page }) => {
  await start(page);
  await expect(
    await page.request.post("/api/tasks", {
      data: { title: "A".repeat(200), module: "M".repeat(100), deadline: "2028-03-01", estimatedHours: 10000 },
    }),
  ).toBeOK();
  await page.reload();
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ["List", "Calendar", "Workload", "Study plan", "Overview", "Availability"]) {
      await view(page, name);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        { List: "Your tasks", Calendar: "Deadline calendar", Workload: "Weekly workload" }[name] || name,
      );
      await page
        .locator(
          {
            List: ".task-list",
            Calendar: ".month-grid",
            Workload: ".workload-summary",
            "Study plan": ".session-list",
            Overview: ".ledger",
            Availability: ".day-setting",
          }[name],
        )
        .first()
        .waitFor();
      expect(
        await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
        name + " at " + width,
      ).toBeLessThanOrEqual(width);
    }
    await view(page, "New task");
    await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
    expect(await page.evaluate(() => globalThis.document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await view(page, "Cancel");
  }
});
