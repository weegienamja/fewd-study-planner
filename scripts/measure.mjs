import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
const require = createRequire(resolve("package.json"));
const { chromium } = require("playwright");
const mode = process.argv[2] || "after";
if (!["before", "after"].includes(mode) || !process.argv[3])
  throw new Error("Use node scripts/measure.mjs before|after <evidence directory>.");
const out = resolve(process.argv[3]);
await mkdir(out, { recursive: true });
const dbdir = await mkdtemp(join(tmpdir(), "planner-measure-"));
process.env.PLANNER_DATA_DIR = dbdir;
const moduleAt = (f) => import(pathToFileURL(resolve(f)));
const { seedDemo } = await moduleAt("server/db/seed.js");
await seedDemo();
const { taskDB, userDB } = await moduleAt("server/db/database.js");
const demo = await userDB.findOne({ username: "testuser" });
await taskDB.remove({ userId: demo._id }, { multi: true });
const browser = await chromium.launch();
const results = [];
// Wall-clock timings include response decoding. Discard the warm-up, then take the median of five requests.
let previous = 0;
try {
  for (const size of [100, 1000, 10000]) {
    const tasks = Array.from({ length: size - previous }, (_, i) => {
      const n = previous + i;
      return {
        _id: "bench-" + n,
        userId: demo._id,
        title:
          ["Routing practical", "Reading notes", "Draft literature review", "Prepare seminar"][n % 4] + " " + n,
        module: ["Networks", "Literature", "Engineering"][n % 3],
        priority: ["high", "medium", "low"][n % 3],
        status: n % 7 ? "underway" : "completed",
        deadline: "2028-03-" + String((n % 28) + 1).padStart(2, "0"),
        estimatedHours: 2,
        actualHours: 0.5,
        description: "Synthetic study task for measurement.",
      };
    });
    await taskDB.insert(tasks);
    previous = size;
    const child = spawn(process.execPath, ["server/app.js"], {
      env: { ...process.env, PORT: "0", NODE_ENV: "test" },
      stdio: ["ignore", "pipe", "inherit"],
      windowsHide: true,
    });
    const closed = once(child, "close");
    try {
      const base = await new Promise((res, rej) => {
        child.stdout.on("data", (chunk) => {
          const m = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
          if (m) res(m[0]);
        });
        closed.then(() => rej(Error("server stopped")), rej);
      });
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });
      await page.clock.setFixedTime(new Date("2028-03-01T08:00:00Z"));
      await page.request.post(base + "/api/users/login", {
        data: { username: "testuser", password: "password123" },
      });
      const times = {};
      if (mode === "after") {
        const { studyPlan } = await moduleAt("shared/schedule.js");
        const { defaultAvailability } = await moduleAt("shared/availability.js");
        const all = await taskDB.find({ userId: demo._id });
        const trials = [];
        for (let i = 0; i < 6; i++) {
          const begin = performance.now();
          const plan = studyPlan(all, defaultAvailability(10), [], "2028-03-01", 480);
          if (i) trials.push(performance.now() - begin);
          if (!plan.risks.size) throw Error("Expected outstanding tasks");
        }
        times.engine = Math.round(trials.sort((a, b) => a - b)[2] * 100) / 100;
        times.harnessRssMiB = Math.round(process.memoryUsage().rss / 1048576);
      }
      for (const [name, q] of Object.entries({
        list: "",
        search: "&search=routing",
        filter: "&module=Networks",
        ...(mode === "after" ? { plan: "&view=plan" } : {}),
      })) {
        const samples = [];
        for (let i = 0; i < 6; i++) {
          const s = performance.now();
          const res = await page.request.get(base + "/api/tasks/view?today=2028-03-01&minute=480" + q);
          if (!res.ok()) throw Error(await res.text());
          await res.json();
          if (i) samples.push(performance.now() - s);
        }
        times[name] = Math.round(samples.sort((a, b) => a - b)[2] * 10) / 10;
      }
      const start = performance.now();
      await page.goto(base + "/dashboard");
      await page.locator(".task-list > li").first().waitFor();
      times.render = Math.round(performance.now() - start);
      if (size === 100) {
        for (const width of mode === "before" ? [390, 1440] : [320, 390, 768, 1024, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          for (const view of mode === "before"
            ? ["List", "Calendar", "Workload"]
            : ["List", "Calendar", "Workload", "Study plan", "Overview", "Availability"]) {
            await page.getByRole("button", { name: view, exact: true }).click();
            const selector = {
              List: ".task-list",
              Calendar: ".month-grid",
              Workload: ".workload-summary",
              "Study plan": ".session-list",
              Overview: ".overview-lead",
              Availability: ".day-setting",
            }[view];
            await page.locator(selector).first().waitFor();
            await page.waitForLoadState("networkidle");
            await page.evaluate(() => globalThis.document.fonts.ready);
            await page.evaluate(require("axe-core").source);
            const issues = await page.evaluate(async () => {
              const r = await globalThis.axe.run(globalThis.document, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
                },
              });
              return r.violations.map((v) => [v.id, v.nodes[0].target]);
            });
            const overflow = await page.evaluate(
              () => globalThis.document.documentElement.scrollWidth > globalThis.innerWidth,
            );
            results.push({ width, view, issues, overflow });
            if (
              (width === 390 || width === 1440) &&
              (view === "List" || (mode === "after" && view === "Study plan"))
            )
              await page.screenshot({
                path: join(out, mode + "-" + view.replace(" ", "-") + "-" + width + ".png"),
              });
          }
        }
      }
      results.push({ size, ...times });
      console.log(JSON.stringify({ size, ...times }));
      await page.close();
    } finally {
      child.kill();
      await closed;
    }
  }
} finally {
  await browser.close();
  await rm(dbdir, { recursive: true, force: true, maxRetries: 3 });
  await writeFile(join(out, mode + ".json"), JSON.stringify(results, null, 2));
}
