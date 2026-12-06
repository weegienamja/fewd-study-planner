import bcrypt from "bcrypt";
import { createTask, updateTask } from "../models/taskModel.js";
import { createUser, findUser } from "../models/userModel.js";

function dayFromToday(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export async function seedDemo() {
  if (await findUser({ username: "testuser" })) return;
  const password = await bcrypt.hash("password123", 10);
  const user = await createUser({ username: "testuser", password });
  const examples = [
    { title: "Study React hooks", module: "Front-End Web Development", description: "Practise useState and useEffect.", deadline: dayFromToday(0), priority: "high", estimatedHours: 5, actualHours: 2, status: "underway" },
    { title: "Write coursework report", module: "Web Development", description: "Explain the architecture and state management.", deadline: dayFromToday(2), priority: "medium", estimatedHours: 8, status: "not-started" },
    { title: "Revise REST APIs", module: "Software Engineering", description: "Review endpoints and HTTP methods.", deadline: dayFromToday(-1), priority: "low", estimatedHours: 3, actualHours: 3, status: "completed" },
  ];
  for (const { status, ...fields } of examples) {
    const task = await createTask(user._id, fields);
    if (status !== task.status) await updateTask(user._id, task._id, { status });
  }
}
