import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./AuthForm.module.scss";
import { login, register } from "../../api/auth";
import { toFriendlyError } from "../../api/client";
import { useAppStore } from "../../store/useAppStore";

type AuthMode = "login" | "register";

export function AuthForm() {
  const navigate = useNavigate();
  const setAuth = useAppStore((state) => state.setAuth);
  
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const canSubmit = useMemo(() => {
    if (mode === "login") return Boolean(username.trim() && password.trim());
    return Boolean(username.trim() && email.trim() && password.trim());
  }, [email, mode, password, username]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const auth =
        mode === "login"
          ? await login({ username: username.trim(), password })
          : await register({
              username: username.trim(),
              email: email.trim(),
              password,
              display_name: displayName.trim() || undefined,
            });
      setAuth(auth.token, auth.user);
      navigate("/");
    } catch (submitError) {
      setError(toFriendlyError(submitError, "Authentication failed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.header}>
          <h1 className={styles.title}>Cotton</h1>
          <p className={styles.subtitle}>Dense secure workspace messaging client</p>
        </div>
        <div className={styles.tabs}>
          <button type="button" className={`${styles.tab} ${mode === "login" ? styles.tabActive : ""}`} onClick={() => setMode("login")}>Sign in</button>
          <button type="button" className={`${styles.tab} ${mode === "register" ? styles.tabActive : ""}`} onClick={() => setMode("register")}>Register</button>
        </div>
        <form className={styles.form} onSubmit={onSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="username">Username</label>
            <input id="username" className={styles.input} value={username} onChange={(event) => setUsername(event.target.value)} />
          </div>
          {mode === "register" ? (
            <>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="email">Email</label>
                <input id="email" type="email" className={styles.input} value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="display-name">Display name</label>
                <input id="display-name" className={styles.input} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
              </div>
            </>
          ) : null}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="password">Password</label>
            <input id="password" type="password" className={styles.input} value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error ? <p className={styles.error}>{error}</p> : null}
          <button className={styles.submit} type="submit" disabled={!canSubmit || loading}>
            {loading ? "Working..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
