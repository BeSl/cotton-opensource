import { useMemo, useState, type RefObject } from "react";
import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { CallScreen } from "./CallScreen";
import type { ChatPreview, Message } from "../types/chat";

export function ChatWorkspace({
  chat,
  headerStatusLabel,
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
  onOpenUserProfile,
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
  isVoiceConnected,
  voiceAudioHostRef,
  typingLabel,
}: {
  chat: ChatPreview | null;
  headerStatusLabel: string | null;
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
  onTypingChange?: (isTyping: boolean, activity?: "typing" | "recording_voice") => void;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenProfile: () => void;
  onOpenUserProfile?: (username: string) => void;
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
  isVoiceConnected: boolean;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
  typingLabel: string | null;
}) {
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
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

  if (!chat) {
    return (
      <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--chat-panel-bg)]">
        <div className="flex min-h-0 flex-1 items-center justify-center bg-[var(--chat-surface-bg)] px-10">
          <div className="max-w-md text-center">
            <h2 className="text-2xl font-semibold text-[var(--text-strong)]">No chats yet</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
              Create a new direct or group chat from the sidebar. The app is loaded, but this account does not have any rooms yet.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {isInCall && !isCallMinimized ? (
        <CallScreen
          contactName={chat.contact.name || chat.title}
          contactAvatar={chat.contact.avatarUrl ?? undefined}
          avatarFrom={chat.contact.avatarFrom}
          avatarTo={chat.contact.avatarTo}
          callStatus={callTone}
          participantCount={participantCount}
          voiceDeviceLabel={voiceDeviceLabel}
          isMuted={isMuted}
          isDeafened={isDeafened}
          inputDevices={inputDevices}
          outputDevices={outputDevices}
          selectedInputDeviceId={selectedInputDeviceId}
          selectedOutputDeviceId={selectedOutputDeviceId}
          onSelectInputDevice={onSelectInputDevice}
          onSelectOutputDevice={onSelectOutputDevice}
          onToggleMute={onToggleMute}
          onToggleDeafen={onToggleDeafen}
          onLeaveCall={onLeaveCall}
          onMinimize={() => setIsCallMinimized(true)}
          voiceAudioHostRef={voiceAudioHostRef}
        />
      ) : null}
      <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--chat-panel-bg)]">
      <div className="absolute inset-x-0 top-0 z-10">
        <ChatHeader
          chat={chat}
          statusLabel={headerStatusLabel}
          isOnline={chat.contact.accent === "online"}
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
        {isInCall && isCallMinimized ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-3">
            <button
              onClick={() => setIsCallMinimized(false)}
              className="flex w-full items-center justify-between rounded-2xl border border-[rgba(143,176,255,0.3)] bg-[rgba(143,176,255,0.08)] px-5 py-4 transition hover:bg-[rgba(143,176,255,0.12)]"
            >
              <div className="flex items-center gap-3">
                <div className="h-3 w-3 animate-pulse rounded-full bg-[#41d89b]" />
                <span className="text-sm font-medium text-[var(--text-strong)]">
                  {callTone} · {participantCount} participant{participantCount === 1 ? "" : "s"}
                </span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">Click to expand</span>
            </button>
          </div>
        ) : null}
        {typingLabel ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-2 text-xs text-[var(--text-muted)]">
            {typingLabel}
          </div>
        ) : null}
        <MessageList
          chatId={chat?.id ?? null}
          messages={messages}
          topInsetClassName="pt-24"
          bottomInsetClassName="pb-36"
          onReplyToMessage={onReplyToMessage}
          onEditMessage={onEditMessage}
          onDeleteMessage={onDeleteMessage}
          onOpenUserProfile={onOpenUserProfile}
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
        {!isInCall || isCallMinimized ? <div ref={voiceAudioHostRef} className="sr-only" /> : null}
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
    </>
  );
}
