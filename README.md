# Student Study Planner

A local React and Express planner based on the [FEWD starter](https://github.com/FionaMacRaeFairlie/FEWD-coursework-starter-2627). Vite serves the client. NeDB stores accounts, tasks and opaque sessions. No external services or API keys are required.

## Run

Use Node.js 24 and npm. From the folder containing `package.json`:

```sh
npm ci
npm start
```

Open **http://127.0.0.1:5173**. Stop with Ctrl+C. For the compiled app, run `npm run build` followed by `npm run preview`. PowerShell users can use `npm.cmd` and `npx.cmd`.

Local development and preview seed **testuser** with password **password123** once. Register a separate account for private tasks. Data lives in `server/db/` or the directory set by `PLANNER_DATA_DIR`. Back up that directory with the server stopped. Existing accounts and tasks remain readable. An old zero-hour estimate is treated as unknown until explicitly entered again.

## Plan study time

- **List** supports combined search, filters and sorting. Non-sensitive choices are remembered per account. Search terms, module names and dates stay out of browser storage.
- **Calendar** shows deadlines and accepted study sessions by month or week. Select a day to add a task. Export downloads an iCalendar file with floating local session times and all-day deadlines.
- **Workload** combines this week's deadlines with unfinished work from earlier weeks. Other weeks show work due within that week. Daily availability takes over from the weekly budget once saved.
- **Availability** accepts multiple periods per weekday and dated exceptions. Blank days are unavailable. The initial timetable distributes the existing weekly budget, or ten hours if none was set. Set session length and breaks here.
- **Study plan** schedules whole minutes over the next 28 local dates. Earlier deadlines come first, then higher priority, then a stable task ID. Overdue tasks receive recovery time. Each task or subtask rounds its known remaining effort up to the next minute. Breaks, commitments and accepted sessions reserve time before new recommendations. A recommendation becomes a reservation only when accepted or rescheduled. Clock-change dates are excluded from automatic allocation.
- **Overview** compares deadlines, module effort, recorded hours and scheduled work. Unknown estimates are shown separately. Work beyond the horizon may need a later plan. A shortfall within the horizon describes this allocation under the displayed constraints.
- With subtasks, child estimates and logged hours supply the total. The parent values remain stored and resume if all subtasks are removed. Completing the parent completes its children. Recording hours or accepting a session never records a completion date.
- Updates use task or planning versions. A conflicting edit prompts review. Last deletion can be undone in the current dashboard. The server can restore the matching deleted version during the seven-day retention period.

## Runtime settings

The default server binds to loopback. Production mode (`NODE_ENV=production`) disables demo creation, demo login and existing demo sessions, and requires secure cookies. To disable the demo locally set `PLANNER_DEMO=0`. For a local HTTPS reverse proxy, specify the external HTTPS `PLANNER_ORIGIN`, set `TRUST_LOCAL_PROXY=1` only for a trusted loopback proxy and configure that proxy to replace forwarded headers. `PORT` changes the listening port. `COOKIE_SECURE=1` also enables secure cookies outside production.

New usernames allow up to 80 characters. Passphrases require at least 15 characters, two distinct non-padding characters and at most 72 UTF-8 bytes. Sign-in allows ten failed attempts per IP in 15 minutes and registration allows six attempts. Limits are local to one process. Session cookies are HttpOnly, SameSite=Strict and expire after one hour. JSON task edits, status changes, deletions and restores require the current version as an `If-Match` header.

## Verify

```sh
npm run lint
npm test
npx playwright install chromium firefox webkit
npm run test:e2e
npm audit
```

The browser suite builds the app and uses a separate temporary database for each test. GitHub Actions runs the same functional checks on Linux. The optional measurement harness uses synthetic records, Chromium and axe-core. After building, run `node scripts/measure.mjs after ../planner-evidence` for timings and screenshots.
