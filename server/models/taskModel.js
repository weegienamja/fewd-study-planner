import { invalidateTasks } from "./taskSnapshot.js";
import { randomUUID } from "node:crypto";
import { taskDB } from "../db/database.js";
import { validDeadline } from "../../shared/taskViews.js";
import { TaskInputError, fieldsOnly, limits, plainText, studyHours } from "../../shared/validation.js";
export { TaskInputError };

const keys = [
  "title",
  "module",
  "description",
  "priority",
  "deadline",
  "estimatedHours",
  "actualHours",
  "status",
  "tags",
  "notes",
  "subtasks",
];
export const activeTasks = (userId) => ({ userId, deletedAt: { $exists: false } });
const versionMatch = (version) =>
  version ? { version } : { $or: [{ version: 0 }, { version: { $exists: false } }] };
export class TaskConflict extends Error {}

function children(value) {
  if (!Array.isArray(value) || value.length > limits.subtasks)
    throw new TaskInputError("Use up to 40 subtasks.");
  const ids = new Set();
  return value.map((child) => {
    fieldsOnly(child, ["id", "title", "estimatedHours", "actualHours", "done"]);
    if (
      typeof child.id !== "string" ||
      !/^[\w-]{1,64}$/.test(child.id) ||
      ids.has(child.id) ||
      typeof child.done !== "boolean"
    ) {
      throw new TaskInputError("Each subtask needs a unique identifier and a completion state.");
    }
    ids.add(child.id);
    return {
      id: child.id,
      title: plainText(child.title, "a subtask title", limits.title),
      done: child.done,
      estimatedHours: studyHours(child.estimatedHours, true),
      estimateSpecified: child.estimatedHours !== null,
      actualHours: studyHours(child.actualHours ?? 0),
    };
  });
}

function editable(input) {
  fieldsOnly(input, keys);
  const fields = {};
  for (const [key, value] of Object.entries(input)) {
    if (["title", "module", "description", "notes"].includes(key))
      fields[key] = plainText(value, key, limits[key], ["title", "module"].includes(key));
    if (key === "deadline") {
      if (!validDeadline(value)) throw new TaskInputError("Enter a valid deadline.");
      fields.deadline = value;
    }
    if (key === "priority" || key === "status") {
      const allowed = key === "priority" ? ["low", "medium", "high"] : ["not-started", "underway", "completed"];
      if (!allowed.includes(value)) throw new TaskInputError("Choose a valid " + key + ".");
      fields[key] = value;
    }
    if (key === "actualHours") fields.actualHours = studyHours(value);
    if (key === "estimatedHours") {
      fields.estimatedHours = studyHours(value, true);
      fields.estimateSpecified = value !== null;
    }
    if (key === "subtasks") fields.subtasks = children(value);
    if (key === "tags") {
      if (!Array.isArray(value) || value.length > 20) throw new TaskInputError("Use up to 20 tags.");
      fields.tags = value.map((tag) => plainText(tag, "a tag", 48));
    }
  }
  return fields;
}

function syncChildren(fields, current = {}) {
  const parts = fields.subtasks ?? current.subtasks;
  if (!parts?.length) return;
  if (fields.status === "completed") fields.subtasks = parts.map((c) => ({ ...c, done: true }));
  else if (fields.status === "not-started" || (fields.status === "underway" && parts.every((c) => c.done)))
    fields.subtasks = parts.map((c) => ({ ...c, done: false }));
  else if (fields.subtasks) {
    if (parts.every((c) => c.done)) fields.status = "completed";
    else if (parts.some((c) => c.done) || current.status === "completed") fields.status = "underway";
  }
}

export function createTask(userId, input) {
  fieldsOnly(input, keys);
  const fields = editable({
    title: "",
    module: "",
    deadline: "",
    priority: "medium",
    description: "",
    tags: [],
    estimatedHours: null,
    actualHours: 0,
    notes: "",
    ...input,
  });
  fields.status = "not-started";
  syncChildren(fields);
  const now = new Date();
  return taskDB
    .insert({ ...fields, _id: randomUUID(), userId, version: 1, createdAt: now, updatedAt: now })
    .then((task) => {
      invalidateTasks(userId);
      return task;
    });
}

export const getTasksByUser = (userId) => taskDB.find(activeTasks(userId)).sort({ createdAt: -1, _id: 1 });

async function change(userId, id, version, updates, removed = false) {
  const query = { _id: id, userId, deletedAt: { $exists: removed } };
  const current = await taskDB.findOne(query);
  if (!current) return 0;
  if (version !== undefined && version !== (current.version ?? 0))
    throw new TaskConflict("This task changed in another tab. Reopen it to review the latest version.");
  const patch = updates(current);
  const doc = await taskDB.update(
    { ...query, ...versionMatch(current.version) },
    {
      ...patch,
      $set: { ...patch.$set, updatedAt: new Date() },
      $inc: { version: 1 },
    },
    { returnUpdatedDocs: true },
  );
  if (!doc) throw new TaskConflict("This task changed while saving. Reopen it and try again.");
  invalidateTasks(userId);
  return doc;
}
export function updateTask(userId, id, input, { returnUpdatedDocs = false, version } = {}) {
  const fields = editable(input);
  if (!Object.keys(fields).length) throw new TaskInputError("Supply a task field to update.");
  return change(userId, id, version, (current) => {
    syncChildren(fields, current);
    return { $set: fields };
  }).then((doc) => (returnUpdatedDocs ? doc : Number(Boolean(doc))));
}
export function deleteTask(userId, id, version) {
  return change(userId, id, version, () => ({ $set: { deletedAt: new Date() } })).then((doc) =>
    version === undefined ? Number(Boolean(doc)) : doc,
  );
}
export function restoreTask(userId, id, version) {
  return change(userId, id, version, () => ({ $unset: { deletedAt: true } }), true);
}
