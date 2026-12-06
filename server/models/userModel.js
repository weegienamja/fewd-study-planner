import { userDB } from "../db/database.js";
import { randomUUID } from "node:crypto";

export async function createUser({ username, password }) {
  await userDB.ensureIndex({ fieldName: "username", unique: true });
  return userDB.insert({ _id: randomUUID(), username, password });
}

export const findUser = ({ username }) => userDB.findOne({ username });

export const getStudyTime = (id) => userDB.findOne({ _id: id }, { weeklyHours: 1 });
export const setStudyTime = (id, weeklyHours) => userDB.update({ _id: id }, { $set: { weeklyHours } });
