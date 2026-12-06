import { useContext, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { AuthContext } from "../context/AuthContext";
import { getConfig, loginUser, registerUser } from "../services/api";
import PlannerHeader from "../components/PlannerHeader";

export default function Access({ register = false }) {
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    let active = true;
    getConfig()
      .then((value) => {
        if (active) setDemo(value.demo);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const title = register ? "Create an account" : "Sign in";

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    try {
      if (register) {
        await registerUser(fields);
        navigate("/", { replace: true });
      } else {
        const { userId } = await loginUser(fields);
        login(userId);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PlannerHeader
        title={title}
        detail={
          register
            ? "Create a local account for your study tasks."
            : "Use your Study Planner username and password."
        }
      />
      <main className="wrap access" id="planner-content" tabIndex="-1">
        <div className="access-form">
          <form onSubmit={submit}>
            <label>
              Username
              <input name="username" autoComplete="username" required />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                minLength={register ? 15 : undefined}
                aria-describedby={register ? "password-help" : undefined}
                autoComplete={register ? "new-password" : "current-password"}
                required
              />
            </label>
            {register && (
              <small id="password-help">
                Use at least 15 characters, including two different characters. The limit is 72 UTF-8 bytes.
              </small>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : title}</button>
          </form>
          <Link to={register ? "/" : "/register"}>{register ? "Back to sign in" : "Create an account"}</Link>
        </div>
        {!register && demo && (
          <details className="demo-login" open>
            <summary>Try the demo account</summary>
            <p>Use this shared account to explore the planner.</p>
            <dl>
              <dt>Username</dt>
              <dd>testuser</dd>
              <dt>Password</dt>
              <dd>password123</dd>
            </dl>
          </details>
        )}
      </main>
    </>
  );
}
