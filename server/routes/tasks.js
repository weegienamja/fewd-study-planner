import { calendarExport } from "../models/calendarExport.js";
import { preferences, savePlanning } from "../models/planning.js";
import express from "express";
import { authenticate } from "../middleware/auth.js";
import { getPlannerView } from "../models/plannerView.js";
import {
  createTask,
  deleteTask,
  getTasksByUser,
  restoreTask,
  TaskConflict,
  TaskInputError,
  updateTask,
} from "../models/taskModel.js";

const router = express.Router();
router.use(authenticate);

// Express 4 needs asynchronous errors forwarded to its error middleware.
const handle = (handler) => (req, res, next) => handler(req, res).catch(next);

router.put(
  "/planning",
  handle(async (req, res) => res.json(await savePlanning(req.userId, req.body))),
);
router.get(
  "/calendar.ics",
  handle(async (req, res) => {
    const [tasks, prefs] = await Promise.all([getTasksByUser(req.userId), preferences(req.userId)]);
    res.attachment("study-planner.ics").type("text/calendar").send(calendarExport(tasks, prefs.reservations));
  }),
);
router.get(
  "/view",
  handle(async (req, res) => res.json(await getPlannerView(req.userId, req.query))),
);

router.get(
  "/",
  handle(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(await getTasksByUser(req.userId));
  }),
);

router.post(
  "/",
  handle(async (req, res) => {
    res.status(201).json(await createTask(req.userId, req.body));
  }),
);

router.param("id", (req, res, next, id) => {
  if (!/^[\w-]{1,100}$/.test(id)) return res.status(400).json({ error: "Invalid task identifier." });
  const raw = req.get("If-Match");
  if (raw !== undefined && !/^\d{1,10}$/.test(raw))
    return res.status(400).json({ error: "Invalid task version." });
  if (raw === undefined)
    return res.status(428).json({ error: "Refresh the task and send its version with If-Match." });
  req.taskVersion = Number(raw);
  next();
});
async function sendUpdatedTask(req, res, fields, message) {
  const task = await updateTask(req.userId, req.params.id, fields, {
    returnUpdatedDocs: true,
    version: req.taskVersion,
  });
  if (!task) return res.status(404).json({ error: "Task not found." });
  res.json({ message, task });
}

router.put(
  "/:id",
  handle((req, res) => sendUpdatedTask(req, res, req.body, "Updated")),
);

router.patch(
  "/:id/status",
  handle(async (req, res) => {
    if (!req.body || Object.keys(req.body).length !== 1 || !Object.hasOwn(req.body, "status"))
      throw new TaskInputError("Supply only the task status.");
    return sendUpdatedTask(req, res, req.body, "Status updated");
  }),
);

router.delete(
  "/:id",
  handle(async (req, res) => {
    const affected = await deleteTask(req.userId, req.params.id, req.taskVersion);
    if (!affected) return res.status(404).json({ error: "Task not found." });
    res.json({ message: "Deleted", version: affected.version });
  }),
);

router.post(
  "/:id/restore",
  handle(async (req, res) => {
    if (req.taskVersion === undefined)
      return res.status(428).json({ error: "Supply the deleted task version." });
    const task = await restoreTask(req.userId, req.params.id, req.taskVersion);
    if (!task) return res.status(404).json({ error: "This deletion is no longer available to undo." });
    res.json({ task });
  }),
);

router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof TaskConflict) return res.status(409).json({ error: err.message });
  if (err instanceof TaskInputError) return res.status(400).json({ error: err.message });
  console.error("Task database operation failed:", err.message);
  res.status(500).json({ error: "The task request could not be completed." });
});

export default router;
