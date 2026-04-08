import { CheckCheck, Image as ImageIcon, Paperclip, SendHorizontal, SmilePlus } from "lucide-react";
import { useI18n } from "../i18n/useI18n";

export function MessageComposer({
  value,
  onChange,
  onSend,
  onTypingChange,
  isSending,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  isSending: boolean;
}) {
  const { t } = useI18n();

  return (
    <div className="mt-auto border-t border-[var(--panel-border)] bg-[var(--composer-bg)] px-7 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-[var(--text-muted)]">
          <button className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <ImageIcon size={18} strokeWidth={2} />
          </button>
          <button className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <Paperclip size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="flex h-12 flex-1 items-center gap-3 rounded-full border border-[var(--panel-border)] bg-[var(--search-bg)] px-4">
          <SmilePlus size={18} className="text-[var(--text-muted)]" strokeWidth={2} />
          <input
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              onTypingChange?.(event.target.value.trim().length > 0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
            placeholder={t("composer.placeholder")}
            className="w-full bg-transparent text-sm text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
            onBlur={() => onTypingChange?.(false)}
          />
        </div>

        <div className="flex items-center gap-3 text-[var(--text-muted)]">
          <button className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <CheckCheck size={18} strokeWidth={2} />
          </button>
          <button
            onClick={onSend}
            disabled={isSending}
            className="grid h-10 w-10 place-items-center rounded-full bg-[#8fb0ff] text-white transition hover:bg-[#7ea2f8] disabled:cursor-not-allowed disabled:opacity-65"
          >
            <SendHorizontal size={17} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
