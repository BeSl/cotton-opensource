import { Ellipsis, Mic, MicOff, Phone, PhoneOff, Search, ShieldCheck } from "lucide-react";
import type { ChatPreview } from "../types/chat";

export function ChatHeader({
  chat,
  onStartCall,
  onLeaveCall,
  onToggleMute,
  onOpenProfile,
  onOpenSearch,
  onOpenActions,
  isInCall,
  isMuted,
}: {
  chat: ChatPreview;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  onOpenActions: () => void;
  isInCall: boolean;
  isMuted: boolean;
}) {
  return (
    <header className="flex h-[68px] items-center justify-between border-b border-[var(--panel-border)] px-7">
      <button type="button" onClick={onOpenProfile} className="flex items-center gap-2 text-[18px] font-semibold tracking-[-0.04em] text-[var(--text-strong)]">
        <span>{chat.title}</span>
        {chat.contact.verified ? <ShieldCheck size={11} className="text-[var(--text-muted)]" /> : null}
      </button>

      <div className="flex items-center gap-3 text-[var(--text-muted)]">
        <button type="button" onClick={onOpenSearch} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
          <Search size={18} strokeWidth={2.05} />
        </button>
        <button
          onClick={isInCall ? onLeaveCall : onStartCall}
          className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]"
          aria-label={isInCall ? "Leave call" : "Start call"}
        >
          {isInCall ? <PhoneOff size={17} strokeWidth={2} /> : <Phone size={17} strokeWidth={2} />}
        </button>
        <button
          onClick={onToggleMute}
          className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]"
          aria-label={isMuted ? "Unmute" : "Mute"}
          disabled={!isInCall}
        >
          {isMuted ? <MicOff size={17} strokeWidth={2} /> : <Mic size={17} strokeWidth={2} />}
        </button>
        <div className="h-6 w-px bg-[var(--panel-border)]" />
        <button type="button" onClick={onOpenActions} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
          <Ellipsis size={18} strokeWidth={2.2} />
        </button>
      </div>
    </header>
  );
}
