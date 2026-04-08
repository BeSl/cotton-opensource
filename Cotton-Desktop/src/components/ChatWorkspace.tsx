import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import type { ChatPreview, Message } from "../types/chat";
import type { RefObject } from "react";

export function ChatWorkspace({
  chat,
  messages,
  composerValue,
  onComposerChange,
  onSend,
  onTypingChange,
  onStartCall,
  onLeaveCall,
  onToggleMute,
  onToggleDeafen,
  isSending,
  chatError,
  voiceError,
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
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onTypingChange?: (isTyping: boolean) => void;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  isSending: boolean;
  chatError: string | null;
  voiceError: string | null;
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
  return (
    <section className="flex min-w-0 flex-col bg-[var(--chat-panel-bg)]">
      <ChatHeader
        chat={chat}
        onStartCall={onStartCall}
        onLeaveCall={onLeaveCall}
        onToggleMute={onToggleMute}
        isInCall={isInCall}
        isMuted={isMuted}
      />
      <div className="flex min-h-0 flex-1 flex-col justify-between bg-[var(--chat-surface-bg)]">
        {networkStatus !== "connected" ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-2 text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {networkStatus}
          </div>
        ) : null}
        {isInCall ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-4">
            <div className="rounded-[24px] border border-[var(--panel-border)] bg-[var(--window-bg)] p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-lg font-semibold text-[var(--text-strong)]">Voice call</div>
                  <div className="pt-1 text-sm text-[var(--text-muted)]">
                    {participantCount} participant{participantCount === 1 ? "" : "s"} · {voiceMode === "livekit" ? "LiveKit" : "fallback"} · {isVoiceConnected ? "connected" : "connecting"}
                  </div>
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
        <div ref={voiceAudioHostRef} className="sr-only" />
        <MessageComposer
          value={composerValue}
          onChange={onComposerChange}
          onSend={onSend}
          onTypingChange={onTypingChange}
          isSending={isSending}
        />
      </div>
    </section>
  );
}
