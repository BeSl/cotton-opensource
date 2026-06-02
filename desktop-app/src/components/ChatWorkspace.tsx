import { Search, ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { mapMessageToUiMessage } from "@cotton/chat-core/presenters";
import { ChatHeader } from "./ChatHeader";
import { MessageComposer } from "./MessageComposer";
import { MessageList } from "./MessageList";
import { CallScreen } from "./CallScreen";
import { backend } from "../services/backend";
import type { ChatPreview, Message } from "../types/chat";

export function ChatWorkspace({
  chat,
  token,
  currentUserId,
  headerStatusLabel,
  messages,
  composerValue,
  composerAttachments,
  composerUploadProgress,
  replyToMessage,
  editingMessage,
  onComposerChange,
  onComposerAttachmentsChange,
  onClearReply,
  onClearEdit,
  onSend,
  onReplyToMessage,
  onEditMessage,
  onDeleteMessage,
  onReactToMessage,
  onTypingChange,
  onStartCall,
  onLeaveCall,
  onToggleMute,
  onToggleVideo,
  onToggleDeafen,
  onOpenProfile,
  onOpenUserProfile,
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
  isVideoEnabled,
  isScreenShareEnabled,
  networkStatus,
  participantCount,
  participantNames,
  isVoiceConnected,
  voiceAudioHostRef,
  localVideoTrack,
  localScreenTrack,
  canToggleScreenShare,
  onToggleScreenShare,
  typingLabel,
  callMode,
  callTitle,
  onAcceptCall,
  onDeclineCall,
  isCallOverlayHidden,
  onHideCallOverlay,
  onShowCallOverlay,
}: {
  chat: ChatPreview | null;
  token: string | null;
  currentUserId: string | null;
  headerStatusLabel: string | null;
  messages: Message[];
  composerValue: string;
  composerAttachments: File[];
  composerUploadProgress: Record<string, number>;
  replyToMessage: { id: string; text: string; senderName: string } | null;
  editingMessage: { id: string; text: string } | null;
  onComposerChange: (value: string) => void;
  onComposerAttachmentsChange: (files: File[]) => void;
  onClearReply: () => void;
  onClearEdit: () => void;
  onSend: () => void;
  onReplyToMessage?: (messageId: string, text: string, senderName: string) => void;
  onEditMessage?: (messageId: string, currentText: string) => void;
  onDeleteMessage?: (messageId: string) => void;
  onReactToMessage?: (messageId: string, emoji: string) => void;
  onTypingChange?: (isTyping: boolean, activity?: "typing" | "recording_voice") => void;
  onStartCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onToggleDeafen: () => void;
  onOpenProfile: () => void;
  onOpenUserProfile?: (username: string) => void;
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
  isVideoEnabled: boolean;
  isScreenShareEnabled: boolean;
  networkStatus:
    | "offline"
    | "connecting"
    | "connected"
    | "reconnecting"
    | "degraded"
    | "ws_closed"
    | "auth_expired"
    | "backend_unreachable";
  participantCount: number;
  participantNames: string[];
  isVoiceConnected: boolean;
  voiceAudioHostRef: RefObject<HTMLDivElement | null>;
  localVideoTrack: MediaStreamTrack | null;
  localScreenTrack: MediaStreamTrack | null;
  canToggleScreenShare: boolean;
  onToggleScreenShare: () => void;
  typingLabel: string | null;
  callMode: "incoming" | "outgoing" | "active";
  callTitle?: string | null;
  onAcceptCall: () => void;
  onDeclineCall: () => void;
  isCallOverlayHidden: boolean;
  onHideCallOverlay: () => void;
  onShowCallOverlay: () => void;
}) {
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchResultMessages, setSearchResultMessages] = useState<Message[]>([]);
  const [searchContextMessages, setSearchContextMessages] = useState<Message[] | null>(null);
  const [searchStatus, setSearchStatus] = useState<"idle" | "loading" | "ready" | "empty" | "error">("idle");
  const networkTone = useMemo(() => {
    if (networkStatus === "auth_expired") return "Session expired";
    if (networkStatus === "backend_unreachable") return "Backend unavailable";
    if (networkStatus === "ws_closed") return "Realtime channel closed";
    if (networkStatus === "degraded") return "Connection is unstable";
    if (networkStatus === "reconnecting") return "Reconnecting chat session";
    if (networkStatus === "offline") return "Offline mode";
    if (networkStatus === "connecting") return "Connecting chat session";
    return null;
  }, [networkStatus]);
  const callTone = useMemo(() => {
    if (callMode === "incoming") return "Incoming call";
    if (callMode === "outgoing") return "Ringing";
    if (voiceConnectionState === "reconnecting") return "Reconnecting";
    if (voiceConnectionState === "connecting") return "Connecting";
    if (voiceConnectionState === "connected") return "In call";
    if (voiceConnectionState === "disconnected") return "Call paused";
    return "Starting";
  }, [callMode, voiceConnectionState]);
  const matchedMessageIds = useMemo(() => searchResultMessages.map((entry) => entry.id), [searchResultMessages]);
  const activeSearchMessageId =
    matchedMessageIds.length > 0 ? matchedMessageIds[Math.min(activeSearchIndex, matchedMessageIds.length - 1)] : null;
  const visibleMessages = searchContextMessages ?? messages;

  useEffect(() => {
    setSearchQuery("");
    setActiveSearchIndex(0);
    setIsSearchOpen(false);
    setSearchResultMessages([]);
    setSearchContextMessages(null);
    setSearchStatus("idle");
  }, [chat?.id]);

  useEffect(() => {
    if (!isSearchOpen) return;
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [isSearchOpen]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setIsSearchOpen(true);
      } else if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    setActiveSearchIndex((current) => {
      if (matchedMessageIds.length === 0) return 0;
      return Math.min(current, matchedMessageIds.length - 1);
    });
  }, [matchedMessageIds.length]);

  useEffect(() => {
    if (!isSearchOpen || !chat?.id || !token || !currentUserId) return;
    const normalizedQuery = searchQuery.trim();
    if (!normalizedQuery) {
      setSearchResultMessages([]);
      setSearchContextMessages(null);
      setSearchStatus("idle");
      return;
    }

    let cancelled = false;
    setSearchStatus("loading");
    const timeoutId = window.setTimeout(() => {
      void backend
        .searchMessages(token, chat.id, normalizedQuery, 80)
        .then((page) => {
          if (cancelled) return;
          const mapped = page.items
            .slice()
            .reverse()
            .map((message) => mapMessageToUiMessage(message, currentUserId, backend.resolveMediaUrl));
          setSearchResultMessages(mapped);
          setSearchStatus(mapped.length > 0 ? "ready" : "empty");
          setActiveSearchIndex(0);
        })
        .catch(() => {
          if (cancelled) return;
          setSearchResultMessages([]);
          setSearchContextMessages(null);
          setSearchStatus("error");
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [chat?.id, currentUserId, isSearchOpen, searchQuery, token]);

  useEffect(() => {
    if (!chat?.id || !token || !currentUserId || !activeSearchMessageId) {
      setSearchContextMessages(null);
      return;
    }

    let cancelled = false;
    void backend
      .getMessageContext(token, chat.id, activeSearchMessageId, 18, 18)
      .then((context) => {
        if (cancelled) return;
        const mapped = context.items.map((message) =>
          mapMessageToUiMessage(message, currentUserId, backend.resolveMediaUrl),
        );
        setSearchContextMessages(mapped);
      })
      .catch(() => {
        if (cancelled) return;
        setSearchContextMessages(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSearchMessageId, chat?.id, currentUserId, token]);

  const topInsetClassName = isSearchOpen ? "pt-44" : "pt-24";

  const moveSearch = (direction: "prev" | "next") => {
    if (matchedMessageIds.length === 0) return;
    setActiveSearchIndex((current) => {
      if (direction === "next") return (current + 1) % matchedMessageIds.length;
      return (current - 1 + matchedMessageIds.length) % matchedMessageIds.length;
    });
  };

  if (!chat) {
    return (
      <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--chat-panel-bg)]">
        <div className="flex min-h-0 flex-1 items-center justify-center bg-[var(--chat-surface-bg)] px-10">
          <div className="max-w-md text-center">
            <div className="mx-auto mb-4 h-14 w-14 rounded-[22px] border border-[var(--panel-border)] bg-[rgba(255,255,255,0.04)]" />
            <h2 className="text-2xl font-semibold text-[var(--text-strong)]">No chat selected</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-muted)]">
              Your last open chat will appear here as soon as the cache finishes hydrating, or you can pick any room from the sidebar.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {isInCall && !isCallMinimized && !isCallOverlayHidden ? (
        <CallScreen
          contactName={callTitle || chat.contact.name || chat.title}
          contactAvatar={chat.contact.avatarUrl ?? undefined}
          avatarFrom={chat.contact.avatarFrom}
          avatarTo={chat.contact.avatarTo}
          callStatus={callTone}
          participantCount={participantCount}
          participantNames={participantNames}
          voiceDeviceLabel={voiceDeviceLabel}
          mode={callMode}
          isMuted={isMuted}
          isDeafened={isDeafened}
          isVideoEnabled={isVideoEnabled}
          isScreenShareEnabled={isScreenShareEnabled}
          inputDevices={inputDevices}
          outputDevices={outputDevices}
          selectedInputDeviceId={selectedInputDeviceId}
          selectedOutputDeviceId={selectedOutputDeviceId}
          onSelectInputDevice={onSelectInputDevice}
          onSelectOutputDevice={onSelectOutputDevice}
          onToggleMute={onToggleMute}
          onToggleVideo={onToggleVideo}
          onToggleDeafen={onToggleDeafen}
          onToggleScreenShare={onToggleScreenShare}
          canToggleScreenShare={canToggleScreenShare}
          onAcceptCall={onAcceptCall}
          onDeclineCall={onDeclineCall}
          onLeaveCall={onLeaveCall}
          onMinimize={() => setIsCallMinimized(true)}
          onHide={onHideCallOverlay}
          voiceAudioHostRef={voiceAudioHostRef}
          localVideoTrack={localVideoTrack}
          localScreenTrack={localScreenTrack}
        />
      ) : null}
      <section className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--chat-panel-bg)]">
      <div className="absolute inset-x-0 top-0 z-10">
        <ChatHeader
          chat={chat}
          statusLabel={headerStatusLabel}
          isOnline={chat.contact.accent === "online"}
          isSearchOpen={isSearchOpen}
          isPinned={isPinned}
          onStartCall={onStartCall}
          onLeaveCall={onLeaveCall}
          onOpenProfile={onOpenProfile}
          onOpenSearch={() => setIsSearchOpen((current) => !current)}
          onPinRoom={onPinRoom}
          onDeleteRoom={onDeleteRoom}
          isInCall={isInCall}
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
        {isInCall && (isCallMinimized || isCallOverlayHidden) ? (
          <div className="border-b border-[var(--panel-border)] px-7 py-3">
            <button
              onClick={() => {
                setIsCallMinimized(false);
                onShowCallOverlay();
              }}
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
        {isSearchOpen ? (
          <div className="absolute inset-x-0 top-[68px] z-20 px-7 pt-3">
            <div
              className="flex items-center gap-3 rounded-[26px] border border-[rgba(143,176,255,0.16)] bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02)),rgba(15,22,34,0.48)] px-4 py-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.28)] backdrop-blur-[34px]"
              style={{ backdropFilter: "url(#liquidGlass) blur(34px) saturate(1.8)", WebkitBackdropFilter: "url(#liquidGlass) blur(34px) saturate(1.8)" }}
            >
              <Search size={16} className="text-[var(--text-muted)]" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setActiveSearchIndex(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    moveSearch(event.shiftKey ? "prev" : "next");
                  }
                }}
                placeholder="Search messages"
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--text-strong)] outline-none placeholder:text-[var(--text-soft)]"
              />
              <div className="flex items-center gap-2">
                <span className="min-w-[56px] text-right text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-soft)]">
                  {searchQuery.trim()
                    ? searchStatus === "loading"
                      ? "Loading"
                      : `${matchedMessageIds.length === 0 ? 0 : activeSearchIndex + 1}/${matchedMessageIds.length}`
                    : "Find"}
                </span>
                <button
                  type="button"
                  onClick={() => moveSearch("prev")}
                  disabled={matchedMessageIds.length === 0}
                  className="grid h-8 w-8 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)] disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Previous result"
                >
                  <ChevronUp size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => moveSearch("next")}
                  disabled={matchedMessageIds.length === 0}
                  className="grid h-8 w-8 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)] disabled:cursor-not-allowed disabled:opacity-35"
                  aria-label="Next result"
                >
                  <ChevronDown size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    setSearchQuery("");
                    setActiveSearchIndex(0);
                  }}
                  className="grid h-8 w-8 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)]"
                  aria-label="Close search"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            {searchQuery.trim() ? (
              <div className="px-2 pt-2 text-[11px] font-medium text-[var(--text-soft)]">
                {searchStatus === "empty"
                  ? "No results in this chat"
                  : searchStatus === "error"
                    ? "Search failed"
                    : "Searching full chat history"}
              </div>
            ) : null}
          </div>
        ) : null}
        <MessageList
          chatId={chat?.id ?? null}
          messages={visibleMessages}
          topInsetClassName={topInsetClassName}
          bottomInsetClassName="pb-36"
          onReplyToMessage={onReplyToMessage}
          onEditMessage={onEditMessage}
          onDeleteMessage={onDeleteMessage}
          onReactToMessage={onReactToMessage}
          onOpenUserProfile={onOpenUserProfile}
          searchQuery={searchQuery}
          matchedMessageIds={matchedMessageIds}
          activeSearchMessageId={activeSearchMessageId}
        />
        {chatError ? <div className="px-7 pb-3 text-sm text-[#e86a76]">{chatError}</div> : null}
        {voiceError ? <div className="px-7 pb-3 text-sm text-[#e86a76]">{voiceError}</div> : null}
        {networkStatus !== "connected" && networkStatus !== "auth_expired" ? (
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
              editingMessage={editingMessage}
              onChange={onComposerChange}
              onAttachmentsChange={onComposerAttachmentsChange}
              onClearReply={onClearReply}
              onClearEdit={onClearEdit}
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
