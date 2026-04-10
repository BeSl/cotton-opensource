import { Mic, MicOff, Paperclip, SendHorizontal, SmilePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import styles from "./MessageComposer.module.scss";

type AttachmentPreview = {
  key: string;
  name: string;
  isImage: boolean;
  previewUrl: string | null;
  progressKey: string;
};

export function MessageComposer({
  value,
  attachments,
  uploadProgress,
  replyToMessage,
  onChange,
  onAttachmentsChange,
  onClearReply,
  onSend,
  onTypingChange,
  isSending,
}: {
  value: string;
  attachments: File[];
  uploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  onChange: (value: string) => void;
  onAttachmentsChange: (files: File[]) => void;
  onClearReply: () => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  isSending: boolean;
}) {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [attachmentPreviews, setAttachmentPreviews] = useState<AttachmentPreview[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const nextPreviews = attachments.map((file, index) => ({
      key: `${file.name}-${index}-${file.lastModified}`,
      name: file.name,
      isImage: file.type.startsWith("image/"),
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      progressKey: `${file.name}:${file.size}:${file.lastModified}`,
    }));

    setAttachmentPreviews(nextPreviews);

    return () => {
      nextPreviews.forEach((entry) => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
    };
  }, [attachments]);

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
      onAttachmentsChange([...attachments.filter((entry) => !entry.name.startsWith("voice-note-")), file]);
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
    };
    recorder.start();
    setRecording(true);
  }

  return (
    <div className={styles.shell}>
      <input
        ref={inputRef}
        type="file"
        hidden
        multiple
        accept="image/*,video/*,audio/*,.pdf,.txt,.zip,.doc,.docx"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])].slice(0, 4);
          onAttachmentsChange(files);
          event.currentTarget.value = "";
        }}
      />
      {replyToMessage ? (
        <div className={styles.replyBar}>
          <div className={styles.replyContent}>
            <div className={styles.replyMeta}>Replying to {replyToMessage.senderName}</div>
            <div className={styles.replyText}>{replyToMessage.text || "Attachment"}</div>
          </div>
          <button type="button" className={styles.replyClose} onClick={onClearReply} aria-label="Cancel reply">
            <X size={14} />
          </button>
        </div>
      ) : null}
      {attachmentPreviews.length > 0 ? (
        <div className={styles.attachments}>
          {attachmentPreviews.map((file, index) => (
            <div key={file.key} className={file.isImage ? styles.attachmentThumb : styles.attachmentChip}>
              {file.isImage && file.previewUrl ? (
                <img src={file.previewUrl} alt={file.name} className={styles.attachmentImage} />
              ) : (
                <span className={styles.attachmentName}>{file.name}</span>
              )}
              <button
                type="button"
                className={styles.attachmentRemove}
                onClick={() => onAttachmentsChange(attachments.filter((_, currentIndex) => currentIndex !== index))}
              >
                ×
              </button>
              <div className={styles.attachmentProgress}>
                <div
                  className={styles.attachmentProgressBar}
                  style={{ width: `${uploadProgress[file.progressKey] ?? 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className={styles.row}>
        <div className={styles.field}>
          <button type="button" onClick={() => inputRef.current?.click()} className={styles.fieldAction} aria-label="Attach file">
            <Paperclip size={18} strokeWidth={2} />
          </button>
          <SmilePlus size={18} className={styles.smile} strokeWidth={2} />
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
            placeholder={attachmentPreviews.length ? "Add a caption or send as-is" : t("composer.placeholder")}
            className={styles.input}
            onBlur={() => onTypingChange?.(false)}
          />
        </div>

        <div className={styles.iconGroup}>
          <button type="button" onClick={() => void toggleRecording()} className={styles.iconButton} aria-label="Record voice message">
            {recording ? <MicOff size={18} strokeWidth={2} /> : <Mic size={18} strokeWidth={2} />}
          </button>
          <button
            type="button"
            onClick={onSend}
            disabled={isSending || (!value.trim() && attachments.length === 0)}
            className={styles.sendButton}
            aria-label="Send message"
          >
            <SendHorizontal size={17} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
