const BASE_URL = "/api";

async function request(path, options) {
  const response = await fetch(BASE_URL + path, options);
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "The request failed. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function sendJson(path, data, token, method = "POST") {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = token;
  return request(path, { method, headers, body: JSON.stringify(data) });
}

export const loginUser = (credentials) => sendJson("/users/login", credentials);
export const registerUser = (credentials) => sendJson("/users/register", credentials);
export const getTasks = (token, signal) => request("/tasks", { headers: { Authorization: token }, signal });
export const createTask = (token, task) => sendJson("/tasks", task, token);
const taskPath = (id) => "/tasks/" + encodeURIComponent(id);
export const editTask = (token, id, fields) => sendJson(taskPath(id), fields, token, "PUT");
export const changeTaskStatus = (token, id, status) => sendJson(taskPath(id) + "/status", { status }, token, "PATCH");
export const deleteTask = (token, id) => request(taskPath(id), { method: "DELETE", headers: { Authorization: token } });
export const getStudyTime = (token, signal) => request("/users/me/study-time", { headers: { Authorization: token }, signal });
export const saveStudyTime = (token, weeklyHours) => sendJson("/users/me/study-time", { weeklyHours }, token, "PUT");
