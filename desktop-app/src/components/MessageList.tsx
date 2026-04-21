import { AnimatePresence, motion } from "framer-motion";
import data from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import { ChevronDown, ChevronLeft, ChevronRight, Copy, CornerUpLeft, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import { ScenicImage } from "./ScenicImage";
import { VoiceMessage } from "./VoiceMessage";
import { AudioPlayer } from "./AudioPlayer";
import type { Message } from "../types/chat";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(
  text: string,
  searchQuery: string,
  onMentionClick?: (username: string) => void,
) {
  const normalizedQuery = searchQuery.trim();
  if (!normalizedQuery) {
    return parseMessageText(text, onMentionClick);
  }

  const highlightRegex = new RegExp(`(${escapeRegExp(normalizedQuery)})`, "gi");
  return text.split(highlightRegex).map((part, index) => {
    if (!part) return null;
    if (part.toLowerCase() === normalizedQuery.toLowerCase()) {
      return (
        <mark
          key={`match-${index}`}
          className="rounded-[8px] bg-[rgba(143,176,255,0.24)] px-1 py-0.5 text-inherit shadow-[0_0_0_1px_rgba(143,176,255,0.12)]"
        >
          {part}
        </mark>
      );
    }
    return <span key={`text-${index}`}>{parseMessageText(part, onMentionClick)}</span>;
  });
}

function parseMessageText(text: string, onMentionClick?: (username: string) => void) {
  const mentionRegex = /@(\w+)/g;
  const parts: Array<{ type: "text" | "mention"; content: string }> = [];
  let lastIndex = 0;
  let match;

  while ((match = mentionRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "mention", content: match[1] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: "text", content: text.slice(lastIndex) });
  }

  return parts.map((part, index) => {
    if (part.type === "mention") {
      return (
        <button
          key={index}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMentionClick?.(part.content);
          }}
          className="font-semibold text-[#8fb0ff] hover:underline cursor-pointer transition-colors"
        >
          @{part.content}
        </button>
      );
    }
    return <span key={index}>{part.content}</span>;
  });
}

function getMessageStatusLabel(message: Message, t: ReturnType<typeof useI18n>["t"]) {
  if (message.deliveryState === "queued") return "queued";
  if (message.deliveryState === "sending") return "sending";
  if (message.deliveryState === "failed") return "failed";
  return t(`chat.${message.status}`);
}

