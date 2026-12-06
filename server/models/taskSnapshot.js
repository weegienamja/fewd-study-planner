import { taskDB } from "../db/database.js";

// Keep recent account reads together. Mutations discard the entry before returning to the client.
const snapshots = new Map();
export function invalidateTasks(userId) {
  snapshots.delete(userId);
}
export function taskSnapshot(userId) {
  let entry = snapshots.get(userId);
  if (!entry || Date.now() - entry.at > 60000) {
    if (snapshots.size >= 8) snapshots.delete(snapshots.keys().next().value);
    const tasks = taskDB
      .find(
        { userId, deletedAt: { $exists: false } },
        { notes: 0, tags: 0, userId: 0, createdAt: 0, updatedAt: 0 },
      )
      .exec();
    entry = { at: Date.now(), tasks };
    snapshots.set(userId, entry);
    tasks.catch(() => {
      if (snapshots.get(userId) === entry) snapshots.delete(userId);
    });
  }
  return entry.tasks;
}
