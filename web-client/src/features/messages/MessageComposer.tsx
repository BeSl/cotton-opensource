import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type DragEvent } from "react";
import styles from "./MessageComposer.module.scss";
import { AttachIcon, MicIcon, MicOffIcon, SendIcon, SmileIcon } from "../../assets/icons";

export interface ComposerAttachmentDraft {
  file: File;
  previewUrl?: string | null;
}

interface ComposerSubmitPayload {
  text: string;
  messageType: "text" | "image" | "video" | "audio" | "voice_note" | "file";
  attachments: File[];
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ACCEPT_TYPES = "image/*,video/*,audio/*,.pdf,.txt,.doc,.docx,.xls,.xlsx,.zip,.rar,.7z,.json,.csv,.xml,.md";

interface MessageComposerProps {
  disabled?: boolean;
  loading?: boolean;
  replyLabel?: string | null;
  enterToSend?: boolean;
  editValue?: string | null;
  onCancelReply?: () => void;
  onCancelEdit?: () => void;
  onSend: (payload: ComposerSubmitPayload) => Promise<void>;
  onTypingChange?: (isTyping: boolean) => void;
}

const QUICK_EMOJIS = ["😀", "😂", "❤️", "👍", "🎉", "🔥", "😢", "🙏", "💯", "✨", "🥰", "😎"];

function getMessageType(files: File[]): ComposerSubmitPayload["messageType"] {
  if (files.length === 0) return "text";
  if (files[0].type.startsWith("image/")) return "image";
  if (files[0].type.startsWith("video/")) return "video";
  if (files[0].type.startsWith("audio/")) return "audio";
  return "file";
}

export function MessageComposer({ disabled, loading, replyLabel, enterToSend = true, editValue, onCancelReply, onCancelEdit, onSend, onTypingChange }: MessageComposerProps) {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState<ComposerAttachmentDraft[]>([]);
  const [recording, setRecording] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingRef = useRef(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (editValue !== undefined && editValue !== null) setValue(editValue);
  }, [editValue]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [value]);

  const files = useMemo(() => attachments.map((a) => a.file), [attachments]);
  const canSend = value.trim().length > 0 || files.length > 0;

  async function submit() {
    if (!canSend || disabled || loading) return;
    if (typingRef.current) { typingRef.current = false; onTypingChange?.(false); }
    await onSend({ text: value.trim(), messageType: files.length === 1 && files[0].name.startsWith("voice-note-") ? "voice_note" : getMessageType(files), attachments: files });
    attachments.forEach((a) => { if (a.previewUrl) URL.revokeObjectURL(a.previewUrl); });
    setAttachments([]); setValue("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (enterToSend && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  }

  function onChange(v: string) {
    setValue(v);
    if (v.trim() && !typingRef.current) { typingRef.current = true; onTypingChange?.(true); }
    if (!v.trim() && typingRef.current) { typingRef.current = false; onTypingChange?.(false); }
  }

  function insertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = value.slice(0, start) + emoji + value.slice(end);
    setValue(next);
    setShowEmoji(false);
    textarea.focus();
    const cursor = start + emoji.length;
    requestAnimationFrame(() => { textarea.selectionStart = cursor; textarea.selectionEnd = cursor; });
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const maxFiles = 10;
    const next = [...list].slice(0, maxFiles).map((f) => ({ file: f, previewUrl: f.type.startsWith("image/") || f.type.startsWith("video/") ? URL.createObjectURL(f) : null }));
    setAttachments((c) => [...c, ...next].slice(0, maxFiles));
  }

  function handleDragOver(e: DragEvent) { e.preventDefault(); setDragOver(true); }
  function handleDragLeave(e: DragEvent) { e.preventDefault(); setDragOver(false); }
  function handleDrop(e: DragEvent) { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }

  async function toggleRecord() {
    if (recording) { mediaRef.current?.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const file = new File([blob], `voice-${Date.now()}.webm`);
        setAttachments((c) => [...c.filter((a) => !a.file.name.startsWith("voice-")), { file, previewUrl: URL.createObjectURL(blob) }]);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRef.current = rec; streamRef.current = stream;
      rec.start(); setRecording(true);
    } catch {
      console.warn("Microphone access denied");
    }
  }

  return (
    <div
      className={`${styles.composer} ${dragOver ? styles.dragOver : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {dragOver && <div className={styles.dropOverlay}><div className={styles.dropText}>Drop files here</div></div>}
      <input ref={inputRef} type="file" multiple accept={ACCEPT_TYPES} hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <button type="button" className={styles.iconButton} disabled={disabled} onClick={() => inputRef.current?.click()}><AttachIcon width={16} height={16} /></button>
      <div className={styles.inputWrap}>
        {replyLabel && <div className={styles.replyBar}><span className={styles.replyLabel}>Reply</span><button type="button" className={styles.replyClose} onClick={onCancelReply}>×</button></div>}
        {editValue !== null && editValue !== undefined && <div className={styles.replyBar}><span className={styles.replyLabel}>Editing</span><button type="button" className={styles.replyClose} onClick={onCancelEdit}>×</button></div>}
        {attachments.length > 0 && (
          <div className={styles.previewGrid}>
            {attachments.map((a) => (
              <div key={a.file.name + a.file.size} className={styles.previewCard}>
                {a.previewUrl && (a.file.type.startsWith("image/") ? <img src={a.previewUrl} alt="" className={styles.previewImage} /> : <video src={a.previewUrl} className={styles.previewMedia} />)}
                {!a.previewUrl && (
                  <div className={styles.previewFileIcon}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  </div>
                )}
                <div className={styles.previewInfo}>
                  <span className={styles.previewName}>{a.file.name}</span>
                  <span className={styles.previewSize}>{formatFileSize(a.file.size)}</span>
                </div>
                <button type="button" className={styles.previewRemove} onClick={() => setAttachments((c) => c.filter((f) => f.file.name !== a.file.name || f.file.size !== a.file.size))}>×</button>
              </div>
            ))}
          </div>
        )}
        <textarea ref={textareaRef} className={styles.textarea} placeholder="Write message..." value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
        <div className={styles.footer}>
          <span className={styles.hint}>
            {loading ? "Sending..." : attachments.length > 0 ? `${attachments.length} file${attachments.length > 1 ? "s" : ""} selected` : editValue !== null && editValue !== undefined ? "Editing message" : enterToSend ? "Enter to send" : "Shift+Enter"}
          </span>
          {showEmoji && (
            <div className={styles.emojiPicker}>
              {QUICK_EMOJIS.map((emoji) => (
                <button key={emoji} type="button" className={styles.emojiOption} onClick={() => insertEmoji(emoji)}>{emoji}</button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={styles.sideActions}>
        <button type="button" className={`${styles.iconButton} ${showEmoji ? styles.active : ""}`} disabled={disabled} onClick={() => setShowEmoji((c) => !c)}><SmileIcon width={16} height={16} /></button>
        <button type="button" className={`${styles.iconButton} ${recording ? styles.recording : ""}`} disabled={disabled} onClick={() => toggleRecord()}>{recording ? <MicOffIcon width={16} height={16} /> : <MicIcon width={16} height={16} />}</button>
        <button type="button" className={`${styles.iconButton} ${styles.send}`} disabled={disabled || loading || !canSend} onClick={() => submit()}><SendIcon width={16} height={16} /></button>
      </div>
    </div>
  );
}
