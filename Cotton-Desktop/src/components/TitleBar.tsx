import { getCurrentWindow } from "@tauri-apps/api/window";
import { MoonStar, SunMedium, Cloud, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/useI18n";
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
  connectionLabel,
}: {
  theme: ThemeMode;
  onToggleTheme: () => void;
  connectionLabel: string | null;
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
      className="relative flex h-12 shrink-0 items-center justify-between overflow-hidden border-b border-white/8 bg-[rgba(14,20,31,0.18)] pl-4 pr-2 backdrop-blur-[28px] backdrop-saturate-150"
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_34%)]" />
      <div className="flex items-center gap-3">
        <div className="relative z-[1] grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.18),rgba(255,255,255,0.04)),linear-gradient(135deg,#7da2ff_0%,#98bbff_100%)] text-white shadow-[0_6px_14px_rgba(125,162,255,0.14)]">
          <Cloud size={17} fill="currentColor" strokeWidth={1.8} />
        </div>
        <div className="relative z-[1] flex items-baseline gap-2">
          <div className="text-sm font-semibold tracking-[-0.03em] text-[var(--text-strong)]">
            Cotton
          </div>
          {connectionLabel ? (
            <div className="text-[11px] font-medium tracking-[-0.01em] text-[var(--text-muted)]">
              {connectionLabel}
            </div>
          ) : null}
        </div>
      </div>

      <div className="relative z-[1] flex items-center gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-white/8"
            aria-label={t("titlebar.toggleTheme")}
            aria-pressed={theme === "dark"}
          >
            {theme === "light" ? <MoonStar size={14} /> : <SunMedium size={14} />}
          </button>
          <button
            type="button"
            onClick={() => void appWindow.minimize()}
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-white/8"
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
            className="grid h-8 w-8 place-items-center rounded-md text-[var(--text-muted)] transition hover:bg-white/8"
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
