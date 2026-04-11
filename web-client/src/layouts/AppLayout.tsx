import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./AppLayout.module.scss";
import { Sidebar, type AppSection } from "../components/Sidebar";
import { RightPanel } from "../components/RightPanel";
import { ChatWorkspaceSection } from "../features/chat/ChatWorkspaceSection";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { RoomsList } from "../features/rooms/RoomsList";
import { EditChatModal } from "../features/rooms/EditChatModal";
import { NewChatModal } from "../features/rooms/NewChatModal";
import { useBackendStatus } from "../hooks/useBackendStatus";
import { useChatRealtime } from "../hooks/useChatRealtime";
import { useChatScreenState } from "../hooks/useChatScreenState";
import { useChatViewModel } from "../hooks/useChatViewModel";
import { useUserSearch } from "../hooks/useUserSearch";
import { useLiveKitVoice } from "../hooks/useLiveKitVoice";
import { useVoiceOrchestration } from "../hooks/useVoiceOrchestration";
import { backend } from "../services/backend";
import { useAppStore } from "../store/useAppStore";
import type { CallEvent, VoiceEvent, WsClientCommand } from "../types/models";

export function AppLayout() {
  const navigate = useNavigate();
  const token = useAppStore((state) => state.token);
  const user = useAppStore((state) => state.user);
  const clearAuth = useAppStore((state) => state.clearAuth);
  const setUser = useAppStore((state) => state.setUser);
  const preferences = useAppStore((state) => state.preferences);
  const localLastReadAtByRoom = useAppStore((state) => state.localLastReadAtByRoom);
  const setLocalLastReadAt = useAppStore((state) => state.setLocalLastReadAt);

  const [activeSection, setActiveSection] = useState<AppSection>("chats");
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatMode, setNewChatMode] = useState<"direct" | "group" | "server">("group");
  const [editChatOpen, setEditChatOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [activeVoiceRoomId, setActiveVoiceRoomId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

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
    selectionActions: { handleOpenUserChat, handleSelectChat, handleSendMessage },
  } = chatScreen;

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
  const { isConnected, send, socketStatus } = realtime;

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
  const { audioHostRef, handleCallEvent, handleVoiceEvent, toggleVoiceRoom, voiceAudience } = voice;

  const { searchUsers, searchUsersLoading } = useUserSearch({
    query: chatSearch,
    token: currentToken,
    currentUserId: currentUser.id,
    onUsersLoaded: (foundUsers) => {
      foundUsers.forEach((candidate) => userDirectoryRef.current.set(candidate.id, candidate));
    },
  });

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
    voiceEventHandlerRef.current = handleVoiceEvent;
    callEventHandlerRef.current = handleCallEvent;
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
      <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
        <Sidebar activeSection={activeSection} activeServerId={selectedServerId} profileLabel={currentUser.username.slice(0, 2).toUpperCase()} servers={servers} theme={preferences.theme} onSectionChange={setActiveSection} onSelectServer={setSelectedServerId} />
        <div className={styles.workspace}><SettingsPanel token={currentToken} user={currentUser} onUserChange={setUser} /></div>
      </div>
    );
  }

  return (
    <div className={`${styles.shell} ${styles[`theme${preferences.theme[0].toUpperCase()}${preferences.theme.slice(1)}`]} ${styles[`density${preferences.density[0].toUpperCase()}${preferences.density.slice(1)}`]}`}>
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
      />
      <div className={styles.workspace}>
        <RoomsList
          rooms={visibleRooms}
          selectedRoomId={selectedRoomId}
          loading={roomsLoading}
          searchValue={chatSearch}
          searchUsers={searchUsers}
          searchLoading={searchUsersLoading}
          roomPresence={preferences.presenceVisibility ? presenceByUser : {}}
          roomTyping={roomTypingLabels}
          showMessagePreview={preferences.messagePreviews}
          activeServer={selectedServer}
          onCreateGroup={() => { setNewChatMode("group"); setNewChatOpen(true); }}
          onCreateServer={() => { setNewChatMode("server"); setNewChatOpen(true); }}
          onSearchChange={setChatSearch}
          onOpenUser={(targetUser) => void handleOpenUserChat(targetUser)}
          onSelectRoom={(roomId) => void handleSelectChat(roomId)}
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
            socketStatus={socketStatus}
            threadMessageCount={threadMessages.length}
            timelineEntries={timelineEntries}
            timelineRef={timelineRef}
            typingLabel={typingLabel}
            voiceAudience={voiceAudience}
            voiceBanner={voiceBanner}
            onCancelReply={() => setReplyTarget(null)}
            onCloseThread={() => setActiveThreadRootId(null)}
            onJumpToLatest={() => timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" })}
            onLogout={() => { clearAuth(); navigate("/login"); }}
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
            onSendMessage={(payload) => handleSendMessage(payload, () => {
              timelineRef.current?.scrollTo({ top: timelineRef.current.scrollHeight, behavior: "smooth" });
            })}
            onThreadJumpToMessage={(messageId) => { setHighlightedMessageId(messageId); setActiveThreadRootId(null); }}
            onThreadReply={setReplyTarget}
            onToggleMute={() => setMuted((current) => !current)}
            onToggleThread={(messageId) => setActiveThreadRootId(messageId)}
            onToggleVoiceRoom={() => toggleVoiceRoom()}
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
          <RightPanel room={selectedRoom} user={selectedProfileUser} voiceLabel={voiceBanner} onCloseUser={() => setSelectedProfileUser(null)} />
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
      <div ref={audioHostRef} className={styles.hiddenAudioHost} />
      <div ref={liveKitVoice.audioHostRef} className={styles.hiddenAudioHost} />
    </div>
  );
}
