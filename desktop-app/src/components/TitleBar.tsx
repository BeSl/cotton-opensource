import { getCurrentWindow } from "@tauri-apps/api/window";
import { Bell, MoonStar, SunMedium, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { Logo } from "./Logo";
import type { ThemeMode } from "../types/chat";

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
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2 6H10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (type === "maximize") {
    return maximized ? (
      <Square size={10} />
    ) : (
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path
          d="M2.5 2.5H9.5V9.5H2.5V2.5Z"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 3L9 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M9 3L3 9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function TitleBar({
  theme,
  onToggleTheme,
  connectionLabel,
  onNotificationsOpen,
  notificationCount = 0,
}: {
  theme: ThemeMode;
  onToggleTheme: () => void;
  connectionLabel: string | null;
  onNotificationsOpen?: () => void;
  notificationCount?: number;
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
      className="relative flex h-9 shrink-0 items-center justify-between overflow-hidden border-b border-white/6 bg-[rgba(14,20,31,0.12)] pl-3 pr-1.5 backdrop-blur-[20px]"
      style={{ backdropFilter: "url(#liquidGlass) blur(20px) saturate(1.3)", WebkitBackdropFilter: "url(#liquidGlass) blur(20px) saturate(1.3)" }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),transparent_50%)]" />
      <div className="relative z-[1]">
        <Logo size={24} />
      </div>

      <div className="absolute left-1/2 top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2">
        <div className="flex min-w-[180px] items-center justify-center gap-1.5">
          <span className="bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] bg-clip-text text-sm font-bold tracking-tight text-transparent">Cotton</span>
          <span className="min-w-[96px] text-[9px] font-medium text-[var(--text-muted)]">
            {connectionLabel ? `· ${connectionLabel}` : "\u00A0"}
          </span>
        </div>
      </div>

      <div className="relative z-[1] flex items-center gap-0.5">
        <button
          type="button"
          onClick={onToggleTheme}
          className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] transition hover:bg-white/6"
          aria-label={t("titlebar.toggleTheme")}
          aria-pressed={theme === "dark"}
        >
          {theme === "light" ? <MoonStar size={12} /> : <SunMedium size={12} />}
        </button>
        {onNotificationsOpen ? (
          <button
            type="button"
            onClick={onNotificationsOpen}
            className="relative grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] transition hover:bg-white/6"
            aria-label="Open notifications"
          >
            <Bell size={12} />
            {notificationCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#8fb0ff] px-1 text-[10px] font-semibold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            ) : null}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void appWindow.minimize()}
          className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] transition hover:bg-white/6"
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
          className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] transition hover:bg-white/6"
          aria-label={isMaximized ? t("titlebar.restore") : t("titlebar.maximize")}
        >
          <ControlIcon type="maximize" maximized={isMaximized} />
        </button>
        <button
          type="button"
          onClick={() => void appWindow.close()}
          className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] transition hover:bg-[#f15f5f] hover:text-white"
          aria-label={t("titlebar.close")}
        >
          <ControlIcon type="close" />
        </button>
      </div>
    </header>
  );
}
