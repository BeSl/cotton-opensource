import { motion } from "framer-motion";
import { Cloud, LogIn, UserPlus } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../i18n/useI18n";
import type { AuthFormState } from "../types/chat";

export function AuthScreen({
  onLogin,
  onRegister,
  isBusy,
  error,
}: {
  onLogin: (form: AuthFormState) => void;
  onRegister: (form: AuthFormState) => void;
  isBusy: boolean;
  error: string | null;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const { t } = useI18n();
  const [form, setForm] = useState<AuthFormState>({
    username: "",
    email: "",
    password: "",
    displayName: "",
  });

  const update = (key: keyof AuthFormState, value: string) =>
    setForm((state) => ({ ...state, [key]: value }));

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--app-bg)] px-6">
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-[440px] rounded-[28px] border border-[var(--panel-border)] bg-[var(--window-bg)] p-8 shadow-[0_24px_60px_rgba(15,23,36,0.08)]"
      >
        <div className="mb-8 flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-[linear-gradient(135deg,#7da2ff_0%,#98bbff_100%)] text-white">
            <Cloud size={24} fill="currentColor" strokeWidth={1.8} />
          </div>
          <div>
            <div className="text-xl font-semibold tracking-[-0.04em] text-[var(--text-strong)]">{t("app.title")}</div>
            <div className="text-sm text-[var(--text-muted)]">{t("app.connectBackend")}</div>
          </div>
        </div>

        <div className="mb-6 flex rounded-full bg-[var(--search-bg)] p-1">
          <button
            onClick={() => setMode("login")}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-medium ${mode === "login" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            {t("auth.signIn")}
          </button>
          <button
            onClick={() => setMode("register")}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-medium ${mode === "register" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            {t("auth.register")}
          </button>
        </div>

        <div className="space-y-4">
          <input
            value={form.username}
            onChange={(event) => update("username", event.target.value)}
            placeholder={t("auth.username")}
            className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
          />
          {mode === "register" ? (
            <>
              <input
                value={form.displayName}
                onChange={(event) => update("displayName", event.target.value)}
                placeholder={t("auth.displayName")}
                className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
              />
              <input
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
                placeholder={t("auth.email")}
                className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
              />
            </>
          ) : null}
          <input
            type="password"
            value={form.password}
            onChange={(event) => update("password", event.target.value)}
            placeholder={t("auth.password")}
            className="h-12 w-full rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
          />
        </div>

        {error ? <div className="mt-4 text-sm text-[#e25d6a]">{error}</div> : null}

        <button
          disabled={isBusy}
          onClick={() => (mode === "login" ? onLogin(form) : onRegister(form))}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#8fb0ff] text-sm font-semibold text-white transition hover:bg-[#7ea2f8] disabled:opacity-60"
        >
          {mode === "login" ? <LogIn size={16} /> : <UserPlus size={16} />}
          {mode === "login" ? t("auth.signIn") : t("auth.createAccount")}
        </button>
      </motion.section>
    </main>
  );
}
