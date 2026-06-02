import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./NewChatModal.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { backend } from "../../services/backend";
import { XIcon } from "../../assets/icons";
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
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className={styles.modal}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.3 }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <motion.h2
            className={styles.title}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
          >
            Create workspace
          </motion.h2>
          <motion.button
            type="button"
            className={styles.close}
            onClick={onClose}
            whileHover={{ scale: 1.05, backgroundColor: "rgba(168, 85, 247, 0.1)" }}
            whileTap={{ scale: 0.95 }}
          >
            <XIcon width={18} height={18} />
          </motion.button>
        </div>

        <motion.div
          className={styles.modes}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <motion.button
            type="button"
            className={`${styles.mode} ${mode === "direct" ? styles.modeActive : ""}`}
            onClick={() => setMode("direct")}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            Direct chat
          </motion.button>
          <motion.button
            type="button"
            className={`${styles.mode} ${mode === "group" ? styles.modeActive : ""}`}
            onClick={() => setMode("group")}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            Group
          </motion.button>
          <motion.button
            type="button"
            className={`${styles.mode} ${mode === "server" ? styles.modeActive : ""}`}
            onClick={() => setMode("server")}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            Server
          </motion.button>
        </motion.div>

        <AnimatePresence mode="wait">
          {mode !== "server" && (
            <motion.div
              key="search"
              className={styles.section}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <motion.input
                className={styles.input}
                placeholder={mode === "direct" ? "Search people..." : "Search and add members..."}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                whileFocus={{ borderColor: "rgba(168, 85, 247, 0.3)" }}
              />

              {mode === "group" && selectedMembers.length > 0 ? (
                <motion.div
                  className={styles.chips}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  {selectedMembers.map((member) => (
                    <motion.button
                      key={member.id}
                      type="button"
                      className={styles.chip}
                      onClick={() => setSelectedMembers((current) => current.filter((entry) => entry.id !== member.id))}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      {getUserLabel(member)} ×
                    </motion.button>
                  ))}
                </motion.div>
              ) : null}

              <div className={styles.list}>
                {query.trim().length < 2 ? <div className={styles.empty}>Type at least 2 symbols to search users.</div> : null}
                {loading ? <div className={styles.empty}>Searching...</div> : null}
                {!loading && query.trim().length >= 2 && visibleResults.length === 0 ? <div className={styles.empty}>Nobody found.</div> : null}
                {!loading ? visibleResults.map((user) => (
                  <motion.button
                    key={user.id}
                    type="button"
                    className={styles.userRow}
                    onClick={() => mode === "direct" ? void handleCreateDirect(user) : setSelectedMembers((current) => [...current, user])}
                    whileHover={{ x: 4, backgroundColor: "rgba(168, 85, 247, 0.08)" }}
                    whileTap={{ scale: 0.98 }}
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
                  </motion.button>
                )) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {mode !== "direct" && (
            <motion.div
              key="form"
              className={styles.section}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <motion.input
                className={styles.input}
                placeholder={mode === "server" ? "Server name" : "Group name"}
                value={chatName}
                onChange={(event) => setChatName(event.target.value)}
                whileFocus={{ borderColor: "rgba(168, 85, 247, 0.3)" }}
              />
              <motion.textarea
                className={styles.textarea}
                placeholder={mode === "server" ? "Server description" : "Topic (optional)"}
                value={chatTopic}
                onChange={(event) => setChatTopic(event.target.value)}
                whileFocus={{ borderColor: "rgba(168, 85, 247, 0.3)" }}
              />
              <motion.input
                className={styles.input}
                placeholder="Icon URL (optional)"
                value={iconUrl}
                onChange={(event) => setIconUrl(event.target.value)}
                whileFocus={{ borderColor: "rgba(168, 85, 247, 0.3)" }}
              />
              <motion.button
                type="button"
                className={styles.primary}
                disabled={loading}
                onClick={() => void handleCreateGroup()}
                whileHover={!loading ? { scale: 1.02, y: -2 } : {}}
                whileTap={!loading ? { scale: 0.98 } : {}}
              >
                {loading ? "Creating..." : mode === "server" ? "Create server" : `Create group${selectedMembers.length ? ` (${selectedMembers.length + 1})` : ""}`}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {status ? (
            <motion.div
              className={styles.status}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {status}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}