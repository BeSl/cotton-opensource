import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./AppLayout.module.scss";
import { Sidebar, type AppSection } from "../components/Sidebar";
import { RightPanel } from "../components/RightPanel";
import { ChatWorkspaceSection } from "../features/chat/ChatWorkspaceSection";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { RoomsList } from "../features/rooms/RoomsList";
import { EditChatModal } from "../features/rooms/EditChatModal";
import { NewChatModal } from "../features/rooms/NewChatModal";
import { CallScreen } from "../components/CallScreen";
import { NotificationCenter } from "../components/NotificationCenter";
import { CreateChannelModal } from "../features/rooms/CreateChannelModal";
import { RoleManagerModal } from "../features/roles/RoleManagerModal";
import { useBackendStatus } from "../hooks/useBackendStatus";
import { useChatRealtime } from "../hooks/useChatRealtime";
import { useChatScreenState } from "../hooks/useChatScreenState";
import { useChatViewModel } from "../hooks/useChatViewModel";
import { useLiveKitVoice } from "../hooks/useLiveKitVoice";
import { useVoiceOrchestration } from "../hooks/useVoiceOrchestration";
import { backend } from "../services/backend";
import { useAppStore } from "../store/useAppStore";
import { resolveMediaUrl } from "../utils/media";
import type { CallEvent, Message, VoiceEvent, WsClientCommand } from "../types/models";

interface AppNotification {
  id: string;
  kind: "message" | "call" | "system" | "network";
  title: string;
  body: string;
  createdAt: string;
  actions: { id: string; label: string }[];
}

