import Datastore from "nedb-promises";
import { join } from "node:path";

const directory = process.env.PLANNER_DATA_DIR || import.meta.dirname;
export const taskDB = Datastore.create({ filename: join(directory, "tasks.db"), autoload: true });
export const userDB = Datastore.create({ filename: join(directory, "users.db"), autoload: true });
export const sessionDB = Datastore.create({ filename: join(directory, "sessions.db"), autoload: true });
