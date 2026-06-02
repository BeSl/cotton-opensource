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

function getMessageType(files: File[]): ComposerSubmitPayload["messageType"] {
  if (files.length === 0) return "text";
  if (files[0].type.startsWith("image/")) return "image";
  if (files[0].type.startsWith("video/")) return "video";
  if (files[0].type.startsWith("audio/")) return "audio";
  return "file";
}

export function MessageComposer({ disabled, loading, replyLabel, enterToSend = true, onCancelReply, onSend, onTypingChange }: MessageComposerProps) {
  const [value, setValue] = useState("");
  const [attachments, setAttachments] = useState<ComposerAttachmentDraft[]>([]);
  const [recording, setRecording] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingRef = useRef(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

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

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const next = [...list].slice(0, 4).map((f) => ({ file: f, previewUrl: f.type.startsWith("image/") || f.type.startsWith("video/") ? URL.createObjectURL(f) : null }));
    setAttachments((c) => [...c, ...next].slice(0, 4));
  }

  async function toggleRecord() {
    if (recording) { mediaRef.current?.stop(); setRecording(false); return; }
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
  }

  return (
    <div className={styles.composer}>
      <input ref={inputRef} type="file" multiple accept="image/*,video/*,audio/*,.pdf,.txt" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <button type="button" className={styles.iconButton} disabled={disabled} onClick={() => inputRef.current?.click()}><AttachIcon width={16} height={16} /></button>
      <div className={styles.inputWrap}>
        {replyLabel && <div className={styles.replyBar}><span className={styles.replyLabel}>Reply</span><button type="button" className={styles.replyClose} onClick={onCancelReply}>×</button></div>}
        {attachments.length > 0 && <div className={styles.previewGrid}>{attachments.map((a, i) => <div key={i} className={styles.previewCard}>{a.previewUrl && <img src={a.previewUrl} alt="" className={styles.previewImage} />}<button type="button" className={styles.previewRemove} onClick={() => setAttachments((c) => c.filter((_, j) => j !== i))}>×</button></div>)}</div>}
        <textarea ref={textareaRef} className={styles.textarea} placeholder="Write message..." value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
        <div className={styles.footer}><span className={styles.hint}>{loading ? "Sending..." : enterToSend ? "Enter to send" : "Shift+Enter"}</span></div>
      </div>
      <div className={styles.sideActions}>
        <button type="button" className={`${styles.iconButton} ${recording ? styles.recording : ""}`} disabled={disabled} onClick={() => toggleRecord()}>{recording ? <MicOffIcon width={16} height={16} /> : <MicIcon width={16} height={16} />}</button>
        <button type="button" className={`${styles.iconButton} ${styles.send}`} disabled={disabled || loading || !canSend} onClick={() => submit()}><SendIcon width={16} height={16} /></button>
      </div>
    </div>
  );
}