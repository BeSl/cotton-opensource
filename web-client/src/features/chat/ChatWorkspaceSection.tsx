import { motion } from "framer-motion";
import styles from "../../layouts/AppLayout.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { MessageItem } from "../messages/MessageItem";
import { MessageComposer } from "../messages/MessageComposer";
import { InfoIcon, LogoutIcon, MicIcon, MicOffIcon, PhoneIcon, UsersIcon, VolumeIcon } from "../../assets/icons";
import { initials, resolveMediaUrl } from "../../utils/media";
import type { Message, Room, RoomMemberProfile, User, VoiceEvent } from "../../types/models";

type SocketStatus = "connecting" | "connected" | "reconnecting" | "offline";
type TimelineEntry =
  | { kind: "date"; key: string; label: string }
  | { kind: "unread"; key: string; label: string }
  | { kind: "message"; key: string; message: Message; showSender: boolean };

interface ChatWorkspaceSectionProps {
  activeMessages: Message[];
  activeThreadMessages: Message[];
  activeThreadRootId: string | null;
  activeVoiceRoomId: string | null;
  backendStatus: "checking" | "ready" | "offline";
  chatMembers: RoomMemberProfile[];
  currentUser: User;
  highlightedMessageId: string | null;
  isConnected: boolean;
  liveAnnouncement: string;
  messagesLoading: boolean;
  muted: boolean;
  pagingRoomId: string | null;
  preferences: {
    enterToSend: boolean;
    presenceVisibility: boolean;
  };
  replyLabel: string | null;
  roomLabel: {
    title: string;
    subtitle: string;
    meta: string;
    heroUser: RoomMemberProfile | null;
  } | null;
  selectedRoom: Room | null;
  selectedRoomId: string | null;
  selectedServer: Room | null;
  sendError: string | null;
  showJumpToLatest: boolean;
  socketStatus: SocketStatus;
  threadMessageCount: number;
  timelineEntries: TimelineEntry[];
  timelineRef: React.RefObject<HTMLDivElement | null>;
  typingLabel: string | null;
  voiceAudience: VoiceEvent[];
  voiceBanner: string | null;
  onCancelReply: () => void;
  onCloseThread: () => void;
  onJumpToLatest: () => void;
  onLogout: () => void;
  onMessagesScroll: (event: React.UIEvent<HTMLDivElement>) => void;
  onOpenRoomSettings: () => void;
  onOpenUserProfile: (userId: string) => void;
  onSendMessage: (payload: {
    text: string;
    messageType: "text" | "image" | "video" | "audio" | "voice_note" | "file";
    attachments: File[];
  }) => Promise<void>;
  onThreadJumpToMessage: (messageId: string) => void;
  onThreadReply: (message: Message) => void;
  onToggleMute: () => void;
  onToggleThread: (messageId: string | null) => void;
  onToggleVoiceRoom: () => void;
  onTypingChange: (isTyping: boolean) => void;
  registerMessageRef: (messageId: string, node: HTMLDivElement | null) => void;
}

