import express from "express";
import { authenticate } from "../middleware/auth.js";
import { getPlannerView } from "../models/plannerView.js";
import { createTask, deleteTask, getTasksByUser, TaskInputError, updateTask } from "../models/taskModel.js";

const router = express.Router();
router.use(authenticate);

// Express 4 needs asynchronous errors forwarded to its error middleware.
const handle = (handler) => (req, res, next) => handler(req, res).catch(next);

router.get("/view", handle(async (req, res) => res.json(await getPlannerView(req.userId, req.query))));

router.get("/", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await getTasksByUser(req.userId));
}));

router.post("/", handle(async (req, res) => {
  res.status(201).json(await createTask(req.userId, req.body));
}));

async function sendUpdatedTask(req, res, fields, message) {
  const task = await updateTask(req.userId, req.params.id, fields, { returnUpdatedDocs: true });
  if (!task) return res.status(404).json({ error: "Task not found." });
  res.json({ message, task });
}

router.put("/:id", handle((req, res) => sendUpdatedTask(req, res, req.body, "Updated")));

router.patch("/:id/status", handle((req, res) =>
  sendUpdatedTask(req, res, { status: req.body.status }, "Status updated")
));

router.delete("/:id", handle(async (req, res) => {
  const affected = await deleteTask(req.userId, req.params.id);
  if (!affected) return res.status(404).json({ error: "Task not found." });
  res.json({ message: "Deleted" });
}));

router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof TaskInputError) return res.status(400).json({ error: err.message });
  console.error("Task database operation failed:", err.message);
  res.status(500).json({ error: "The task request could not be completed." });
});

export default router;
