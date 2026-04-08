import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import type { ChatPreview, Message } from "../types/chat";

export function ChatWorkspace({
  chat,
  messages,
  composerValue,
  onComposerChange,
  onSend,
  onStartCall,
  isSending,
  chatError,
}: {
  chat: ChatPreview;
  messages: Message[];
  composerValue: string;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onStartCall: () => void;
  isSending: boolean;
  chatError: string | null;
}) {
  return (
    <section className="flex min-w-0 flex-col bg-[var(--chat-panel-bg)]">
      <ChatHeader chat={chat} onStartCall={onStartCall} />
      <div className="flex min-h-0 flex-1 flex-col justify-between bg-[var(--chat-surface-bg)]">
        <MessageList messages={messages} />
        {chatError ? (
          <div className="px-7 pb-3 text-sm text-[#e86a76]">{chatError}</div>
        ) : null}
        <MessageComposer
          value={composerValue}
          onChange={onComposerChange}
          onSend={onSend}
          isSending={isSending}
        />
      </div>
    </section>
  );
}
