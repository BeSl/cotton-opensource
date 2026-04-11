import { useEffect, useMemo, useState } from "react";
import styles from "./NewChatModal.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { backend } from "../../services/backend";
import type { Room, User } from "../../types/models";
import { resolveMediaUrl } from "../../utils/media";

interface EditChatModalProps {
  token: string;
  room: Room | null;
  open: boolean;
  onClose: () => void;
  onUpdated: (room: Room) => void;
}

export function EditChatModal({ token, room, open, onClose, onUpdated }: EditChatModalProps) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<User[]>([]);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !room) return;
    setName(room.name);
    setTopic(room.topic ?? "");
    setQuery("");
    setResults([]);
    setSelectedMembers([]);
    setStatus(null);
    setSaving(false);
    setAdding(false);
  }, [open, room]);

  useEffect(() => {
    if (!open || !room || query.trim().length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    async function searchUsers() {
      setAdding(true);
      try {
        const users = await backend.getUsers(token, query);
        if (!cancelled) setResults(users);
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "Failed to search users");
      } finally {
        if (!cancelled) setAdding(false);
      }
    }

    void searchUsers();
    return () => {
      cancelled = true;
    };
  }, [open, query, room, token]);

  const existingMemberIds = useMemo(() => new Set(room?.participants.map((participant) => participant.id) ?? []), [room]);
  const visibleResults = useMemo(
    () =>
      results.filter(
        (user) => !existingMemberIds.has(user.id) && !selectedMembers.some((member) => member.id === user.id),
      ),
    [existingMemberIds, results, selectedMembers],
  );

  if (!open || !room) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(event) => event.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Edit group</h2>
          <button type="button" className={styles.close} onClick={onClose}>Close</button>
        </div>
        <div className={styles.section}>
          <input className={styles.input} value={name} onChange={(event) => setName(event.target.value)} placeholder="Group name" />
          <textarea className={styles.textarea} value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Topic" />
          <button
            type="button"
            className={styles.primary}
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              setStatus(null);
              try {
                const updated = await backend.updateRoom(
                  token,
                  room.id,
                  { name: name.trim(), topic: topic.trim() || "" },
                  { idempotencyKey: `room:update:${room.id}:${crypto.randomUUID()}` },
                );
                onUpdated(updated);
                onClose();
              } catch (error) {
                setStatus(error instanceof Error ? error.message : "Failed to update group");
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
          <input className={styles.input} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search people to add" />
          <div className={styles.chips}>
            {room.participants.map((member) => (
              <div key={member.id} className={styles.chip}>{member.display_name || member.username}</div>
            ))}
            {selectedMembers.map((member) => (
              <button
                key={member.id}
                type="button"
                className={styles.chip}
                onClick={() => setSelectedMembers((current) => current.filter((entry) => entry.id !== member.id))}
              >
                {member.display_name || member.username} x
              </button>
            ))}
          </div>
          <div className={styles.list}>
            {query.trim().length < 2 ? <div className={styles.empty}>Type at least 2 symbols to search users.</div> : null}
            {adding ? <div className={styles.empty}>Searching...</div> : null}
            {!adding && query.trim().length >= 2 && visibleResults.length === 0 ? <div className={styles.empty}>Nobody to add.</div> : null}
            {!adding ? visibleResults.map((user) => (
              <button
                key={user.id}
                type="button"
                className={styles.userRow}
                onClick={() => setSelectedMembers((current) => [...current, user])}
              >
                <div className={styles.userAvatar}>
                  <SafeImage
                    className={styles.userAvatarImage}
                    src={resolveMediaUrl(user.avatar_url) ?? undefined}
                    alt={user.username}
                    fallback={(user.display_name || user.username).slice(0, 2).toUpperCase()}
                  />
                </div>
                <div className={styles.userBody}>
                  <div className={styles.userName}>{user.display_name || user.username}</div>
                  <div className={styles.userMeta}>@{user.username}</div>
                </div>
              </button>
            )) : null}
          </div>
          <button
            type="button"
            className={styles.primary}
            disabled={saving || selectedMembers.length === 0}
            onClick={async () => {
              setSaving(true);
              setStatus(null);
              try {
                const updated = await backend.addRoomMembers(
                  token,
                  room.id,
                  selectedMembers.map((member) => member.id),
                  { idempotencyKey: `room:add-members:${room.id}:${crypto.randomUUID()}` },
                );
                onUpdated(updated);
                setSelectedMembers([]);
                setQuery("");
                setResults([]);
                setStatus("Members added");
              } catch (error) {
                setStatus(error instanceof Error ? error.message : "Failed to add members");
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Updating..." : `Add members${selectedMembers.length ? ` (${selectedMembers.length})` : ""}`}
          </button>
          {status ? <div className={styles.status}>{status}</div> : null}
        </div>
      </div>
    </div>
  );
}
