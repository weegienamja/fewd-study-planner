import { useContext, useState } from "react";
import { Link, useNavigate } from "react-router";
import { AuthContext } from "../context/AuthContext";
import { loginUser, registerUser } from "../services/api";

export default function Access({ register = false }) {
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
        const { token } = await loginUser(fields);
        login(token);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="access">
      <h1>Study planner</h1>
      <h2>{title}</h2>
      <form onSubmit={submit}>
        <label>Username<input name="username" autoComplete="username" required /></label>
        <label>Password<input type="password" name="password" autoComplete={register ? "new-password" : "current-password"} required /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "Please wait…" : register ? "Create account" : title}</button>
      </form>
      <Link to={register ? "/" : "/register"}>{register ? "Back to sign in" : "Create an account"}</Link>
      {!register && <details className="demo-login"><summary>Try the demo account</summary><p>Username <code>testuser</code><br />Password <code>password123</code></p></details>}
    </main>
  );
}
