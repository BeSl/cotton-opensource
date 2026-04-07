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
  isSending,
}: {
  chat: ChatPreview;
  messages: Message[];
  composerValue: string;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  isSending: boolean;
}) {
  return (
    <section className="flex min-w-0 flex-col bg-[var(--chat-panel-bg)]">
      <ChatHeader chat={chat} />
      <div className="flex min-h-0 flex-1 flex-col justify-between bg-[var(--chat-surface-bg)]">
        <MessageList messages={messages} />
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
