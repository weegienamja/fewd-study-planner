import { useCallback, useEffect, useRef, useState } from "react";
import { AuthContext } from "./AuthContext";
import { getSession, signOut } from "../services/api";

const changeKey = "study-planner-session-change";

export function AuthProvider({ children }) {
  const [userId, setUserId] = useState(undefined);
  const [error, setError] = useState("");
  const version = useRef(0);

  const refresh = useCallback(() => {
    const current = ++version.current;
    return getSession()
      .then((session) => {
        if (current === version.current) {
          setError("");
          setUserId(session.userId);
        }
      })
      .catch((err) => {
        if (current !== version.current) return;
        if (err.status === 401) {
          setError("");
          setUserId(null);
        } else setError("Could not check your session.");
      });
  }, []);

  useEffect(() => {
    localStorage.removeItem("token"); // Remove the credential left by earlier releases.
    function sync(event) {
      if (event.key === changeKey) {
        setUserId(undefined);
        void refresh();
      }
    }
    window.addEventListener("storage", sync);
    window.addEventListener("planner-expired", refresh);
    void refresh();
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("planner-expired", refresh);
    };
  }, [refresh]);

  function setAccount(id) {
    version.current++;
    setUserId(id);
    setError("");
    // Only a change notification crosses tabs. The credential stays in the HttpOnly cookie.
    localStorage.setItem(changeKey, crypto.randomUUID());
  }
  async function logout() {
    try {
      await signOut(userId);
      setAccount(null);
    } catch (err) {
      if (err.status === 401) await refresh();
      else setError("Could not sign out. Check your connection and try again.");
    }
  }
  if (error)
    return (
      <main className="wrap">
        <p role="alert">{error}</p>
        <button onClick={refresh}>Retry</button>
      </main>
    );
  if (userId === undefined)
    return (
      <p className="wrap" role="status">
        Checking your session…
      </p>
    );
  return (
    <AuthContext.Provider value={{ userId, login: setAccount, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}