export function MessageList({
  chatId,
  messages,
  topInsetClassName = "pt-6",
  bottomInsetClassName = "pb-6",
  onEditMessage,
  onDeleteMessage,
  onReactToMessage,
  onReplyToMessage,
  onOpenUserProfile,
  searchQuery = "",
  matchedMessageIds = [],
  activeSearchMessageId = null,
}: {
  chatId: string | null;
  messages: Message[];
  topInsetClassName?: string;
  bottomInsetClassName?: string;
  onEditMessage?: (messageId: string, currentText: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onReactToMessage?: (messageId: string, emoji: string) => void;
  onReplyToMessage?: (messageId: string, text: string, senderName: string) => void;
  onOpenUserProfile?: (username: string) => void;
  searchQuery?: string;
  matchedMessageIds?: string[];
  activeSearchMessageId?: string | null;
}) {
  const { t } = useI18n();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const previousLastMessageIdRef = useRef<string | null>(null);
  const previousChatIdRef = useRef<string | null>(null);
  const matchedMessageIdSet = useMemo(() => new Set(matchedMessageIds), [matchedMessageIds]);
  const imageEntries = useMemo(
    () =>
      messages
        .filter((entry) => entry.kind === "image" && Boolean(entry.mediaUrl))
        .map((entry) => ({
          id: entry.id,
          src: entry.mediaUrl ?? "",
          alt: entry.fileName || "image attachment",
        })),
    [messages],
  );
  const lastMessageId = messages.at(-1)?.id ?? null;
  const [expandedImageIndex, setExpandedImageIndex] = useState<number | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; message: Message } | null>(null);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const [hoveredMessageId, setHoveredMessageId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const favoriteReactions = ["👍", "❤️", "🔥", "😂"];
  const contextMenuPosition = contextMenu
    ? {
        left: Math.max(12, Math.min(contextMenu.x - 10, window.innerWidth - 200)),
        top: Math.max(12, Math.min(contextMenu.y - 10, window.innerHeight - 220)),
      }
    : null;

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 100,
    overscan: 5,
  });

  useEffect(() => {
    if (expandedImageIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpandedImageIndex(null);
      } else if (event.key === "ArrowLeft") {
        setExpandedImageIndex((current) => {
          if (current === null) return current;
          return (current - 1 + imageEntries.length) % imageEntries.length;
        });
      } else if (event.key === "ArrowRight") {
        setExpandedImageIndex((current) => {
          if (current === null) return current;
          return (current + 1) % imageEntries.length;
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expandedImageIndex, imageEntries.length]);

  useEffect(() => {
    if (!chatId) {
      previousChatIdRef.current = null;
      previousLastMessageIdRef.current = null;
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) return;

    const latestMessage = messages.at(-1);
    const previousChatId = previousChatIdRef.current;
    const previousLastMessageId = previousLastMessageIdRef.current;
    const hasChatChanged = previousChatId !== chatId;
    const hasNewLastMessage = latestMessage && latestMessage.id !== previousLastMessageId;

    if (hasChatChanged || (hasNewLastMessage && latestMessage?.author === "me")) {
      // Scroll to bottom using virtualizer
      if (messages.length > 0) {
        virtualizer.scrollToIndex(messages.length - 1, {
          align: "end",
          behavior: hasChatChanged ? "auto" : "smooth",
        });
      }
    }

    previousChatIdRef.current = chatId;
    previousLastMessageIdRef.current = latestMessage?.id ?? null;
  }, [chatId, lastMessageId, messages.length, virtualizer]);

  useEffect(() => {
    if (!chatId) {
      setShowJumpToLatest(false);
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
      const nextValue = distanceFromBottom > 180;
      setShowJumpToLatest((current) => (current === nextValue ? current : nextValue));
    };

    handleScroll();
    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [chatId, messages]);

  useEffect(() => {
    if (!contextMenu) return;

    const close = () => setContextMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!reactionPickerMessageId) return;
    const close = () => setReactionPickerMessageId(null);
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
    };
  }, [reactionPickerMessageId]);

  useEffect(() => {
    if (!activeSearchMessageId) return;
    const messageIndex = messages.findIndex((msg) => msg.id === activeSearchMessageId);
    if (messageIndex === -1) return;
    virtualizer.scrollToIndex(messageIndex, { align: "center", behavior: "smooth" });
  }, [activeSearchMessageId, messages, virtualizer]);

  return (
    <>
      <div ref={scrollContainerRef} className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="flex min-h-[100%] items-center justify-center px-10 py-16">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-4 h-14 w-14 rounded-[22px] border border-[var(--panel-border)] bg-[rgba(255,255,255,0.04)]" />
              <h3 className="text-xl font-semibold text-[var(--text-strong)]">Chat is ready</h3>
              <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
                Messages will appear here as soon as history finishes loading, and any queued replies will be sent after reconnect.
              </p>
            </div>
          </div>
        ) : null}
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualizer.getVirtualItems()[0]?.start ?? 0}px)`,
            }}
            className={cn("space-y-7 px-7", topInsetClassName, bottomInsetClassName)}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const entry = messages[virtualItem.index];
              return (
                <motion.div
                  key={entry.id}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + virtualItem.index * 0.03, duration: 0.22 }}
                  className={cn("flex gap-4", entry.author === "me" && "justify-end")}
                  onMouseEnter={() => setHoveredMessageId(entry.id)}
                  onMouseLeave={() => {
                    setHoveredMessageId((current) => (current === entry.id ? null : current));
                  }}
                  onTouchStart={() => {
                    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = window.setTimeout(() => {
                      setReactionPickerMessageId(entry.id);
                    }, 450);
                  }}
                  onTouchEnd={() => {
                    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                  }}
                  onTouchCancel={() => {
                    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = null;
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setContextMenu({ x: event.clientX, y: event.clientY, message: entry });
                  }}
                >
              {entry.author === "contact" ? <Avatar from="#6b4b37" to="#dbad91" size="h-11 w-11" /> : null}

              <div className={cn("max-w-[72%]", entry.author === "me" && "flex flex-col items-end")}>
                {entry.author === "contact" ? (
                  <div className="pb-1 pl-2 text-[12px] font-semibold lowercase tracking-[0.12em] text-[var(--text-soft)]">
                    {entry.senderName}
                  </div>
                ) : null}

                {entry.replyTo ? (
                  <div
                    className={cn(
                      "mb-2 rounded-[16px] border px-4 py-3 text-[12px] leading-5 backdrop-blur-md transition-shadow",
                      entry.author === "contact"
                        ? "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[var(--text-muted)]"
                        : "border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.08)] text-[rgba(255,255,255,0.76)]",
                      searchQuery.trim() &&
                        entry.replyTo.text.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
                        "shadow-[0_0_0_1px_rgba(143,176,255,0.18)]",
                    )}
                  >
                    <div className="font-semibold text-[var(--text-strong)]">{entry.replyTo.senderName}</div>
                    <div className="truncate">
                      {entry.replyTo.text ? renderHighlightedText(entry.replyTo.text, searchQuery, onOpenUserProfile) : "Attachment"}
                    </div>
                  </div>
                ) : null}

                {entry.text ? (
                  <div
                    className={cn(
                      "rounded-[20px] px-5 py-3 text-[15px] font-medium leading-7 transition-shadow",
                      entry.author === "contact"
                        ? "rounded-tl-[10px] bg-[var(--bubble-left)] text-[var(--text-strong)]"
                        : "rounded-tr-[10px] bg-[var(--bubble-right)] text-[var(--text-strong)]",
                      matchedMessageIdSet.has(entry.id) &&
                        "shadow-[0_0_0_1px_rgba(143,176,255,0.18),0_10px_24px_rgba(50,85,150,0.14)]",
                      activeSearchMessageId === entry.id &&
                        "shadow-[0_0_0_1px_rgba(143,176,255,0.34),0_16px_36px_rgba(50,85,150,0.2)]",
                    )}
                  >
                    {renderHighlightedText(entry.text, searchQuery, onOpenUserProfile)}
                    {entry.isEdited && !entry.isDeleted ? (
                      <span className="ml-2 text-[11px] font-medium text-[var(--text-soft)]">(edited)</span>
                    ) : null}
                  </div>
                ) : null}

                {entry.kind === "image" && entry.mediaUrl ? (
                  <div className="pt-4">
                    <button
                      type="button"
                      className="overflow-hidden rounded-[24px] border border-[var(--panel-border)]"
                      onClick={() => {
                        const imageIndex = imageEntries.findIndex((image) => image.id === entry.id);
                        setExpandedImageIndex(imageIndex >= 0 ? imageIndex : null);
                      }}
                    >
                      <img
                        src={entry.mediaUrl}
                        alt={entry.fileName ?? "image attachment"}
                        className="h-auto max-h-[280px] w-[315px] object-cover transition hover:scale-[1.01]"
                      />
                    </button>
                  </div>
                ) : null}

                {entry.kind === "image" && !entry.mediaUrl && entry.imageVariant ? (
                  <div className="pt-4">
                    <div className="h-[176px] w-[315px] overflow-hidden rounded-[24px] border border-[var(--panel-border)]">
                      <ScenicImage kind={entry.imageVariant} />
                    </div>
                  </div>
                ) : null}

                {entry.kind === "video" && entry.mediaUrl ? (
                  <div className="pt-4">
                    <video
                      src={entry.mediaUrl}
                      controls
                      className="h-auto max-h-[280px] w-[315px] rounded-[24px] border border-[var(--panel-border)]"
                    />
                  </div>
                ) : null}

                {(entry.kind === "voice_note" || (entry.kind === "audio" && entry.fileName?.startsWith("voice-note-"))) && entry.mediaUrl ? (
                  <div className="pt-4">
                    <VoiceMessage src={entry.mediaUrl} isOwn={entry.author === "me"} />
                  </div>
                ) : null}

                {entry.kind === "audio" && !entry.fileName?.startsWith("voice-note-") && entry.mediaUrl ? (
                  <div className="pt-4">
                    <AudioPlayer src={entry.mediaUrl} fileName={entry.fileName ?? undefined} isOwn={entry.author === "me"} />
                  </div>
                ) : null}

                {entry.kind === "file" && entry.mediaUrl ? (
                  <div className="pt-4">
                    <a
                      href={entry.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        "flex w-[315px] max-w-full items-center justify-between rounded-[22px] border border-[var(--panel-border)] bg-[var(--window-bg)] px-4 py-3 text-[13px] text-[var(--text-strong)] transition-shadow",
                        searchQuery.trim() &&
                          (entry.fileName ?? "").toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
                          "shadow-[0_0_0_1px_rgba(143,176,255,0.18),0_10px_24px_rgba(50,85,150,0.12)]",
                      )}
                    >
                      <span className="truncate">{renderHighlightedText(entry.fileName ?? "attachment", searchQuery, onOpenUserProfile)}</span>
                      <span className="text-[var(--text-soft)]">
                        {entry.sizeBytes ? `${Math.max(1, Math.round(entry.sizeBytes / 1024))} KB` : "Open"}
                      </span>
                    </a>
                  </div>
                ) : null}

                {(hoveredMessageId === entry.id || reactionPickerMessageId === entry.id) && !entry.isDeleted ? (
                  <>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {favoriteReactions.map((emoji) => {
                        const currentReaction = entry.reactions?.find((reaction) => reaction.emoji === emoji);
                        const count = currentReaction?.count ?? 0;
                        return (
                          <button
                            key={`${entry.id}-${emoji}`}
                            type="button"
                            onClick={() => onReactToMessage?.(entry.id, emoji)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold leading-none transition",
                              count > 0
                                ? "border-[rgba(143,176,255,0.4)] bg-[rgba(143,176,255,0.16)] text-[var(--text-strong)]"
                                : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[var(--text-muted)] hover:bg-[rgba(255,255,255,0.08)]",
                            )}
                            title={count > 0 ? `${count} reaction${count === 1 ? "" : "s"}` : `React with ${emoji}`}
                          >
                            <span>{emoji}</span>
                            {count > 0 ? <span>{count}</span> : null}
                          </button>
                        );
                      })}
                      {entry.reactions && entry.reactions.length > 0 ? (
                        <>
                          {entry.reactions.map((reaction) => (
                            <button
                              key={`${entry.id}-${reaction.emoji}`}
                              type="button"
                              onClick={() => onReactToMessage?.(entry.id, reaction.emoji)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold leading-none transition",
                                reaction.reactedByViewer
                                  ? "border-[rgba(143,176,255,0.4)] bg-[rgba(143,176,255,0.16)] text-[var(--text-strong)]"
                                  : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] text-[var(--text-muted)] hover:bg-[rgba(255,255,255,0.08)]",
                              )}
                              title={reaction.reactedByViewer ? "Click to remove your reaction" : `${reaction.count} reaction${reaction.count === 1 ? "" : "s"}`}
                            >
                              <span>{reaction.emoji}</span>
                              <span>{reaction.count}</span>
                            </button>
                          ))}
                        </>
                      ) : null}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          setReactionPickerMessageId((current) => (current === entry.id ? null : entry.id));
                        }}
                        className="grid h-7 w-7 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[var(--text-muted)] transition hover:bg-[rgba(255,255,255,0.08)]"
                        aria-label="Add reaction"
                      >
                        +
                      </button>
                    </div>

                    <AnimatePresence>
                      {reactionPickerMessageId === entry.id ? (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.98 }}
                          transition={{ duration: 0.15 }}
                          className="relative mt-3 w-fit rounded-[22px] border border-[rgba(255,255,255,0.08)] bg-[rgba(10,14,20,0.96)] p-2 shadow-[0_18px_44px_rgba(0,0,0,0.34)] backdrop-blur-[18px]"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Picker
                            data={data}
                            onEmojiSelect={(emoji: { native: string }) => {
                              onReactToMessage?.(entry.id, emoji.native);
                              setReactionPickerMessageId(null);
                            }}
                            theme="dark"
                            previewPosition="none"
                            skinTonePosition="none"
                            navPosition="none"
                            perLine={8}
                          />
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </>
                ) : null}

                <div className="pt-2 text-[11px] text-[var(--text-soft)]">
                  {entry.sentAt} · {getMessageStatusLabel(entry, t)}
                </div>

              </div>
            </motion.div>
              );
            })}
          </div>
        </div>
      </div>
      {showJumpToLatest ? (
        <button
          type="button"
          onClick={() => {
            if (messages.length > 0) {
              virtualizer.scrollToIndex(messages.length - 1, { align: "end", behavior: "smooth" });
            }
          }}
          className="absolute bottom-40 left-1/2 z-20 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[var(--text-strong)] shadow-[0_14px_32px_rgba(0,0,0,0.2)] backdrop-blur-[20px] saturate-[180%] transition hover:bg-[rgba(255,255,255,0.06)]"
          aria-label="Jump to latest"
        >
          <ChevronDown size={16} />
        </button>
      ) : null}
      {contextMenu && contextMenuPosition ? (
        <div
          className="fixed z-40 min-w-[188px] overflow-hidden rounded-[20px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-1.5 shadow-[0_22px_54px_rgba(0,0,0,0.3)] backdrop-blur-[20px] saturate-[180%]"
          style={contextMenuPosition}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(contextMenu.message.text);
              setContextMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)]"
          >
            <Copy size={14} />
            Copy text
          </button>
          {favoriteReactions.length > 0 && !contextMenu.message.isDeleted ? (
            <div className="grid grid-cols-4 gap-1.5 px-1 py-1.5">
              {favoriteReactions.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReactToMessage?.(contextMenu.message.id, emoji);
                    setContextMenu(null);
                  }}
                  className="grid h-9 place-items-center rounded-[12px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[16px] transition hover:bg-[rgba(255,255,255,0.08)]"
                  aria-label={`React with ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
          {onReplyToMessage && !contextMenu.message.isDeleted ? (
            <button
              type="button"
              onClick={() => {
                onReplyToMessage(contextMenu.message.id, contextMenu.message.text, contextMenu.message.senderName);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)]"
            >
              <CornerUpLeft size={14} />
              Reply
            </button>
          ) : null}
          {contextMenu.message.author === "me" && onEditMessage && !contextMenu.message.isDeleted && contextMenu.message.kind === "text" ? (
            <button
              type="button"
              onClick={() => {
                onEditMessage(contextMenu.message.id, contextMenu.message.text);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)]"
            >
              <Pencil size={14} />
              Edit
            </button>
          ) : null}
          {contextMenu.message.author === "me" && onDeleteMessage && !contextMenu.message.isDeleted ? (
            <button
              type="button"
              onClick={() => {
                onDeleteMessage(contextMenu.message.id);
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
            >
              <Trash2 size={14} />
              Delete for all
            </button>
          ) : null}
        </div>
      ) : null}
      <AnimatePresence>
        {expandedImageIndex !== null && imageEntries[expandedImageIndex] ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(4,8,15,0.4)] p-8 backdrop-blur-[20px]"
            onClick={() => setExpandedImageIndex(null)}
          >
            <button
              type="button"
              className="absolute right-6 top-6 grid h-11 w-11 place-items-center rounded-full bg-[rgba(255,255,255,0.08)] text-white backdrop-blur-[12px] transition hover:bg-[rgba(255,255,255,0.14)]"
              onClick={(event) => {
                event.stopPropagation();
                setExpandedImageIndex(null);
              }}
              aria-label="Close image viewer"
            >
              <X size={20} />
            </button>
            {imageEntries.length > 1 ? (
              <button
                type="button"
                className="absolute left-6 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-[rgba(255,255,255,0.08)] text-white backdrop-blur-[12px] transition hover:bg-[rgba(255,255,255,0.14)]"
                onClick={(event) => {
                  event.stopPropagation();
                  setExpandedImageIndex((current) => {
                    if (current === null) return current;
                    return (current - 1 + imageEntries.length) % imageEntries.length;
                  });
                }}
                aria-label="Previous image"
              >
                <ChevronLeft size={22} />
              </button>
            ) : null}
            <motion.img
              key={imageEntries[expandedImageIndex].id}
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              src={imageEntries[expandedImageIndex].src}
              alt={imageEntries[expandedImageIndex].alt || "image attachment"}
              className="max-h-[88vh] max-w-[88vw] rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.4)]"
              onClick={(event) => event.stopPropagation()}
            />
            {imageEntries.length > 1 ? (
              <button
                type="button"
                className="absolute right-6 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-[rgba(255,255,255,0.08)] text-white backdrop-blur-[12px] transition hover:bg-[rgba(255,255,255,0.14)]"
                onClick={(event) => {
                  event.stopPropagation();
                  setExpandedImageIndex((current) => {
                    if (current === null) return current;
                    return (current + 1) % imageEntries.length;
                  });
                }}
                aria-label="Next image"
              >
                <ChevronRight size={22} />
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
