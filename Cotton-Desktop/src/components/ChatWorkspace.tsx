import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import type { ChatPreview, Message } from "../types/chat";
import { useMemo, useState, type RefObject } from "react";

export function ChatWorkspace({
  chat,
  messages,
  composerValue,
  composerAttachments,
  onComposerChange,
  onComposerAttachmentsChange,
  onSend,
  onTypingChange,
  onStartCall,
  onLeaveCall,
  onToggleMute,
  onToggleDeafen,
  onOpenProfile,
  isSending,
  chatError,
  voiceError,
  voiceConnectionState,
  voiceDeviceLabel,
  inputDevices,
  outputDevices,
  selectedInputDeviceId,
  selectedOutputDeviceId,
  onSelectInputDevice,
  onSelectOutputDevice,
  isInCall,
  isMuted,
  isDeafened,
  networkStatus,
  participantCount,
  voiceMode,
  isVoiceConnected,
  voiceAudioHostRef,
  typingLabel,
}: {
  chat: ChatPreview;
  messages: Message[];
  composerValue: string;
  composerAttachments: File[];
  onComposerChange: (value: string) => void;
  onComposerAttachmentsChange: (files: File[]) => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenProfile: () => void;
  isSending: boolean;
  chatError: string | null;
  voiceError: string | null;
  voiceConnectionState: "idle" | "connecting" | "connected" | "reconnecting" | "disconnected";
  voiceDeviceLabel: string | null;
  inputDevices: MediaDeviceInfo[];
  outputDevices: MediaDeviceInfo[];
  selectedInputDeviceId: string | null;
  selectedOutputDeviceId: string | null;
  onSelectInputDevice: (deviceId: string) => void;
  onSelectOutputDevice: (deviceId: string) => void;
  isInCall: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  networkStatus: "offline" | "connecting" | "connected" | "reconnecting" | "degraded";
  participantCount: number;
  voiceMode: "idle" | "livekit" | "fallback";
  isVoiceConnected: boolean;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
  typingLabel: string | null;
}) {
  const [showQuickActions, setShowQuickActions] = useState(false);
  const networkTone = useMemo(() => {
    if (networkStatus === "degraded") return "Connection is unstable";
    if (networkStatus === "reconnecting") return "Reconnecting chat session";
    if (networkStatus === "offline") return "Offline mode";
    if (networkStatus === "connecting") return "Connecting chat session";
    return null;
  }, [networkStatus]);

  return (
    <section className="flex min-w-0 flex-col bg-[var(--chat-panel-bg)]">
      <ChatHeader
        chat={chat}
        onStartCall={onStartCall}
        onLeaveCall={onLeaveCall}
        onToggleMute={onToggleMute}
        onOpenProfile={onOpenProfile}
        onOpenSearch={() => {
          window.dispatchEvent(new CustomEvent("cotton:focus-search"));
        }}
        onOpenActions={() => setShowQuickActions((current) => !current)}
        isInCall={isInCall}
        isMuted={isMuted}
      />
      <div className="flex min-h-0 flex-1 flex-col justify-between bg-[var(--chat-surface-bg)]">
        {networkTone ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {networkTone}
          </div>
        ) : null}
        {showQuickActions ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenProfile} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                Open profile
              </button>
              <button type="button" onClick={isInCall ? onLeaveCall : onStartCall} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                {isInCall ? "Leave call" : "Start call"}
              </button>
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("cotton:focus-search"))} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                Find chat
              </button>
            </div>
          </div>
        ) : null}
        {isInCall ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-4">
            <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--window-bg)] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold text-[var(--text-strong)]">Voice call</div>
                  <div className="pt-1 text-sm text-[var(--text-muted)]">
                    {participantCount} participant{participantCount === 1 ? "" : "s"} · {voiceMode === "livekit" ? "LiveKit" : "fallback"} · {voiceConnectionState}
                  </div>
                  {voiceDeviceLabel ? <div className="pt-1 text-xs text-[var(--text-soft)]">Input: {voiceDeviceLabel}</div> : null}
                </div>
                <div className="rounded-full bg-[var(--surface-hover)] px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  {isMuted ? "muted" : "mic live"} / {isDeafened ? "deafened" : "speaker live"}
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={onToggleMute}
                  className="rounded-2xl border border-[var(--panel-border)] px-4 py-2 text-sm text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
                >
                  {isMuted ? "Unmute" : "Mute"}
                </button>
                <button
                  onClick={onToggleDeafen}
                  className="rounded-2xl border border-[var(--panel-border)] px-4 py-2 text-sm text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
                >
                  {isDeafened ? "Undeafen" : "Deafen"}
                </button>
                <button
                  onClick={onLeaveCall}
                  className="rounded-2xl bg-[#e86a76] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#de5966]"
                >
                  Leave call
                </button>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <label className="rounded-2xl border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] px-4 py-3 text-sm text-[var(--text-strong)]">
                  <div className="pb-2 text-xs uppercase tracking-[0.14em] text-[var(--text-soft)]">Microphone</div>
                  <select
                    value={selectedInputDeviceId ?? ""}
                    onChange={(event) => onSelectInputDevice(event.target.value)}
                    className="w-full bg-transparent outline-none"
                  >
                    {inputDevices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || "Audio input"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="rounded-2xl border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] px-4 py-3 text-sm text-[var(--text-strong)]">
                  <div className="pb-2 text-xs uppercase tracking-[0.14em] text-[var(--text-soft)]">Speaker</div>
                  <select
                    value={selectedOutputDeviceId ?? ""}
                    onChange={(event) => onSelectOutputDevice(event.target.value)}
                    className="w-full bg-transparent outline-none"
                  >
                    {outputDevices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label || "Audio output"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>
        ) : null}
        {typingLabel ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-2 text-xs text-[var(--text-muted)]">
            {typingLabel}
          </div>
        ) : null}
        <MessageList messages={messages} />
        {chatError ? (
          <div className="px-7 pb-3 text-sm text-[#e86a76]">{chatError}</div>
        ) : null}
        {voiceError ? (
          <div className="px-7 pb-3 text-sm text-[#e86a76]">{voiceError}</div>
        ) : null}
        {isInCall && !voiceError && !isVoiceConnected ? (
          <div className="px-7 pb-3 text-sm text-[var(--text-muted)]">
            {voiceConnectionState === "reconnecting" ? "Reconnecting to the room..." : "Connecting voice session..."}
          </div>
        ) : null}
        <div ref={voiceAudioHostRef} className="sr-only" />
        <MessageComposer
          value={composerValue}
          attachments={composerAttachments}
          onChange={onComposerChange}
          onAttachmentsChange={onComposerAttachmentsChange}
          onSend={onSend}
          onTypingChange={onTypingChange}
          isSending={isSending}
        />
      </div>
    </section>
  );
}
