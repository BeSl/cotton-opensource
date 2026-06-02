import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./NewChatModal.module.scss";
import { backend } from "../../services/backend";
import { XIcon, VolumeIcon } from "../../assets/icons";
import type { Room } from "../../types/models";

interface CreateChannelModalProps {
  token: string;
  serverId: string;
  open: boolean;
  onClose: () => void;
  onCreated: (room: Room) => void;
}

export function CreateChannelModal({ token, serverId, open, onClose, onCreated }: CreateChannelModalProps) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [kind, setKind] = useState<"server_text" | "server_voice">("server_text");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (!open) return null;

  async function handleCreate() {
    if (!name.trim()) {
      setStatus("Channel name is required");
      return;
    }
    setLoading(true);
    setStatus(null);
    try {
      const channel = await backend.createRoom(token, {
        name: name.trim(),
        topic: topic.trim(),
        is_direct: false,
        room_kind: kind,
        server_id: serverId,
      }, { idempotencyKey: `channel:create:${serverId}:${crypto.randomUUID()}` });
      onCreated({ ...channel, unread_count: 0, last_message: null, direct_user: null, participants: [] });
      onClose();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create channel");
    } finally {
      setLoading(false);
    }
  }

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
          <h2 className={styles.title}>Create channel</h2>
          <button type="button" className={styles.close} onClick={onClose}>
            <XIcon width={18} height={18} />
          </button>
        </div>
        <div className={styles.section}>
          <div className={styles.modes}>
            <button
              type="button"
              className={`${styles.mode} ${kind === "server_text" ? styles.modeActive : ""}`}
              onClick={() => setKind("server_text")}
            >
              Text
            </button>
            <button
              type="button"
              className={`${styles.mode} ${kind === "server_voice" ? styles.modeActive : ""}`}
              onClick={() => setKind("server_voice")}
            >
              <VolumeIcon width={14} height={14} />
              Voice
            </button>
          </div>
          <input
            className={styles.input}
            placeholder={kind === "server_text" ? "channel-name" : "voice-channel"}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <textarea
            className={styles.textarea}
            placeholder="Topic (optional)"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          />
          <button
            type="button"
            className={styles.primary}
            disabled={loading}
            onClick={() => void handleCreate()}
          >
            {loading ? "Creating..." : `Create ${kind === "server_text" ? "text" : "voice"} channel`}
          </button>
        </div>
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
