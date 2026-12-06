import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base } from "@playwright/test";

// Each test starts the built app on a free port with its own disposable database.
export const test = base.extend({
  plannerURL: [
    async ({ browserName }, use) => {
      const directory = await mkdtemp(join(tmpdir(), "study-planner-" + browserName + "-"));
      const child = spawn(process.execPath, ["server/app.js"], {
        env: {
          ...process.env,
          NODE_ENV: "test",
          PLANNER_DEMO: "1",
          PORT: "0",
          PLANNER_DATA_DIR: directory,
          COOKIE_SECURE: "0",
        },
        stdio: ["ignore", "pipe", "inherit"],
        windowsHide: true,
      });
      const closed = once(child, "close");
      try {
        let output = "";
        const url = await new Promise((resolve, reject) => {
          closed.then(([code]) => reject(new Error("Planner stopped with code " + code)), reject);
          child.stdout.on("data", (chunk) => {
            output += chunk;
            const match = output.match(/http:\/\/127\.0\.0\.1:\d+(?=\s)/);
            if (match) resolve(match[0]);
          });
        });
        await use(url);
      } finally {
        child.kill();
        await closed;
        await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      }
    },
    { scope: "test" },
  ],
  baseURL: async ({ plannerURL }, use) => {
    await use(plannerURL);
  },
});

export { expect } from "@playwright/test";
