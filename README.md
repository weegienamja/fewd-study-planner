# Student Study Planner

A React single-page app built on the [FEWD coursework starter](https://github.com/FionaMacRaeFairlie/FEWD-coursework-starter-2627). Express handles sign-in, validation and account-owned records. Both tiers run on one local port.

## Run locally

Install Node.js 24 with npm. Extract the ZIP or clone the repository. In the folder containing this README and `package.json`, run:

```sh
npm install
npm start
```

Open **http://127.0.0.1:5173** in Chrome or another modern browser. In Windows PowerShell, use `npm.cmd` if script execution is restricted. Stop the server with Ctrl+C.

On first launch the app creates **testuser** with password **password123** and three example tasks. Their deadlines are relative to that first launch. Register a separate account for your own tasks. Records persist in `server/db/` between runs. Restarting the server requires a fresh sign-in unless you configure a stable private `JWT_SECRET`.

## Use the planner

- Select **New task** to enter a title, module, deadline, priority and optional description. Open a task's **Edit** form to change details. The status selector saves immediately. Deletion asks for confirmation.
- The **List** places unfinished tasks in deadline order, followed by completed tasks. **List** and **Calendar** share keyword, module, deadline and status filters. Custom ranges include both dates. Select a marked calendar day to see its tasks.
- **Workload** compares the study hours you have available with unfinished tasks due in the selected Monday–Sunday week. A five-hour task with two hours logged contributes three hours. A task without an estimate is flagged separately.

## Check the project

```sh
npm test
npm run lint
npm run build
npm run preview
```

Stop the development server before starting the preview. The preview serves the built site and the same API at the local address above. Tests use temporary data. The repository excludes installed packages, generated builds and runtime databases.
