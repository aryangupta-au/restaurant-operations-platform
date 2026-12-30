import { useState } from "react";
import { api, setToken } from "../api/client";
import type { User } from "../types";
import { ErrorNote } from "../components/ui";

const DEMO = [
  ["manager@example.com.au", "Manager123!"],
  ["waiter@example.com.au", "Waiter123!"],
  ["host@example.com.au", "Host123!"],
  ["kitchen@example.com.au", "Kitchen123!"],
] as const;

export function LoginPage({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState("manager@example.com.au");
  const [password, setPassword] = useState("Manager123!");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const { token, user } = await api.login(email, password);
      setToken(token);
      onLogin(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    }
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={submit}>
        <h1>Wattle &amp; Vine</h1>
        <p className="muted">Restaurant operations console — synthetic sample data only.</p>
        <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required /></label>
        <label>Password<input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required /></label>
        <ErrorNote message={error} />
        <button className="primary" type="submit">Sign in</button>
        <p className="muted small">Demo accounts (sample):</p>
        <ul className="demo-list">
          {DEMO.map(([e, p]) => (
            <li key={e}><button type="button" className="link" onClick={() => { setEmail(e); setPassword(p); }}>{e}</button></li>
          ))}
        </ul>
      </form>
    </div>
  );
}
