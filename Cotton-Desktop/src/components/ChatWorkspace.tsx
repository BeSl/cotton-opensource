import { useMemo, useState, type RefObject } from "react";
import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import type { ChatPreview, Message } from "../types/chat";

export function ChatWorkspace({
  chat,
  messages,
  composerValue,
  composerAttachments,
  composerUploadProgress,
  replyToMessage,
  onComposerChange,
  onComposerAttachmentsChange,
  onClearReply,
  onSend,
  onReplyToMessage,
  onEditMessage,
  onDeleteMessage,
  onTypingChange,
  onStartCall,
  onLeaveCall,
  onToggleMute,
  onToggleDeafen,
  onOpenProfile,
  onEditRoom,
  onPinRoom,
  onDeleteRoom,
  isPinned,
  onRetryConnection,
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
  composerUploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  onComposerChange: (value: string) => void;
  onComposerAttachmentsChange: (files: File[]) => void;
  onClearReply: () => void;
  onSend: () => void;
  onReplyToMessage?: (messageId: string, text: string, senderName: string) => void;
  onEditMessage?: (messageId: string, currentText: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onTypingChange?: (isTyping: boolean) => void;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenProfile: () => void;
  onEditRoom?: () => void;
  onPinRoom?: () => void;
  onDeleteRoom?: () => void;
  isPinned?: boolean;
  onRetryConnection?: () => void;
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
  const callTone = useMemo(() => {
    if (voiceConnectionState === "reconnecting") return "Reconnecting";
    if (voiceConnectionState === "connecting") return "Connecting";
    if (voiceConnectionState === "connected") return "In call";
    if (voiceConnectionState === "disconnected") return "Call paused";
    return "Starting";
  }, [voiceConnectionState]);

  return (
    <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--chat-panel-bg)]">
      <div className="absolute inset-x-0 top-0 z-10">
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
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--chat-surface-bg)]">
        {networkTone ? (
          <div className="flex items-center justify-between gap-3 border-b border-[var(--panel-border)] px-7 py-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <span>{networkTone}</span>
            {onRetryConnection && networkStatus !== "connected" ? (
              <button
                type="button"
                onClick={onRetryConnection}
                className="rounded-full border border-[var(--panel-border)] px-3 py-1 text-[10px] font-semibold text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}
        {showQuickActions ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onOpenProfile} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                Open profile
              </button>
              {onEditRoom ? (
                <button type="button" onClick={onEditRoom} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                  Edit room
                </button>
              ) : null}
              {onPinRoom ? (
                <button type="button" onClick={onPinRoom} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]">
                  {isPinned ? "Unpin chat" : "Pin chat"}
                </button>
              ) : null}
              {onDeleteRoom ? (
                <button type="button" onClick={onDeleteRoom} className="rounded-full border border-[rgba(232,106,118,0.35)] px-3 py-1.5 text-xs text-[#e86a76] transition hover:bg-[rgba(232,106,118,0.08)]">
                  Delete chat
                </button>
              ) : null}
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
          <div className="border-b border-[var(--panel-border)] px-7 py-6">
            <div className="overflow-hidden rounded-[32px] border border-[rgba(255,255,255,0.08)] bg-[linear-gradient(180deg,rgba(22,30,44,0.98)_0%,rgba(12,17,27,0.98)_100%)] shadow-[0_30px_70px_rgba(0,0,0,0.28)]">
              <div className="relative px-7 pb-7 pt-8">
                <div className="absolute inset-x-10 top-0 h-28 rounded-full bg-[radial-gradient(circle_at_center,rgba(143,176,255,0.22),transparent_72%)] blur-2xl" />
                <div className="relative flex flex-col items-center text-center">
                  <div className="grid h-24 w-24 place-items-center rounded-full border border-[rgba(255,255,255,0.12)] bg-[linear-gradient(135deg,rgba(143,176,255,0.22),rgba(255,255,255,0.05))] text-2xl font-semibold text-white shadow-[0_18px_40px_rgba(0,0,0,0.22)]">
                    {(chat.contact.name || chat.title).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="pt-5 text-[24px] font-semibold tracking-[-0.04em] text-white">
                    {chat.contact.name || chat.title}
                  </div>
                  <div className="pt-2 text-sm text-white/65">
                    {callTone} · {participantCount} participant{participantCount === 1 ? "" : "s"}
                  </div>
                  {voiceDeviceLabel ? <div className="pt-1 text-xs uppercase tracking-[0.14em] text-white/45">{voiceDeviceLabel}</div> : null}
                </div>
                <div className="relative mt-7 flex items-center justify-center gap-4">
                  <button
                    onClick={onToggleMute}
                    className={`grid h-14 w-14 place-items-center rounded-full border text-sm font-medium transition ${
                      isMuted ? "border-white/10 bg-white/10 text-white" : "border-white/12 bg-white text-slate-900"
                    }`}
                  >
                    {isMuted ? "Mic" : "On"}
                  </button>
                  <button
                    onClick={onLeaveCall}
                    className="grid h-16 w-16 place-items-center rounded-full bg-[#e05b67] text-sm font-semibold text-white shadow-[0_18px_36px_rgba(224,91,103,0.35)] transition hover:bg-[#d64d5a]"
                  >
                    End
                  </button>
                  <button
                    onClick={onToggleDeafen}
                    className={`grid h-14 w-14 place-items-center rounded-full border text-sm font-medium transition ${
                      isDeafened ? "border-white/10 bg-white/10 text-white" : "border-white/12 bg-white text-slate-900"
                    }`}
                  >
                    {isDeafened ? "Mute" : "Spk"}
                  </button>
                </div>
                <div className="relative mt-6 grid gap-3 md:grid-cols-2">
                  <label className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/85">
                    <div className="pb-2 text-[11px] uppercase tracking-[0.14em] text-white/45">Microphone</div>
                    <select
                      value={selectedInputDeviceId ?? ""}
                      onChange={(event) => onSelectInputDevice(event.target.value)}
                      className="w-full bg-transparent text-white outline-none"
                    >
                      {inputDevices.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || "Audio input"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/85">
                    <div className="pb-2 text-[11px] uppercase tracking-[0.14em] text-white/45">Speaker</div>
                    <select
                      value={selectedOutputDeviceId ?? ""}
                      onChange={(event) => onSelectOutputDevice(event.target.value)}
                      className="w-full bg-transparent text-white outline-none"
                    >
                      {outputDevices.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || "Audio output"}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="relative pt-4 text-center text-xs uppercase tracking-[0.14em] text-white/45">
                  {voiceMode === "livekit" ? "Voice route: primary" : "Voice route: fallback"}
                </div>
              </div>
            </div>
          </div>
        ) : null}
        {typingLabel ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-2 text-xs text-[var(--text-muted)]">
            {typingLabel}
          </div>
        ) : null}
        <MessageList
          chatId={chat.id}
          messages={messages}
          topInsetClassName="pt-24"
          bottomInsetClassName="pb-36"
          onReplyToMessage={onReplyToMessage}
          onEditMessage={onEditMessage}
          onDeleteMessage={onDeleteMessage}
        />
        {chatError ? <div className="px-7 pb-3 text-sm text-[#e86a76]">{chatError}</div> : null}
        {voiceError ? <div className="px-7 pb-3 text-sm text-[#e86a76]">{voiceError}</div> : null}
        {networkStatus === "offline" ? (
          <div className="px-7 pb-3 text-sm text-[var(--text-muted)]">
            Messages will send again after reconnect. Keep writing locally.
          </div>
        ) : null}
        {isInCall && !voiceError && !isVoiceConnected ? (
          <div className="px-7 pb-3 text-sm text-[var(--text-muted)]">
            {voiceConnectionState === "reconnecting" ? "Reconnecting to the room..." : "Connecting voice session..."}
          </div>
        ) : null}
        <div ref={voiceAudioHostRef} className="sr-only" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
          <div className="pointer-events-auto">
            <MessageComposer
              value={composerValue}
              attachments={composerAttachments}
              uploadProgress={composerUploadProgress}
              replyToMessage={replyToMessage}
              onChange={onComposerChange}
              onAttachmentsChange={onComposerAttachmentsChange}
              onClearReply={onClearReply}
              onSend={onSend}
              onTypingChange={onTypingChange}
              isSending={isSending}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
