async function request(path, { method = "GET", data, userId, signal, version } = {}) {
  const headers = {};
  if (data !== undefined) headers["Content-Type"] = "application/json";
  if (userId) headers["X-Planner-Account"] = userId;
  if (version !== undefined) headers["If-Match"] = String(version);
  const timeout = AbortSignal.timeout(15000);
  let response, result;
  try {
    response = await fetch("/api" + path, {
      method,
      headers,
      credentials: "same-origin",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (response.headers.get("Content-Type")?.includes("application/json")) {
      result = await response.json();
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    if (timeout.aborted)
      throw new Error("The server took too long to reply. Refresh before retrying a change.", { cause: err });
    if (err instanceof SyntaxError)
      throw new Error("The server returned unreadable data. Refresh and try again.", { cause: err });
    throw new Error("Could not reach the planner. Check your connection and refresh before retrying.", {
      cause: err,
    });
  }
  if (!response.ok) {
    const error = new Error(
      result?.error || "The server returned error " + response.status + ". Refresh and try again.",
    );
    error.status = response.status;
    if (error.status === 401 && userId) window.dispatchEvent(new Event("planner-expired"));
    throw error;
  }
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result) ||
    (path.startsWith("/tasks/view") && (!result.account || !Array.isArray(result.items))) ||
    (["/users/session", "/users/login"].includes(path) && typeof result.userId !== "string")
  )
    throw new Error("The server returned an unexpected response. Refresh and try again.");
  if (path.startsWith("/tasks/view")) {
    const valid = {
      list: () => true,
      calendar: () => result.calendar?.days && Array.isArray(result.sessions),
      workload: () => result.week?.start && Array.isArray(result.summary?.rows),
      availability: () => Array.isArray(result.settings?.week),
      plan: () => Array.isArray(result.schedule?.recommendations),
      overview: () => Array.isArray(result.modules) && Array.isArray(result.schedule?.locked),
    };
    if (!Object.hasOwn(valid, result.view) || !valid[result.view]())
      throw new Error("The planner returned incomplete view data. Refresh and try again.");
  }
  return result;
}

export const loginUser = (data) => request("/users/login", { method: "POST", data });
export const registerUser = (data) => request("/users/register", { method: "POST", data });
export const getSession = () => request("/users/session");
export const signOut = (userId) => request("/users/logout", { userId, method: "POST" });
export const getView = (userId, query, signal) => request("/tasks/view?" + query, { userId, signal });
export const createTask = (userId, data) => request("/tasks", { userId, method: "POST", data });
const taskPath = (id) => "/tasks/" + encodeURIComponent(id);
export const editTask = (userId, id, data, version) =>
  request(taskPath(id), { userId, method: "PUT", data, version });
export const changeTaskStatus = (userId, id, status, version) =>
  request(taskPath(id) + "/status", { userId, method: "PATCH", version, data: { status } });
export const deleteTask = (userId, id, version) => request(taskPath(id), { userId, method: "DELETE", version });
export const getStudyTime = (userId, signal) => request("/users/me/study-time", { userId, signal });
export const saveStudyTime = (userId, weeklyHours) =>
  request("/users/me/study-time", { userId, method: "PUT", data: { weeklyHours } });
export const restoreTask = (userId, id, version) =>
  request(taskPath(id) + "/restore", { userId, method: "POST", version });
export const getConfig = () => request("/config");
export const savePlanning = (userId, data) => request("/tasks/planning", { method: "PUT", userId, data });
