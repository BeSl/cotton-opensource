import { CheckCheck, Image as ImageIcon, Mic, MicOff, Paperclip, SendHorizontal, SmilePlus } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "../i18n/useI18n";

export function MessageComposer({
  value,
  attachments,
  onChange,
  onAttachmentsChange,
  onSend,
  onTypingChange,
  isSending,
}: {
  value: string;
  attachments: File[];
  onChange: (value: string) => void;
  onAttachmentsChange: (files: File[]) => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  isSending: boolean;
}) {
  const { t } = useI18n();
  const [recording, setRecording] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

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
    <div className="mt-auto border-t border-[var(--panel-border)] bg-[var(--composer-bg)] px-7 py-4">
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
      {attachments.length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {attachments.map((file, index) => (
            <div key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-full border border-[var(--panel-border)] bg-[var(--window-bg)] px-3 py-1 text-xs text-[var(--text-strong)]">
              <span className="max-w-[180px] truncate">{file.name}</span>
              <button type="button" onClick={() => onAttachmentsChange(attachments.filter((_, currentIndex) => currentIndex !== index))}>
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-[var(--text-muted)]">
          <button type="button" onClick={() => inputRef.current?.click()} className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <ImageIcon size={18} strokeWidth={2} />
          </button>
          <button type="button" onClick={() => inputRef.current?.click()} className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <Paperclip size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="flex h-12 flex-1 items-center gap-3 rounded-full border border-[var(--panel-border)] bg-[var(--search-bg)] px-4">
          <SmilePlus size={18} className="text-[var(--text-muted)]" strokeWidth={2} />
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
            placeholder={attachments.length ? "Add a caption or send as-is" : t("composer.placeholder")}
            className="w-full bg-transparent text-sm text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
            onBlur={() => onTypingChange?.(false)}
          />
        </div>

        <div className="flex items-center gap-3 text-[var(--text-muted)]">
          <button type="button" onClick={() => void toggleRecording()} className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            {recording ? <MicOff size={18} strokeWidth={2} /> : <Mic size={18} strokeWidth={2} />}
          </button>
          <button type="button" className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <CheckCheck size={18} strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={onSend}
            disabled={isSending || (!value.trim() && attachments.length === 0)}
            className="grid h-10 w-10 place-items-center rounded-full bg-[#8fb0ff] text-white transition hover:bg-[#7ea2f8] disabled:cursor-not-allowed disabled:opacity-65"
          >
            <SendHorizontal size={17} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
