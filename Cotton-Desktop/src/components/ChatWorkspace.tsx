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
  isSending,
  chatError,
  voiceError,
  isInCall,
  isMuted,
  participantCount,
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
  isSending: boolean;
  chatError: string | null;
  voiceError: string | null;
  isInCall: boolean;
  isMuted: boolean;
  participantCount: number;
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
        {isInCall ? (
          <div className="flex items-center justify-between border-b border-[var(--panel-border)] px-7 py-3 text-sm text-[var(--text-muted)]">
            <span>{participantCount} participant{participantCount === 1 ? "" : "s"} in voice</span>
            <span>{isMuted ? "Muted" : "Live"}</span>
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
