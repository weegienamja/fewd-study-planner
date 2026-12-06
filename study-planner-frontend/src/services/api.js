async function request(path, { method = "GET", data, userId, signal } = {}) {
  const headers = {};
  if (data !== undefined) headers["Content-Type"] = "application/json";
  if (userId) headers["X-Planner-Account"] = userId;
  const response = await fetch("/api" + path, { method, headers, credentials: "same-origin", signal,
    body: data === undefined ? undefined : JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "The request failed. Please try again.");
    error.status = response.status;
    throw error;
  }
  return result;
}

export const loginUser = data => request("/users/login", { method: "POST", data });
export const registerUser = data => request("/users/register", { method: "POST", data });
export const getSession = () => request("/users/session");
export const signOut = userId => request("/users/logout", { userId, method: "POST" });
export const getView = (userId, query, signal) => request("/tasks/view?" + query, { userId, signal });
export const createTask = (userId, data) => request("/tasks", { userId, method: "POST", data });
const taskPath = id => "/tasks/" + encodeURIComponent(id);
export const editTask = (userId, id, data) => request(taskPath(id), { userId, method: "PUT", data });
export const changeTaskStatus = (userId, id, status) => request(taskPath(id) + "/status", { userId, method: "PATCH", data: { status } });
export const deleteTask = (userId, id) => request(taskPath(id), { userId, method: "DELETE" });
export const getStudyTime = (userId, signal) => request("/users/me/study-time", { userId, signal });
export const saveStudyTime = (userId, weeklyHours) => request("/users/me/study-time", { userId, method: "PUT", data: { weeklyHours } });
