import { taskDB } from "../db/database.js";
import { randomUUID } from "node:crypto";

const priorities = ["low", "medium", "high"];
const statuses = ["not-started", "underway", "completed"];

export class TaskInputError extends Error {}

function cleanText(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TaskInputError(`Enter a ${label}.`);
  }
  return value.trim();
}

function cleanDeadline(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    throw new TaskInputError("Enter a valid deadline.");
  }
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new TaskInputError("Enter a valid deadline.");
  }
  return value;
}

function choice(value, options, label) {
  if (!options.includes(value)) throw new TaskInputError(`Choose a valid ${label}.`);
  return value;
}

function editableFields(input) {
  const fields = {};
  if ("title" in input) fields.title = cleanText(input.title, "title");
  if ("module" in input) fields.module = cleanText(input.module, "module");
  if ("deadline" in input) fields.deadline = cleanDeadline(input.deadline);
  if ("priority" in input) fields.priority = choice(input.priority, priorities, "priority");
  if ("status" in input) fields.status = choice(input.status, statuses, "status");
  if ("description" in input) {
    if (typeof input.description !== "string") throw new TaskInputError("Enter a text description.");
    fields.description = input.description.trim();
  }
  // These optional planner fields are also used by the supplied sample data.
  for (const key of ["estimatedHours", "actualHours"]) {
    if (!Object.hasOwn(input, key)) continue;
    const raw = input[key];
    const hours = typeof raw === "string" ? Number(raw.trim()) : raw;
    if (!Number.isFinite(hours) || hours < 0 || !Number.isSafeInteger(Math.round(hours * 100)) ||
        Number(hours.toFixed(2)) !== hours) {
      throw new TaskInputError("Enter non-negative study hours with up to two decimal places.");
    }
    fields[key] = hours;
  }
  if ("tags" in input) {
    if (!Array.isArray(input.tags) || !input.tags.every(tag => typeof tag === "string")) {
      throw new TaskInputError("Tags must be a list of words.");
    }
    fields.tags = input.tags;
  }
  if ("notes" in input) {
    if (typeof input.notes !== "string") throw new TaskInputError("Notes must contain text.");
    fields.notes = input.notes;
  }
  return fields;
}

export function createTask(userId, input) {
  const fields = editableFields({
    title: "", module: "", deadline: "", priority: "medium", description: "",
    tags: [], estimatedHours: 0, actualHours: 0, notes: "", ...input,
  });
  const now = new Date();
  return taskDB.insert({
    ...fields, _id: randomUUID(), userId, status: "not-started",
    createdAt: now, updatedAt: now,
  });
}

export function getTasksByUser(userId, filters = {}) {
  const query = { userId };
  for (const key of ["module", "priority", "status"]) {
    if (filters[key]) query[key] = filters[key];
  }
  return taskDB.find(query).sort({ createdAt: -1, _id: 1 });
}

export function updateTask(userId, id, input, { returnUpdatedDocs = false } = {}) {
  const fields = editableFields(input);
  if (!Object.keys(fields).length) throw new TaskInputError("Supply a task field to update.");
  return taskDB.update(
    { _id: id, userId },
    { $set: { ...fields, updatedAt: new Date() } },
    { returnUpdatedDocs },
  );
}

export function deleteTask(userId, id) {
  return taskDB.remove({ _id: id, userId });
}
