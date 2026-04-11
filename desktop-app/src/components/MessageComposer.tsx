import { Paperclip, SendHorizontal, SmilePlus, X, Mic, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
  editingMessage,
  onChange,
  onAttachmentsChange,
  onClearReply,
  onClearEdit,
  onSend,
  onTypingChange,
  isSending,
}: {
  value: string;
  attachments: File[];
  uploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  editingMessage: { id: string; text: string } | null;
  onChange: (value: string) => void;
  onAttachmentsChange: (files: File[]) => void;
  onClearReply: () => void;
  onClearEdit: () => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean, activity?: "typing" | "recording_voice") => void;
  isSending: boolean;
}) {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [attachmentPreviews, setAttachmentPreviews] = useState<AttachmentPreview[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);
  const recordingStartTimeRef = useRef<number>(0);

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

  async function startRecording() {
    try {
      onTypingChange?.(true, "recording_voice");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      
      // Remove the onstop handler from here since we'll handle it in stopRecording
      
      recorder.start();
      setRecording(true);
      recordingStartTimeRef.current = Date.now();
      setRecordingTime(0);
      
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingTime(Math.floor((Date.now() - recordingStartTimeRef.current) / 1000));
      }, 100);
    } catch (error) {
      onTypingChange?.(false, "recording_voice");
      console.error("Failed to start recording:", error);
    }
  }

  function stopRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;
    
    mediaRecorderRef.current.addEventListener("stop", () => {
      const blob = new Blob(chunksRef.current, { type: mediaRecorderRef.current?.mimeType || "audio/webm" });
      const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
      
      // Immediately send the voice message instead of adding to attachments
      onAttachmentsChange([file]);
      setTimeout(() => {
        onSend();
      }, 100);
      
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      
      if (recordingIntervalRef.current) {
        window.clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
    }, { once: true });
    
    mediaRecorderRef.current.stop();
    setRecording(false);
    setRecordingTime(0);
    onTypingChange?.(false, "recording_voice");
  }

  function cancelRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    setRecordingTime(0);
    onTypingChange?.(false, "recording_voice");
    if (recordingIntervalRef.current) {
      window.clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  }

  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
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
      
      <AnimatePresence>
        {recording ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={styles.recordingOverlay}
          >
            <div className={styles.recordingContent}>
              <button
                type="button"
                onClick={cancelRecording}
                className={styles.cancelButton}
                aria-label="Cancel recording"
              >
                <Trash2 size={20} />
              </button>
              
              <div className={styles.recordingInfo}>
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className={styles.recordingDot}
                />
                <span className={styles.recordingTime}>{formatTime(recordingTime)}</span>
                <span className={styles.recordingHint}>Slide to cancel</span>
              </div>
              
              <button
                type="button"
                onClick={stopRecording}
                className={styles.sendVoiceButton}
                aria-label="Send voice message"
              >
                <SendHorizontal size={20} />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      
      {!recording ? (
        <>
          {editingMessage ? (
        <div className={styles.editBar}>
          <div className={styles.editContent}>
            <div className={styles.editMeta}>Edit message</div>
            <div className={styles.editText}>{editingMessage.text}</div>
          </div>
          <button type="button" className={styles.editClose} onClick={onClearEdit} aria-label="Cancel editing">
            <X size={14} />
          </button>
        </div>
      ) : replyToMessage ? (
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
              onTypingChange?.(event.target.value.trim().length > 0, "typing");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
            placeholder={editingMessage ? "Edit your message..." : attachmentPreviews.length ? "Add a caption or send as-is" : t("composer.placeholder")}
            className={styles.input}
            onBlur={() => onTypingChange?.(false, "typing")}
          />
        </div>

        <div className={styles.iconGroup}>
          <button
            type="button"
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onMouseLeave={(e) => {
              if (recording && e.buttons === 1) {
                cancelRecording();
              }
            }}
            onTouchStart={startRecording}
            onTouchEnd={stopRecording}
            className={styles.iconButton}
            aria-label="Record voice message"
          >
            <Mic size={18} strokeWidth={2} />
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
        </>
      ) : null}
    </div>
  );
}
