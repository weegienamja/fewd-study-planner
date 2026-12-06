import { useSyncExternalStore } from "react";
import { AuthContext } from "./AuthContext";

const readToken = () => localStorage.getItem("token");

function subscribe(listener) {
  window.addEventListener("storage", listener);
  window.addEventListener("planner-session", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("planner-session", listener);
  };
}

function login(token) {
  localStorage.setItem("token", token);
  window.dispatchEvent(new Event("planner-session"));
}

function logout(token) {
  // A late response from an old session must not sign out the next account.
  if (readToken() !== token) return;
  localStorage.removeItem("token");
  window.dispatchEvent(new Event("planner-session"));
}

export function AuthProvider({ children }) {
  const token = useSyncExternalStore(subscribe, readToken);
  return <AuthContext.Provider value={{ token, login, logout }}>{children}</AuthContext.Provider>;
}
