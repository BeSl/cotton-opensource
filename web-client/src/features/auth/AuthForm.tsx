import { useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./AuthForm.module.scss";
import { backend, toFriendlyError } from "../../services/backend";
import { useAppStore } from "../../store/useAppStore";

type Mode = "login" | "register";

export function AuthForm() {
  const navigate = useNavigate();
  const setAuth = useAppStore((s) => s.setAuth);
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubmit = mode === "login" ? Boolean(username && password) : Boolean(username && email && password);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const auth = mode === "login" ? await backend.login(username, password) : await backend.register({ username, email, password });
      setAuth(auth.token, auth.user);
      navigate("/app");
    } catch (err) { setError(toFriendlyError(err, "Failed")); }
    finally { setLoading(false); }
  }

  return (
    <div className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Cotton</h1>
          <p className={styles.subtitle}>Workspace messenger</p>
        </div>
        <div className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${mode === "login" ? styles.tabActive : ""}`} onClick={() => setMode("login")}>Sign in</button>
          <button type="button" className={`${styles.tab} ${mode === "register" ? styles.tabActive : ""}`} onClick={() => setMode("register")}>Register</button>
        </div>
        <form className={styles.form} onSubmit={onSubmit}>
          <div className={styles.field}><label className={styles.label}>Username</label><input className={styles.input} value={username} onChange={(e) => setUsername(e.target.value)} /></div>
          {mode === "register" && <div className={styles.field}><label className={styles.label}>Email</label><input className={styles.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
          <div className={styles.field}><label className={styles.label}>Password</label><input className={styles.input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {error && <p className={styles.error}>{error}</p>}
          <button className={styles.submit} type="submit" disabled={!canSubmit || loading}>{loading ? "..." : mode === "login" ? "Sign in" : "Create"}</button>
        </form>
      </div>
    </div>
  );
}