import { useEffect, useMemo, useState } from "react";
import styles from "./NewChatModal.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { backend } from "../../services/backend";
import type { Room, User } from "../../types/models";
import { resolveMediaUrl } from "../../utils/media";

interface NewChatModalProps {
  token: string;
  open: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
  initialMode?: "direct" | "group" | "server";
}

type Mode = "direct" | "group" | "server";

function getUserLabel(user: User) {
  return user.display_name || user.username;
}

function ensureRoomShape(room: Room): Room {
  return {
    ...room,
    unread_count: room.unread_count ?? 0,
    last_message: room.last_message ?? null,
    direct_user: room.direct_user ?? null,
    participants: room.participants ?? [],
  };
}

export function NewChatModal({ token, open, onClose, onCreated, initialMode = "direct" }: NewChatModalProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<User[]>([]);
  const [chatName, setChatName] = useState("");
  const [chatTopic, setChatTopic] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!open || query.trim().length < 2 || mode === "server") {
      setResults([]);
      return;
    }

    let cancelled = false;
    async function searchUsers() {
      setLoading(true);
      try {
        const users = await backend.getUsers(token, query);
        if (!cancelled) setResults(users);
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "Failed to search users");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void searchUsers();
    return () => {
      cancelled = true;
    };
  }, [mode, open, query, token]);

  useEffect(() => {
    if (!open) {
      setMode(initialMode);
      setQuery("");
      setResults([]);
      setSelectedMembers([]);
      setChatName("");
      setChatTopic("");
      setIconUrl("");
      setStatus(null);
      setLoading(false);
    }
  }, [initialMode, open]);

  const visibleResults = useMemo(
    () => results.filter((user) => !selectedMembers.some((member) => member.id === user.id)),
    [results, selectedMembers],
  );

  async function handleCreateGroup() {
    if (!chatName.trim()) {
      setStatus(mode === "server" ? "Server name is required" : "Group name is required");
      return;
    }

    setLoading(true);
    setStatus(null);
    try {
      const idempotencyKey = `room:create:${mode}:${crypto.randomUUID()}`;
      const room = await backend.createRoom(token, {
        name: chatName.trim(),
        topic: chatTopic.trim(),
        is_direct: false,
        member_ids: selectedMembers.map((user) => user.id),
        room_kind: mode === "server" ? "server" : "group",
        icon_url: iconUrl.trim() || undefined,
      }, { idempotencyKey });
      onCreated(ensureRoomShape(room));
      onClose();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `Failed to create ${mode}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateDirect(user: User) {
    setLoading(true);
    setStatus(null);
    try {
      const room = await backend.createDirectRoom(token, user.id, {
        idempotencyKey: `room:direct:${user.id}:${crypto.randomUUID()}`,
      });
      onCreated(ensureRoomShape(room));
      onClose();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create dialog");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Create workspace</h2>
          <button type="button" className={styles.close} onClick={onClose}>Close</button>
        </div>
        <div className={styles.modes}>
          <button type="button" className={`${styles.mode} ${mode === "direct" ? styles.modeActive : ""}`} onClick={() => setMode("direct")}>Direct chat</button>
          <button type="button" className={`${styles.mode} ${mode === "group" ? styles.modeActive : ""}`} onClick={() => setMode("group")}>Group</button>
          <button type="button" className={`${styles.mode} ${mode === "server" ? styles.modeActive : ""}`} onClick={() => setMode("server")}>Server</button>
        </div>
        {mode !== "server" ? (
          <div className={styles.section}>
            <input className={styles.input} placeholder={mode === "direct" ? "Search people" : "Search and add members"} value={query} onChange={(event) => setQuery(event.target.value)} />
            {mode === "group" && selectedMembers.length > 0 ? (
              <div className={styles.chips}>
                {selectedMembers.map((member) => (
                  <button key={member.id} type="button" className={styles.chip} onClick={() => setSelectedMembers((current) => current.filter((entry) => entry.id !== member.id))}>
                    {getUserLabel(member)} ×
                  </button>
                ))}
              </div>
            ) : null}
            <div className={styles.list}>
              {query.trim().length < 2 ? <div className={styles.empty}>Type at least 2 symbols to search users.</div> : null}
              {loading ? <div className={styles.empty}>Searching...</div> : null}
              {!loading && query.trim().length >= 2 && visibleResults.length === 0 ? <div className={styles.empty}>Nobody found.</div> : null}
              {!loading ? visibleResults.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className={styles.userRow}
                  onClick={() => mode === "direct" ? void handleCreateDirect(user) : setSelectedMembers((current) => [...current, user])}
                >
                  <div className={styles.userAvatar}>
                    <SafeImage
                      className={styles.userAvatarImage}
                      src={resolveMediaUrl(user.avatar_url) ?? undefined}
                      alt={getUserLabel(user)}
                      fallback={getUserLabel(user).slice(0, 2).toUpperCase()}
                    />
                  </div>
                  <div className={styles.userBody}>
                    <div className={styles.userName}>{getUserLabel(user)}</div>
                    <div className={styles.userMeta}>@{user.username}</div>
                  </div>
                </button>
              )) : null}
            </div>
          </div>
        ) : null}
        {mode !== "direct" ? (
          <div className={styles.section}>
            <input className={styles.input} placeholder={mode === "server" ? "Server name" : "Group name"} value={chatName} onChange={(event) => setChatName(event.target.value)} />
            <textarea className={styles.textarea} placeholder={mode === "server" ? "Server description" : "Topic (optional)"} value={chatTopic} onChange={(event) => setChatTopic(event.target.value)} />
            <input className={styles.input} placeholder="Icon URL (optional)" value={iconUrl} onChange={(event) => setIconUrl(event.target.value)} />
            <button type="button" className={styles.primary} disabled={loading} onClick={() => void handleCreateGroup()}>
              {loading ? "Creating..." : mode === "server" ? "Create server" : `Create group${selectedMembers.length ? ` (${selectedMembers.length + 1})` : ""}`}
            </button>
          </div>
        ) : null}
        {status ? <div className={styles.status}>{status}</div> : null}
      </div>
    </div>
  );
}
