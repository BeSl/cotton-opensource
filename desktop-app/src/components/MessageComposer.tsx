import { Paperclip, SendHorizontal, SmilePlus, X, Mic, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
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
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);
  const recordingStartTimeRef = useRef<number>(0);
  const recordingStartPendingRef = useRef(false);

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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false);
      }
    }

    if (showEmojiPicker) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [showEmojiPicker]);

  function handleEmojiClick(emoji: { native: string }) {
    onChange(value + emoji.native);
    inputRef.current?.focus();
  }

  async function startRecording() {
    if (recording || mediaRecorderRef.current || recordingStartPendingRef.current) {
      return;
    }

    recordingStartPendingRef.current = true;
    try {
      onTypingChange?.(true, "recording_voice");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          console.log("Recording chunk received:", event.data.size, "bytes");
          chunksRef.current.push(event.data);
        }
      };
      
      recorder.start(100); // Collect data every 100ms
      setRecording(true);
      recordingStartTimeRef.current = Date.now();
      setRecordingTime(0);
      
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingTime(Math.floor((Date.now() - recordingStartTimeRef.current) / 1000));
      }, 100);
      recordingStartPendingRef.current = false;
    } catch (error) {
      onTypingChange?.(false, "recording_voice");
      recordingStartPendingRef.current = false;
      console.error("Failed to start recording:", error);
      alert("Failed to access microphone. Please check permissions.");
    }
  }

  function stopRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;
    
    const recordingDuration = Date.now() - recordingStartTimeRef.current;
    
    // Check minimum duration (at least 500ms)
    if (recordingDuration < 500) {
      console.warn("Recording too short, canceling");
      cancelRecording();
      return;
    }
    
    mediaRecorderRef.current.addEventListener("stop", () => {
      console.log("Recording stopped, chunks:", chunksRef.current.length);
      const blob = new Blob(chunksRef.current, { type: mediaRecorderRef.current?.mimeType || "audio/webm" });
      
      // Check if recording has data
      if (blob.size === 0 || blob.size < 100) {
        console.warn("Voice recording is too small or empty:", blob.size, "bytes");
        alert("Recording failed. Please try again.");
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        chunksRef.current = [];
        if (recordingIntervalRef.current) {
          window.clearInterval(recordingIntervalRef.current);
          recordingIntervalRef.current = null;
        }
        return;
      }
      
      console.log("Voice recording blob size:", blob.size, "type:", blob.type);
      const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
      
      // Immediately send the voice message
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
    recordingStartPendingRef.current = false;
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
      
      <div className={styles.row} style={{ minHeight: recording ? 88 : undefined }}>
        {!recording ? (
          <>
            <div className={styles.field}>
              <div className={styles.fieldShine} />
              <button type="button" onClick={() => inputRef.current?.click()} className={styles.fieldAction} aria-label="Attach file">
                <Paperclip size={18} strokeWidth={2} />
              </button>
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className={styles.fieldAction}
                  aria-label="Add emoji"
                >
                  <SmilePlus size={18} strokeWidth={2} />
                </button>
              </div>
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
                onTouchStart={startRecording}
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
          </>
        ) : (
          <div className={styles.recordingBar}>
            <button
              type="button"
              onClick={cancelRecording}
              className={styles.recordingCancel}
              aria-label="Cancel recording"
            >
              <Trash2 size={18} />
            </button>
            
            <div className={styles.recordingIndicator}>
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className={styles.recordingDot}
              />
              <span className={styles.recordingTime}>{formatTime(recordingTime)}</span>
            </div>
            
            <button
              type="button"
              onMouseUp={stopRecording}
              onTouchEnd={stopRecording}
              className={styles.recordingSend}
              aria-label="Send voice message"
            >
              <SendHorizontal size={18} />
            </button>
          </div>
        )}
      </div>
      {!recording ? (
        <div className={styles.footerHint}>
          {isSending ? "Sending message..." : "Enter sends, Shift+Enter adds a new line"}
        </div>
      ) : null}

      <AnimatePresence>
        {showEmojiPicker && !recording && (
          <motion.div
            ref={emojiPickerRef}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={styles.emojiPicker}
          >
            <Picker
              data={data}
              onEmojiSelect={handleEmojiClick}
              theme="auto"
              previewPosition="none"
              skinTonePosition="none"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