export function ChatWorkspaceSection({
  activeMessages,
  activeThreadMessages,
  activeThreadRootId,
  activeVoiceRoomId,
  backendStatus,
  chatMembers,
  currentUser,
  highlightedMessageId,
  isConnected,
  liveAnnouncement,
  messagesLoading,
  muted,
  pagingRoomId,
  preferences,
  replyLabel,
  roomLabel,
  selectedRoom,
  selectedRoomId,
  selectedServer,
  sendError,
  showJumpToLatest,
  socketStatus,
  threadMessageCount,
  timelineEntries,
  timelineRef,
  typingLabel,
  voiceAudience,
  voiceBanner,
  onCancelReply,
  onCloseThread,
  onJumpToLatest,
  onLogout,
  onMessagesScroll,
  onOpenRoomSettings,
  onOpenUserProfile,
  onSendMessage,
  onThreadJumpToMessage,
  onThreadReply,
  onToggleMute,
  onToggleThread,
  onToggleVoiceRoom,
  onTypingChange,
  registerMessageRef,
}: ChatWorkspaceSectionProps) {
  return (
    <>
      <section className={styles.chat}>
        <div className={styles.chatHeader}>
          <div className={styles.chatIdentity}>
            <div className={styles.chatHeroAvatar}>
              <SafeImage
                className={styles.chatAvatarImage}
                src={resolveMediaUrl(roomLabel?.heroUser?.avatar_url || selectedRoom?.icon_url) ?? undefined}
                alt={roomLabel?.title || selectedRoom?.name || "Chat"}
                fallback={roomLabel?.title?.slice(0, 2).toUpperCase() || "CH"}
              />
              {preferences.presenceVisibility && selectedRoom?.direct_user ? <span className={`${styles.chatPresenceDot} ${roomLabel?.meta === "Online" ? styles.chatPresenceOnline : styles.chatPresenceOffline}`} /> : null}
            </div>
            <div className={styles.chatHeroContent}>
              <div className={styles.chatHeroTopline}>
                <h1 className={styles.chatTitle}>{roomLabel?.title || "Chats"}</h1>
                {selectedRoom ? <span className={styles.chatPill}>{roomLabel?.meta}</span> : null}
                {selectedServer ? <span className={styles.chatMetaText}>{selectedServer.name}</span> : null}
              </div>
              <div className={styles.chatStatus}>{typingLabel || roomLabel?.subtitle || "Select a chat to start messaging"}</div>
              {selectedRoom && chatMembers.length > 0 ? (
                <div className={styles.chatParticipants}>
                  {chatMembers.slice(0, 5).map((participant) => (
                    <button key={participant.id} type="button" className={styles.participantChip} onClick={() => onOpenUserProfile(participant.id)}>
                      <span className={styles.participantAvatar}>
                        <SafeImage
                          className={styles.chatAvatarImage}
                          src={resolveMediaUrl(participant.avatar_url) ?? undefined}
                          alt={participant.display_name || participant.username}
                          fallback={initials(participant.display_name || participant.username)}
                        />
                      </span>
                      <span>{participant.display_name || participant.username}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className={styles.chatActions}>
            <div className={`${styles.socketStatus} ${styles[`socketStatus${socketStatus[0].toUpperCase()}${socketStatus.slice(1)}`]}`}>{socketStatus}</div>
            <div className={`${styles.socketStatus} ${styles[`socketStatus${backendStatus === "ready" ? "Connected" : backendStatus === "checking" ? "Connecting" : "Offline"}`]}`}>
              {backendStatus === "ready" ? "backend online" : backendStatus === "checking" ? "checking backend" : "backend offline"}
            </div>
            {selectedRoom ? (
              <button type="button" className={styles.iconButton} aria-label="Toggle voice" onClick={onToggleVoiceRoom}>
                {activeVoiceRoomId === selectedRoom.id ? <VolumeIcon width={16} height={16} /> : <PhoneIcon width={16} height={16} />}
              </button>
            ) : null}
            {activeVoiceRoomId ? (
              <button type="button" className={styles.iconButton} aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={onToggleMute}>
                {muted ? <MicOffIcon width={16} height={16} /> : <MicIcon width={16} height={16} />}
              </button>
            ) : null}
            {selectedRoom && !selectedRoom.is_direct && selectedRoom.creator_id === currentUser.id ? <button type="button" className={styles.iconButton} aria-label="Edit room" onClick={onOpenRoomSettings}><InfoIcon width={16} height={16} /></button> : null}
            <button type="button" className={styles.iconButton} aria-label="Logout" onClick={onLogout}><LogoutIcon width={16} height={16} /></button>
          </div>
        </div>
        {voiceBanner ? <div className={styles.voiceBanner}><div className={styles.voiceBannerText}>{voiceBanner}</div><div className={styles.voiceBannerMeta}><UsersIcon width={14} height={14} /><span>{voiceAudience.length || 1}</span></div></div> : null}
        {selectedRoom ? (
          selectedRoom.room_kind === "server_voice" ? (
            <div className={styles.voiceStage}>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.voiceCard}>
                <div className={styles.voiceCardTitle}>{selectedRoom.name}</div>
                <div className={styles.voiceCardText}>{selectedRoom.topic || "Persistent voice room for the server"}</div>
                <div className={styles.voiceAudience}>
                  {(voiceAudience.length ? voiceAudience : [{ user_id: currentUser.id, joined: true, muted, room_id: selectedRoom.id } as VoiceEvent]).map((entry) => {
                    const member = entry.user_id === currentUser.id ? currentUser : chatMembers.find((participant) => participant.id === entry.user_id) ?? null;
                    return <div key={entry.user_id} className={styles.voiceUser}>{member?.display_name || member?.username || "User"}</div>;
                  })}
                </div>
                <div className={styles.voiceControls}>
                  <button type="button" className={styles.primaryAction} onClick={onToggleVoiceRoom}>{activeVoiceRoomId === selectedRoom.id ? "Leave voice" : "Join voice"}</button>
                  <button type="button" className={styles.secondaryAction} onClick={onOpenRoomSettings}>Microphone settings</button>
                </div>
              </motion.div>
            </div>
          ) : (
            <>
              <div className={styles.srOnly} role="status" aria-live="polite">{liveAnnouncement}</div>
              <div className={styles.timelineWrap}>
                <div ref={timelineRef} className={styles.timeline} role="log" aria-live="polite" onScroll={onMessagesScroll}>
                  {selectedRoomId && pagingRoomId === selectedRoomId ? <div className={styles.paginationHint}>Loading older messages...</div> : null}
                  {messagesLoading ? <div className={styles.emptyState}>Loading messages...</div> : null}
                  {!messagesLoading && activeMessages.length === 0 ? <div className={styles.timelineEmpty}>No messages yet. Start the conversation.</div> : null}
                  {timelineEntries.map((entry) =>
                    entry.kind === "date" ? (
                      <div key={entry.key} className={styles.dateDivider}><span>{entry.label}</span></div>
                    ) : entry.kind === "unread" ? (
                      <div key={entry.key} className={styles.unreadDivider}><span>{entry.label}</span></div>
                    ) : (
                      <div key={entry.key} ref={(node) => registerMessageRef(entry.message.id, node)} className={entry.message.id === highlightedMessageId ? styles.highlightedMessage : ""}>
                        <MessageItem
                          message={entry.message}
                          mine={entry.message.sender_id === currentUser.id}
                          showSender={entry.showSender}
                          inThread={Boolean(entry.message.thread_root_message_id)}
                          members={chatMembers}
                          onReply={onThreadReply}
                          onOpenThread={(message) => onToggleThread(message.thread_root_message_id || message.id)}
                          onJumpToMessage={onThreadJumpToMessage}
                          onOpenUser={onOpenUserProfile}
                        />
                      </div>
                    ),
                  )}
                </div>
                {showJumpToLatest ? <button type="button" className={styles.jumpToLatest} onClick={onJumpToLatest}>Jump to latest</button> : null}
              </div>
              <MessageComposer
                loading={messagesLoading}
                replyLabel={replyLabel}
                enterToSend={preferences.enterToSend}
                onCancelReply={onCancelReply}
                onSend={onSendMessage}
                onTypingChange={(isTyping) => {
                  if (selectedRoomId && isConnected) onTypingChange(isTyping);
                }}
              />
              {sendError ? <div className={styles.composerError}>{sendError}</div> : null}
            </>
          )
        ) : <div className={styles.emptyState}><motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={styles.emptyCard}><h2 className={styles.emptyTitle}>No active conversation</h2><p className={styles.emptyText}>Open an existing chat, server channel or direct message.</p></motion.div></div>}
      </section>
      {activeThreadRootId ? (
        <aside className={styles.threadPanel}>
          <div className={styles.threadHeader}>
            <div><div className={styles.threadTitle}>Thread</div><div className={styles.threadMeta}>{threadMessageCount} messages</div></div>
            <button type="button" className={styles.iconButton} onClick={onCloseThread}>Close</button>
          </div>
          <div className={styles.threadBody}>
            {activeThreadMessages.map((message) => (
              <MessageItem
                key={`thread-${message.id}`}
                message={message}
                mine={message.sender_id === currentUser.id}
                showSender
                inThread={message.id !== activeThreadRootId}
                members={chatMembers}
                onReply={onThreadReply}
                onOpenThread={() => onToggleThread(activeThreadRootId)}
                onJumpToMessage={(messageId) => onThreadJumpToMessage(messageId)}
                onOpenUser={onOpenUserProfile}
              />
            ))}
          </div>
        </aside>
      ) : null}
    </>
  );
}
