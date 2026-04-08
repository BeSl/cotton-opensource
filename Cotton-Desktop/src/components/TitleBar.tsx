import { getCurrentWindow } from "@tauri-apps/api/window";
import { MoonStar, SunMedium, Cloud, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import type { Language, ThemeMode } from "../types/chat";

const appWindow = getCurrentWindow();

function ControlIcon({
  type,
  maximized = false,
}: {
  type: "minimize" | "maximize" | "close";
  maximized?: boolean;
}) {
  if (type === "minimize") {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M3 7.5H11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === "maximize") {
    return maximized ? (
      <Square size={12} />
    ) : (
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path
          d="M3.75 3.75H10.25V10.25H3.75V3.75Z"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M4 4L10 10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M10 4L4 10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function TitleBar({
  theme,
  onToggleTheme,
  language,
  onChangeLanguage,
  backendStatus,
}: {
  theme: ThemeMode;
  onToggleTheme: () => void;
  language: Language;
  onChangeLanguage: (language: Language) => void;
  backendStatus: "checking" | "ready" | "degraded";
}) {
  const [isMaximized, setIsMaximized] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const bind = async () => {
      setIsMaximized(await appWindow.isMaximized());
      unlisten = await appWindow.onResized(async () => {
        setIsMaximized(await appWindow.isMaximized());
      });
    };

    void bind();
    return () => unlisten?.();
  }, []);

  return (
    <header
      data-tauri-drag-region
      className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--panel-border)] bg-[var(--titlebar-bg)] pl-4 pr-2"
    >
      <div className="flex items-center gap-3">
        <div className="grid h-8 w-8 place-items-center rounded-full bg-[linear-gradient(135deg,#7da2ff_0%,#98bbff_100%)] text-white shadow-[0_8px_20px_rgba(125,162,255,0.22)]">
          <Cloud size={17} fill="currentColor" strokeWidth={1.8} />
        </div>
        <div className="text-sm font-semibold tracking-[-0.03em] text-[var(--text-strong)]">
          Cotton
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div
          className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
            backendStatus === "ready"
              ? "bg-emerald-500/12 text-emerald-500"
              : backendStatus === "checking"
                ? "bg-[var(--surface-hover)] text-[var(--text-muted)]"
                : "bg-rose-500/12 text-rose-500"
          }`}
        >
          {backendStatus === "ready" ? "Online" : backendStatus === "checking" ? "Checking" : "Degraded"}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--window-control-hover)]"
            aria-label={t("titlebar.toggleTheme")}
            aria-pressed={theme === "dark"}
          >
            {theme === "light" ? <MoonStar size={14} /> : <SunMedium size={14} />}
          </button>
          <div className="mx-1 flex overflow-hidden rounded-md border border-[var(--panel-border)]">
            <button
              type="button"
              onClick={() => onChangeLanguage("en")}
              className={`px-2 py-1 text-[11px] font-semibold ${language === "en" ? "bg-[var(--surface-hover)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
              aria-label={t("titlebar.language")}
              aria-pressed={language === "en"}
            >
              {t("language.en")}
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage("ru")}
              className={`px-2 py-1 text-[11px] font-semibold ${language === "ru" ? "bg-[var(--surface-hover)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
              aria-label={t("titlebar.language")}
              aria-pressed={language === "ru"}
            >
              {t("language.ru")}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void appWindow.minimize()}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--window-control-hover)]"
            aria-label={t("titlebar.minimize")}
          >
            <ControlIcon type="minimize" />
          </button>
          <button
            type="button"
            onClick={async () => {
              await appWindow.toggleMaximize();
              setIsMaximized(await appWindow.isMaximized());
            }}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--window-control-hover)]"
            aria-label={isMaximized ? t("titlebar.restore") : t("titlebar.maximize")}
          >
            <ControlIcon type="maximize" maximized={isMaximized} />
          </button>
          <button
            type="button"
            onClick={() => void appWindow.close()}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-[#f15f5f] hover:text-white"
            aria-label={t("titlebar.close")}
          >
            <ControlIcon type="close" />
          </button>
        </div>
      </div>
    </header>
  );
}
