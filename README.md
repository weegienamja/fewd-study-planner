# Student Study Planner

A React single-page app built on the [FEWD coursework starter](https://github.com/FionaMacRaeFairlie/FEWD-coursework-starter-2627). Express handles sign-in, validation and account-owned records. Both tiers run on one local port.

## Run locally

Install Node.js 24 with npm. Extract the ZIP or clone the repository. In the folder containing this README and `package.json`, run:

```sh
npm install
npm start
```

Open **http://127.0.0.1:5173** in Chrome or another modern browser. In Windows PowerShell, use `npm.cmd` if script execution is restricted. Stop the server with Ctrl+C.

On first launch the app creates **testuser** with password **password123** and three example tasks. Their deadlines are relative to that first launch. Register a separate account for your own tasks. Accounts and tasks persist in `server/db/` between runs.

New accounts require at least 15 characters, including two distinct characters, up to bcrypt's 72-byte limit. Existing passwords continue to work. Sign in once after upgrading from the JWT version. The browser keeps a one-hour, HttpOnly, SameSite=Strict session cookie. The server stores its digest, checks expiry on each request and revokes it on sign-out. HTTPS enables the Secure flag. Login allows 10 failed attempts per IP in 15 minutes. Registration allows 6 attempts per IP in the same period. These local limits reset when the server restarts.

## Use the planner

- Select **New task** to enter a title, module, deadline, priority and optional description. Open a task's **Edit** form to change details. The status selector saves immediately. Deletion asks for confirmation.
- The **List** places unfinished tasks in deadline order, followed by completed tasks. **List** and **Calendar** share keyword, module, deadline and status filters. Custom ranges include both dates. Select a marked calendar day to see its tasks.
- All three views show up to 10 tasks per page. Search, calendar day counts and weekly totals cover the entire matching collection.
- **Workload** adds unfinished tasks due before Monday to the current week's deadlines. A ten-hour task from last week with two hours logged adds eight hours to this week. The summary shows the carried hours and task count. Completing the task removes it from the workload. Other weeks show tasks due in that Monday–Sunday period.
- Enter your usual weekly study time to see planned hours against capacity and the exact spare hours or shortfall. A second bar tracks completion among tasks with deadlines in the selected week. Tasks without estimates are counted and flagged.

## Check the project

```sh
npm test
npm run lint
npx playwright install chromium
npm run test:e2e
npm run build
npm run preview
```

The Playwright suite builds the app, starts it on a free port and uses a temporary database. It covers desktop and mobile layouts in Chromium, account isolation, cookie sign-in and logout across tabs, task editing, filters, calendar deadlines, carryover, progress and pagination. The Node tests also cover the final supported date, 31 December 9999.

Stop the development server before starting the preview. The preview serves the built site and the same API at the local address above. The repository excludes installed packages, generated builds, test results and runtime databases.
