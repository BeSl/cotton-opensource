import { Ellipsis, Mic, MicOff, Phone, PhoneOff, Search, ShieldCheck } from "lucide-react";
import type { ChatPreview } from "../types/chat";
import styles from "./ChatHeader.module.scss";

export function ChatHeader({
  chat,
  statusLabel,
  isOnline,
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
  statusLabel: string | null;
  isOnline: boolean;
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
    <header className={styles.header}>
      <button type="button" onClick={onOpenProfile} className={`${styles.content} ${styles.titleButton}`}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <span>{chat.title}</span>
            {chat.contact.verified ? <ShieldCheck size={11} className="text-[var(--text-muted)]" /> : null}
          </div>
          <div className={styles.statusRow}>
            <span className={`${styles.statusDot} ${isOnline ? styles.statusOnline : styles.statusOffline}`} />
            <span className={styles.statusText}>{statusLabel}</span>
          </div>
        </div>
      </button>

      <div className={`${styles.content} ${styles.actions}`}>
        <button type="button" onClick={onOpenSearch} className={styles.iconButton}>
          <Search size={18} strokeWidth={2.05} />
        </button>
        <button
          onClick={isInCall ? onLeaveCall : onStartCall}
          className={styles.iconButton}
          aria-label={isInCall ? "Leave call" : "Start call"}
        >
          {isInCall ? <PhoneOff size={17} strokeWidth={2} /> : <Phone size={17} strokeWidth={2} />}
        </button>
        <button
          onClick={onToggleMute}
          className={styles.iconButton}
          aria-label={isMuted ? "Unmute" : "Mute"}
          disabled={!isInCall}
        >
          {isMuted ? <MicOff size={17} strokeWidth={2} /> : <Mic size={17} strokeWidth={2} />}
        </button>
        <div className={styles.divider} />
        <button type="button" onClick={onOpenActions} className={styles.iconButton}>
          <Ellipsis size={18} strokeWidth={2.2} />
        </button>
      </div>
    </header>
  );
}