export function AppLayout() {
  const navigate = useNavigate();
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);
  const clearAuth = useAppStore((state) => state.clearAuth);
  const setUser = useAppStore((state) => state.setUser);
  const preferences = useAppStore((state) => state.preferences);
  const setSelectedInputDeviceId = useAppStore((state) => state.setSelectedInputDeviceId);
  const localLastReadAtByRoom = useAppStore((state) => state.localLastReadAtByRoom);
  const setLocalLastReadAt = useAppStore((state) => state.setLocalLastReadAt);

  const [activeSection, setActiveSection] = useState<AppSection>("chats");
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatMode, setNewChatMode] = useState<"group" | "server">("group");
  const [editChatOpen, setEditChatOpen] = useState(false);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [roleManagerOpen, setRoleManagerOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [activeVoiceRoomId, setActiveVoiceRoomId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [callActive, setCallActive] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callContactName, setCallContactName] = useState("");
  const [callContactAvatar, setCallContactAvatar] = useState("");
  const [callStatus, setCallStatus] = useState("Connecting...");
  const [callMode, setCallMode] = useState<"incoming" | "outgoing" | "active">("active");
  const [callInputDevices, setCallInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [callOutputDevices, setCallOutputDevices] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    if (!callActive) return;
    navigator.mediaDevices.enumerateDevices().then((devices) => {
      setCallInputDevices(devices.filter((d) => d.kind === "audioinput"));
      setCallOutputDevices(devices.filter((d) => d.kind === "audiooutput"));
    }).catch(() => undefined);
  }, [callActive]);
  const [editTarget, setEditTarget] = useState<Message | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  const handleReact = async (messageId: string, emoji: string) => {
    if (!selectedRoomId) return;
    try {
      await backend.request(`/messages/${selectedRoomId}/${messageId}/reactions`, {
        method: "POST",
        token: currentToken,
        body: { emoji },
      });
    } catch {
      /* reaction endpoint may not be available yet */
    }
  };

  const handleEditMessage = useCallback((message: Message) => {
    setEditTarget(message);
  }, []);

  const handleAddNotification = useCallback((notification: AppNotification) => {
    setNotifications((current) => [notification, ...current].slice(0, 50));
  }, []);

  const handleDismissNotification = useCallback((id: string) => {
    setNotifications((current) => current.filter((n) => n.id !== id));
  }, []);

  const handleClearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const handleMarkAllMentionsRead = useCallback(() => {
    setNotifications((current) => current.filter((n) => !(n.kind === "message" && n.body.toLowerCase().includes("mentioned you"))));
  }, []);

  const handleNotificationAction = useCallback((notificationId: string, actionId: string) => {
    if (actionId === "open") {
      setNotificationOpen(false);
    }
    handleDismissNotification(notificationId);
  }, [handleDismissNotification]);

  const timelineRef = useRef<HTMLDivElement | null>(null);
  const selectedRoomIdRef = useRef<string | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const voiceEventHandlerRef = useRef<(voice: VoiceEvent) => void>(() => undefined);
  const callEventHandlerRef = useRef<(call: CallEvent) => void>(() => undefined);

  const backendStatus = useBackendStatus();
  if (!token || !user) return null;

  const currentToken = token;
  const currentUser = user;

  const chatScreen = useChatScreenState({
    currentToken,
    currentUser,
    localLastReadAtByRoom,
    selectedServerId,
    setLocalLastReadAt,
    setSelectedServerId,
  });

  const {
    activeMessages,
    effectiveLastReadAt,
    loadMessages,
    messageState: { messagesLoading, pagingRoomId, roomHasMore, sendError, setMessages },
    openUserProfile,
    presenceState: { presenceByUser, setPresenceByUser, typingByRoom, setTypingByRoom },
    profileState: { selectedProfileUser, setSelectedProfileUser },
    replyState: { activeThreadRootId, highlightedMessageId, replyTarget, setActiveThreadRootId, setHighlightedMessageId, setReplyTarget },
    roomState: { rooms, roomsLoading, replaceRooms, selectedRoom, selectedRoomId, selectedServer, servers, setRooms, setSelectedRoomId, upsertRoom, visibleRooms },
    searchState: { userDirectoryRef },
    selectionActions: { handleSelectChat, handleSendMessage },
  } = chatScreen;

  const handleDeleteMessage = useCallback(async (message: Message) => {
    if (!selectedRoomId) return;
    try {
      await backend.deleteMessage(currentToken, selectedRoomId, message.id);
      setMessages((current) => ({
        ...current,
        [selectedRoomId]: (current[selectedRoomId] ?? []).filter((entry) => entry.id !== message.id),
      }));
    } catch {
      /* silently fail */
    }
    setDeleteTarget(null);
  }, [currentToken, selectedRoomId, setMessages]);

  const handleSaveEdit = useCallback(async (payload: { text: string }) => {
    if (!selectedRoomId || !editTarget) return;
    try {
      const updated = await backend.updateMessage(currentToken, selectedRoomId, editTarget.id, { content: payload.text });
      setMessages((current) => ({
        ...current,
        [selectedRoomId]: (current[selectedRoomId] ?? []).map((entry) => entry.id === editTarget.id ? { ...entry, content: updated.content } : entry),
      }));
    } catch {
      /* silently fail */
    }
    setEditTarget(null);
  }, [currentToken, editTarget, selectedRoomId, setMessages]);

  const liveKitVoice = useLiveKitVoice({
    token: currentToken,
    roomId: activeVoiceRoomId,
    enabled: Boolean(activeVoiceRoomId),
    muted,
    inputDeviceId: preferences.selectedInputDeviceId,
  });

  const realtime = useChatRealtime({
    currentToken,
    currentUser,
    messagePreviews: preferences.messagePreviews,
    selectedRoomIdRef,
    setLiveAnnouncement,
    setLocalLastReadAt,
    setMessages,
    setPresenceByUser,
    setRooms,
    setTypingByRoom,
    onVoiceEvent: (voice) => voiceEventHandlerRef.current(voice),
    onCallEvent: (call) => callEventHandlerRef.current(call),
  });
  const { isConnected, send } = realtime;

  const voice = useVoiceOrchestration({
    activeVoiceRoomId,
    currentUser,
    liveKitMode: liveKitVoice.mode,
    muted,
    selectedInputDeviceId: preferences.selectedInputDeviceId,
    selectedRoomId,
    send,
    setActiveVoiceRoomId,
  });
  const { audioHostRef, handleCallEvent, handleVoiceEvent, toggleVoiceRoom: rawToggleVoiceRoom, voiceAudience } = voice;

  const handleToggleVoiceRoom = useCallback(() => {
    const joining = !activeVoiceRoomId;
    rawToggleVoiceRoom();
    if (joining && selectedRoom) {
      setCallActive(true);
      setCallMinimized(false);
      setCallMode("active");
      setCallStatus("Connected");
      setCallContactName(selectedRoom.name);
      setCallContactAvatar(resolveMediaUrl(selectedRoom.icon_url) ?? "");
    } else if (!joining) {
      setCallActive(false);
      setCallMinimized(false);
    }
  }, [activeVoiceRoomId, selectedRoom, rawToggleVoiceRoom]);

  const handleLeaveCall = useCallback(() => {
    if (activeVoiceRoomId) rawToggleVoiceRoom();
    setCallActive(false);
    setCallMinimized(false);
  }, [activeVoiceRoomId, rawToggleVoiceRoom]);

  const handleHideCall = useCallback(() => {
    if (activeVoiceRoomId) {
      setCallActive(false);
      setCallMinimized(false);
    } else {
      setCallActive(false);
      setCallMinimized(false);
    }
  }, [activeVoiceRoomId]);

  const { activeThreadMessages: threadMessages, chatMembers, replyLabel, roomLabel, roomTypingLabels, timelineEntries, typingLabel, voiceBanner } =
    useChatViewModel({
      activeMessages,
      activeThreadRootId,
      activeVoiceRoomId,
      currentUser,
      effectiveLastReadAt,
      liveKitConnected: liveKitVoice.connected,
      liveKitMode: liveKitVoice.mode,
      liveKitParticipantCount: liveKitVoice.participantCount,
      presenceByUser,
      presenceVisibility: preferences.presenceVisibility,
      replyTarget,
      selectedRoom,
      selectedRoomId,
      typingByRoom,
      userDirectory: userDirectoryRef.current,
      visibleRooms,
      voiceAudience,
    });

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.density = preferences.density;
    document.documentElement.dataset.motion = preferences.reducedMotion ? "reduced" : "full";
  }, [preferences.density, preferences.reducedMotion, preferences.theme]);

  useEffect(() => {
    selectedRoomIdRef.current = selectedRoomId;
    setReplyTarget(null);
    setActiveThreadRootId(null);
  }, [selectedRoomId, setReplyTarget, setActiveThreadRootId]);

  useEffect(() => {
    voiceEventHandlerRef.current = (voice) => {
      handleVoiceEvent(voice);
      if (voice.joined && voice.user_id !== currentUser.id) {
        handleAddNotification({
          id: `voice-${Date.now()}`,
          kind: "message",
          title: "Voice",
          body: `${voice.user_id} joined voice`,
          createdAt: new Date().toISOString(),
          actions: [],
        });
      }
    };
    callEventHandlerRef.current = (call) => {
      handleCallEvent(call);
      const cached = userDirectoryRef.current.get(call.user_id);
      const displayName = cached?.display_name || cached?.username || call.user_id;
      const avatarUrl = cached?.avatar_url || "";
      if (call.action === "offer") {
        setCallContactName(displayName);
        setCallContactAvatar(resolveMediaUrl(avatarUrl) ?? "");
        setCallStatus("Incoming call...");
        setCallMode("incoming");
        setCallActive(true);
        setCallMinimized(false);
        handleAddNotification({
          id: `call-${Date.now()}`,
          kind: "call",
          title: "Call",
          body: `Incoming call from ${displayName}`,
          createdAt: new Date().toISOString(),
          actions: [{ id: "open", label: "Open" }],
        });
      } else if (call.action === "ringing") {
        setCallStatus("Calling...");
        setCallMode("outgoing");
        setCallContactName(displayName);
        setCallContactAvatar(resolveMediaUrl(avatarUrl) ?? "");
      } else if (call.action === "end" || call.action === "reject" || call.action === "timeout") {
        setCallActive(false);
        setCallMinimized(false);
      } else if (call.action === "accept" || call.action === "connected") {
        setCallStatus("Connected");
        setCallMode("active");
        setCallContactName(displayName);
        setCallContactAvatar(resolveMediaUrl(avatarUrl) ?? "");
      }
    };
  }, [handleCallEvent, handleVoiceEvent]);

  useEffect(() => {
    if (!highlightedMessageId) return;
    const node = messageRefs.current[highlightedMessageId];
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = window.setTimeout(() => setHighlightedMessageId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightedMessageId, setHighlightedMessageId]);

  useEffect(() => {
    if (!preferences.desktopNotifications || !liveAnnouncement) return;
    if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
    const notification = new Notification("Cotton", { body: liveAnnouncement });
    return () => notification.close();
  }, [liveAnnouncement, preferences.desktopNotifications]);

  if (activeSection === "settings") {
    return (
      <div className={styles.shell}>
        <Sidebar activeSection={activeSection} activeServerId={selectedServerId} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} servers={servers} theme={preferences.theme} onSectionChange={setActiveSection} onSelectServer={setSelectedServerId} onProfileClick={() => setActiveSection("settings")} />
        <div className={styles.workspace}>
          <SettingsPanel token={currentToken} user={currentUser} onUserChange={setUser} />
          <div className={styles.settingsLogout}>
            <button type="button" className={styles.iconButton} onClick={() => setLogoutConfirm(true)}>Log out</button>
          </div>
        </div>
        {logoutConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={styles.modalBackdrop} onClick={() => setLogoutConfirm(false)}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
              <h3>Log out</h3>
              <p>Are you sure you want to log out?</p>
              <div className={styles.confirmActions}>
                <button type="button" className={styles.secondaryAction} onClick={() => setLogoutConfirm(false)}>Cancel</button>
                <button type="button" className={styles.primaryAction} onClick={() => { clearAuth(); navigate("/login"); }}>Log out</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </div>
    );
  }

  return (
    <div className={styles.shell}>
      <Sidebar
        activeSection={activeSection}
        activeServerId={selectedServerId}
        profileLabel={currentUser.username.slice(0, 2).toUpperCase()}
        servers={servers}
        theme={preferences.theme}
        onSectionChange={setActiveSection}
        onSelectServer={(serverId) => {
          setSelectedServerId(serverId);
          const nextRoom = serverId ? rooms.find((room) => room.server_id === serverId && room.room_kind !== "server_voice") ?? rooms.find((room) => room.server_id === serverId) ?? null : rooms.find((room) => !room.server_id && room.room_kind !== "server") ?? null;
          if (nextRoom) setSelectedRoomId(nextRoom.id);
        }}
        onProfileClick={() => setActiveSection("settings")}
      />
      <div className={styles.workspace}>
        <RoomsList
          token={currentToken}
          rooms={visibleRooms}
          selectedRoomId={selectedRoomId}
          loading={roomsLoading}
          searchValue={chatSearch}
          roomPresence={preferences.presenceVisibility ? presenceByUser : {}}
          roomTyping={roomTypingLabels}
          showMessagePreview={preferences.messagePreviews}
          activeServer={selectedServer}
          onCreateGroup={() => { setNewChatMode("group"); setNewChatOpen(true); }}
          onCreateServer={() => { setNewChatMode("server"); setNewChatOpen(true); }}
          onCreateChannel={() => setCreateChannelOpen(true)}
          onOpenRoleManager={() => setRoleManagerOpen(true)}
          currentUserId={currentUser.id}
          onSearchChange={setChatSearch}
          onSelectRoom={(roomId) => void handleSelectChat(roomId)}
          onStartDirect={async (userId) => {
            try {
              const room = await backend.createDirectRoom(currentToken, userId);
              upsertRoom(room);
              setSelectedRoomId(room.id);
              setChatSearch("");
            } catch { /* silently fail */ }
          }}
        />
        <div className={styles.main}>
          <ChatWorkspaceSection
            activeMessages={activeMessages}
            activeThreadMessages={threadMessages}
            activeThreadRootId={activeThreadRootId}
            activeVoiceRoomId={activeVoiceRoomId}
            backendStatus={backendStatus}
            chatMembers={chatMembers}
            currentUser={currentUser}
            highlightedMessageId={highlightedMessageId}
            isConnected={isConnected}
            liveAnnouncement={liveAnnouncement}
            messagesLoading={messagesLoading}
            muted={muted}
            editMessageValue={editTarget?.content ?? null}
            notificationCount={notifications.length}
            onCancelEdit={() => setEditTarget(null)}
            pagingRoomId={pagingRoomId}
            preferences={{
              enterToSend: preferences.enterToSend,
              presenceVisibility: preferences.presenceVisibility,
            }}
            replyLabel={replyLabel}
            roomLabel={roomLabel}
            selectedRoom={selectedRoom}
            selectedRoomId={selectedRoomId}
            selectedServer={selectedServer}
            sendError={sendError}
            showJumpToLatest={showJumpToLatest}
            threadMessageCount={threadMessages.length}
            timelineEntries={timelineEntries}
            timelineRef={timelineRef}
            typingLabel={typingLabel}
            voiceAudience={voiceAudience}
            voiceBanner={voiceBanner}
            onCancelReply={() => setReplyTarget(null)}
            onCloseThread={() => setActiveThreadRootId(null)}
            onDeleteMessage={(message) => setDeleteTarget(message)}
            onEditMessage={handleEditMessage}
            onJumpToLatest={() => timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" })}
            onLogout={() => setLogoutConfirm(true)}
            onMessagesScroll={(event) => {
              const node = event.currentTarget;
              const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
              setShowJumpToLatest(distance > 180);
              if (node.scrollTop < 140 && selectedRoomId && roomHasMore[selectedRoomId] && pagingRoomId !== selectedRoomId && !messagesLoading) {
                void loadMessages(selectedRoomId, "prepend");
              }
            }}
            onOpenRoomSettings={() => {
              if (selectedRoom?.room_kind === "server_voice") {
                setActiveSection("settings");
                return;
              }
              setEditChatOpen(true);
            }}
            onOpenUserProfile={(userId) => void openUserProfile(userId)}
            onReact={handleReact}
            onSendMessage={editTarget
              ? async (payload) => {
                  await handleSaveEdit(payload);
                  timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
                }
              : (payload, overrides) => handleSendMessage(payload, () => {
                  timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
                }, overrides?.replyTarget)
            }
            onThreadJumpToMessage={(messageId) => { setHighlightedMessageId(messageId); setActiveThreadRootId(null); }}
            onThreadReply={setReplyTarget}
            onToggleMute={() => setMuted((current) => !current)}
            onToggleNotifications={() => setNotificationOpen((c) => !c)}
            onToggleThread={(messageId) => setActiveThreadRootId(messageId)}
            onToggleVoiceRoom={handleToggleVoiceRoom}
            onTypingChange={(isTyping) => {
              if (selectedRoomId && isConnected) {
                const command: WsClientCommand = {
                  kind: "typing",
                  typing: { room_id: selectedRoomId, is_typing: isTyping },
                };
                send(command);
              }
            }}
            registerMessageRef={(messageId, node) => {
              messageRefs.current[messageId] = node;
            }}
          />
          <RightPanel room={selectedRoom} user={selectedProfileUser} voiceLabel={voiceBanner} selectedServer={selectedServer} onStartDirect={async (userId) => {
            try {
              const room = await backend.createDirectRoom(currentToken, userId);
              upsertRoom(room);
              setSelectedRoomId(room.id);
              setSelectedProfileUser(null);
            } catch { /* silently fail */ }
          }} onCloseUser={() => setSelectedProfileUser(null)} />
        </div>
      </div>
      <NewChatModal token={currentToken} open={newChatOpen} initialMode={newChatMode} onClose={() => setNewChatOpen(false)} onCreated={(room) => {
        if (room.room_kind === "server") {
          void backend.getRooms(currentToken).then((nextRooms) => {
            replaceRooms(nextRooms);
            setSelectedServerId(room.id);
            const firstChannel = nextRooms.find((entry) => entry.server_id === room.id && entry.room_kind !== "server_voice") ?? nextRooms.find((entry) => entry.server_id === room.id) ?? null;
            if (firstChannel) setSelectedRoomId(firstChannel.id);
          });
          return;
        }
        upsertRoom(room);
        setSelectedRoomId(room.id);
      }} />
      <EditChatModal token={currentToken} room={selectedRoom} open={editChatOpen} onClose={() => setEditChatOpen(false)} onUpdated={upsertRoom} />
      <CreateChannelModal token={currentToken} serverId={selectedServer?.id ?? ""} open={createChannelOpen} onClose={() => setCreateChannelOpen(false)} onCreated={upsertRoom} />
      <RoleManagerModal open={roleManagerOpen} onClose={() => setRoleManagerOpen(false)} server={selectedServer} currentUserId={currentUser.id} />
      <NotificationCenter
        isOpen={notificationOpen}
        notifications={notifications}
        onClose={() => setNotificationOpen(false)}
        onClear={handleClearNotifications}
        onMarkAllMentionsRead={handleMarkAllMentionsRead}
        onAction={handleNotificationAction}
        onDismiss={handleDismissNotification}
      />
      <AnimatePresence>
        {callActive && (
          <CallScreen
            contactName={callContactName}
            contactAvatar={callContactAvatar}
            callStatus={callStatus}
            mode={callMode}
            isMuted={muted}
            isVideoEnabled={false}
            minimized={callMinimized}
            inputDevices={callInputDevices}
            outputDevices={callOutputDevices}
            selectedInputDeviceId={preferences.selectedInputDeviceId}
            selectedOutputDeviceId={null}
            onSelectInputDevice={(id) => setSelectedInputDeviceId(id)}
            onSelectOutputDevice={() => undefined}
            onToggleMute={() => setMuted((c) => !c)}
            onAcceptCall={() => { setCallStatus("Connected"); setCallMode("active"); }}
            onDeclineCall={() => handleLeaveCall()}
            onLeaveCall={() => handleLeaveCall()}
            onMinimize={() => setCallMinimized(true)}
            onMaximize={() => setCallMinimized(false)}
            onHide={() => handleHideCall()}
            voiceAudioHostRef={audioHostRef}
            localVideoTrack={null}
          />
        )}
      </AnimatePresence>
      {logoutConfirm && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={styles.modalBackdrop} onClick={() => setLogoutConfirm(false)}>
          <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
            <h3>Log out</h3>
            <p>Are you sure you want to log out?</p>
            <div className={styles.confirmActions}>
              <button type="button" className={styles.secondaryAction} onClick={() => setLogoutConfirm(false)}>Cancel</button>
              <button type="button" className={styles.primaryAction} onClick={() => { clearAuth(); navigate("/login"); }}>Log out</button>
            </div>
          </motion.div>
        </motion.div>
      )}
      {deleteTarget && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={styles.modalBackdrop} onClick={() => setDeleteTarget(null)}>
          <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className={styles.confirmDialog} onClick={(e) => e.stopPropagation()}>
            <h3>Delete message</h3>
            <p>This cannot be undone.</p>
            <div className={styles.confirmActions}>
              <button type="button" className={styles.secondaryAction} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className={styles.primaryAction} onClick={() => void handleDeleteMessage(deleteTarget)}>Delete</button>
            </div>
          </motion.div>
        </motion.div>
      )}
      <div ref={audioHostRef} className={styles.hiddenAudioHost} />
      <div ref={liveKitVoice.audioHostRef} className={styles.hiddenAudioHost} />
    </div>
  );
}
