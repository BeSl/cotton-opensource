import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import styles from "./MessageComposer.module.scss";
import { AttachIcon, SendIcon } from "../../assets/icons";

interface MessageComposerProps {
  disabled?: boolean;
  loading?: boolean;
  replyLabel?: string | null;
  enterToSend?: boolean;
  onCancelReply?: () => void;
  onSend: (text: string) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
}

export function MessageComposer({
  disabled,
  loading,
  replyLabel,
  enterToSend = true,
  onCancelReply,
  onSend,
  onTypingChange,
}: MessageComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (isTypingRef.current) onTypingChange?.(false);
    };
  }, [onTypingChange]);

  async function submit() {
    const trimmed = value.trim();
    if (!trimmed || disabled || loading) return;
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
    await onSend(trimmed);
    setValue("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (enterToSend && event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  }

  function handleValueChange(nextValue: string) {
    setValue(nextValue);
    const hasContent = nextValue.trim().length > 0;

    if (hasContent && !isTypingRef.current) {
      isTypingRef.current = true;
      onTypingChange?.(true);
    }

    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    typingTimeoutRef.current = window.setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingChange?.(false);
      }
    }, 1400);

    if (!hasContent && isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
  }

  return (
    <div className={styles.composer}>
      <button type="button" className={styles.iconButton} aria-label="Attach" disabled={disabled}>
        <AttachIcon width={18} height={18} />
      </button>
      <div className={styles.inputWrap}>
        {replyLabel ? (
          <div className={styles.replyBar}>
            <div className={styles.replyMeta}>
              <span className={styles.replyLabel}>Replying to</span>
              <span className={styles.replyText}>{replyLabel}</span>
            </div>
            <button type="button" className={styles.replyClose} onClick={onCancelReply} aria-label="Cancel reply">
              Cancel
            </button>
          </div>
        ) : null}
        <textarea
          ref={textareaRef}
          className={styles.textarea}
          placeholder="Write a message"
          value={value}
          disabled={disabled}
          onChange={(event) => handleValueChange(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => {
            if (isTypingRef.current) {
              isTypingRef.current = false;
              onTypingChange?.(false);
            }
          }}
        />
        <div className={styles.footer}>
          <span className={styles.hint}>{loading ? "Sending..." : enterToSend ? "Enter to send • Shift+Enter for new line" : "Shift+Enter for new line"}</span>
          <span className={styles.counter}>{value.trim().length}/2000</span>
        </div>
      </div>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.send}`}
        aria-label="Send"
        disabled={disabled || loading || !value.trim()}
        onClick={() => void submit()}
      >
        <SendIcon width={18} height={18} />
      </button>
    </div>
  );
}
