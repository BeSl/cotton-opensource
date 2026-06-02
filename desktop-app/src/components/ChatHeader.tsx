import { Phone, PhoneOff, Pin, Search, ShieldCheck, Trash2 } from "lucide-react";
import type { ChatPreview } from "../types/chat";
import styles from "./ChatHeader.module.scss";

export function ChatHeader({
  chat,
  statusLabel,
  isOnline,
  isSearchOpen,
  isPinned,
  onStartCall,
  onLeaveCall,
  onOpenProfile,
  onOpenSearch,
  onPinRoom,
  onDeleteRoom,
  isInCall,
}: {
  chat: ChatPreview;
  statusLabel: string | null;
  isOnline: boolean;
  isSearchOpen?: boolean;
  isPinned?: boolean;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onOpenProfile: () => void;
  onOpenSearch: () => void;
  onPinRoom?: () => void;
  onDeleteRoom?: () => void;
  isInCall: boolean;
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
            <span className={styles.statusText}>{statusLabel ?? "Loading chat history"}</span>
          </div>
        </div>
      </button>

      <div className={`${styles.content} ${styles.actions}`}>
        <button
          type="button"
          onClick={onOpenSearch}
          className={`${styles.iconButton} ${isSearchOpen ? styles.iconButtonActive : ""}`}
        >
          <Search size={18} strokeWidth={2.05} />
        </button>
        <button
          onClick={isInCall ? onLeaveCall : onStartCall}
          className={styles.iconButton}
          aria-label={isInCall ? "Leave call" : "Start call"}
        >
          {isInCall ? <PhoneOff size={17} strokeWidth={2} /> : <Phone size={17} strokeWidth={2} />}
        </button>
        {onPinRoom ? (
          <button type="button" onClick={onPinRoom} className={styles.iconButton} aria-label={isPinned ? "Unpin chat" : "Pin chat"}>
            <Pin size={17} strokeWidth={2} className={isPinned ? "fill-current" : ""} />
          </button>
        ) : null}
        {onDeleteRoom ? (
          <button type="button" onClick={onDeleteRoom} className={`${styles.iconButton} ${styles.iconButtonDanger}`} aria-label="Delete chat">
            <Trash2 size={17} strokeWidth={2} />
          </button>
        ) : null}
      </div>
    </header>
  );
}
