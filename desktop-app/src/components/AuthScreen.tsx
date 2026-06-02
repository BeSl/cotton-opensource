import { motion } from "framer-motion";
import { LogIn, UserPlus } from "lucide-react";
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
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="grid min-h-full place-items-center px-6 py-12"
    >
      <motion.section
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: 0.15, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[440px] rounded-[28px] border border-[var(--panel-border)] bg-[var(--window-bg)] p-8 shadow-[0_24px_60px_rgba(15,23,36,0.08)]"
      >
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
          className="mb-8 text-center"
        >
          <div className="text-3xl font-semibold tracking-[-0.04em] text-[var(--text-strong)]">
            Cotton
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.3 }}
          className="mb-6 flex rounded-full bg-[var(--search-bg)] p-1"
        >
          <button
            onClick={() => setMode("login")}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-medium transition-all ${mode === "login" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            {t("auth.signIn")}
          </button>
          <button
            onClick={() => setMode("register")}
            className={`flex-1 rounded-full px-4 py-2 text-sm font-medium transition-all ${mode === "register" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            {t("auth.register")}
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.4 }}
          className="space-y-4"
        >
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
        </motion.div>

        {error ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mt-4 text-sm text-[#e25d6a]"
          >
            {error}
          </motion.div>
        ) : null}

        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.4 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={isBusy}
          onClick={() => (mode === "login" ? onLogin(form) : onRegister(form))}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#8fb0ff] text-sm font-semibold text-white transition hover:bg-[#7ea2f8] disabled:opacity-60"
        >
          {mode === "login" ? <LogIn size={16} /> : <UserPlus size={16} />}
          {mode === "login" ? t("auth.signIn") : t("auth.createAccount")}
        </motion.button>
      </motion.section>
    </motion.main>
  );
}
