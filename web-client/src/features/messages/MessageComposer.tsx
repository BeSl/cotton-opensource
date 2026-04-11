import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import styles from "./MessageComposer.module.scss";
import { AttachIcon, MicIcon, MicOffIcon, SendIcon } from "../../assets/icons";

export interface ComposerAttachmentDraft {
  file: File;
  previewUrl?: string | null;
}

interface ComposerSubmitPayload {
  text: string;
  messageType: "text" | "image" | "video" | "audio" | "voice_note" | "file";
  attachments: File[];
}

interface MessageComposerProps {
  disabled?: boolean;
  loading?: boolean;
  replyLabel?: string | null;
  enterToSend?: boolean;
  onCancelReply?: () => void;
  onSend: (payload: ComposerSubmitPayload) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
}

function getMessageTypeForFiles(files: File[]): ComposerSubmitPayload["messageType"] {
  if (files.length === 0) return "text";
  const [first] = files;
  if (first.type.startsWith("image/")) return "image";
  if (first.type.startsWith("video/")) return "video";
  if (first.type.startsWith("audio/")) return "audio";
  return "file";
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
  const [attachments, setAttachments] = useState<ComposerAttachmentDraft[]>([]);
  const [recording, setRecording] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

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
      attachments.forEach((entry) => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
      mediaRecorderRef.current?.stop();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [attachments, onTypingChange]);

  const attachmentFiles = useMemo(() => attachments.map((entry) => entry.file), [attachments]);
  const canSend = value.trim().length > 0 || attachmentFiles.length > 0;

  async function submit() {
    if (!canSend || disabled || loading) return;
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingChange?.(false);
    }
    const files = attachmentFiles;
    await onSend({
      text: value.trim(),
      messageType: files.length === 1 && files[0].name.startsWith("voice-note-") ? "voice_note" : getMessageTypeForFiles(files),
      attachments: files,
    });
    attachments.forEach((entry) => {
      if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
    });
    setAttachments([]);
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

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const nextEntries = [...files].slice(0, 4).map((file) => ({
      file,
      previewUrl: file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/")
        ? URL.createObjectURL(file)
        : null,
    }));
    setAttachments((current) => [...current, ...nextEntries].slice(0, 4));
  }

  async function toggleRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
    const recorder = new MediaRecorder(stream, { mimeType });
    chunksRef.current = [];
    mediaStreamRef.current = stream;
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
      setAttachments((current) => [
        ...current.filter((entry) => !entry.file.name.startsWith("voice-note-")),
        { file, previewUrl: URL.createObjectURL(blob) },
      ]);
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
    };

    recorder.start();
    setRecording(true);
  }

  return (
    <div className={styles.composer}>
      <input
        ref={inputRef}
        hidden
        type="file"
        multiple
        accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.doc,.docx"
        onChange={(event) => {
          addFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
      <button type="button" className={styles.iconButton} aria-label="Attach" disabled={disabled} onClick={() => inputRef.current?.click()}>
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
        {attachments.length > 0 ? (
          <div className={styles.previewGrid}>
            {attachments.map((entry, index) => (
              <div key={`${entry.file.name}-${index}`} className={styles.previewCard}>
                {entry.file.type.startsWith("image/") && entry.previewUrl ? <img className={styles.previewImage} src={entry.previewUrl} alt={entry.file.name} /> : null}
                {entry.file.type.startsWith("video/") && entry.previewUrl ? <video className={styles.previewMedia} src={entry.previewUrl} muted /> : null}
                {entry.file.type.startsWith("audio/") && entry.previewUrl ? <audio className={styles.previewAudio} src={entry.previewUrl} controls /> : null}
                {!entry.file.type.startsWith("image/") && !entry.file.type.startsWith("video/") && !entry.file.type.startsWith("audio/") ? (
                  <div className={styles.fileCard}>{entry.file.name}</div>
                ) : null}
                <button
                  type="button"
                  className={styles.previewRemove}
                  onClick={() =>
                    setAttachments((current) => {
                      const target = current[index];
                      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
                      return current.filter((_, currentIndex) => currentIndex !== index);
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : null}
        <textarea
          ref={textareaRef}
          className={styles.textarea}
          placeholder={attachments.length > 0 ? "Add a caption or send as-is" : "Write a message"}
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
          <span className={styles.hint}>
            {loading ? "Sending..." : recording ? "Recording voice note..." : enterToSend ? "Enter to send • Shift+Enter for new line" : "Shift+Enter for new line"}
          </span>
          <span className={styles.counter}>{value.trim().length}/2000</span>
        </div>
      </div>
      <div className={styles.sideActions}>
        <button
          type="button"
          className={`${styles.iconButton} ${recording ? styles.recording : ""}`}
          aria-label={recording ? "Stop recording" : "Record voice note"}
          disabled={disabled || loading}
          onClick={() => void toggleRecording()}
        >
          {recording ? <MicOffIcon width={18} height={18} /> : <MicIcon width={18} height={18} />}
        </button>
        <button
          type="button"
          className={`${styles.iconButton} ${styles.send}`}
          aria-label="Send"
          disabled={disabled || loading || !canSend}
          onClick={() => void submit()}
        >
          <SendIcon width={18} height={18} />
        </button>
      </div>
    </div>
  );
}
