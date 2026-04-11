import { Search, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { tauriBackend } from "../services/tauriBackend";
import type { BackendRoomSummary, BackendUser } from "../types/chat";

function userLabel(user: BackendUser) {
  return user.display_name || user.username;
}

export function RoomEditModal({
  open,
  token,
  room,
  onClose,
  onSave,
  onAddMembers,
}: {
  open: boolean;
  token: string;
  room: BackendRoomSummary | null;
  onClose: () => void;
  onSave: (payload: { name: string; topic: string }) => Promise<void>;
  onAddMembers: (memberIds: string[]) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BackendUser[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<BackendUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !room) return;
    setName(room.name);
    setTopic(room.topic ?? "");
    setQuery("");
    setResults([]);
    setSelectedUsers([]);
    setLoading(false);
    setStatus(null);
  }, [open, room]);

  useEffect(() => {
    if (!open || !room || query.trim().length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const existingIds = new Set(room.participants.map((member) => member.id));
        const users = await tauriBackend.getUsers(token, query);
        if (!cancelled) {
          setResults(users.filter((user) => !existingIds.has(user.id)));
          setStatus(null);
        }
      } catch (error) {
        if (!cancelled) {
          setStatus(error instanceof Error ? error.message : "Failed to search users");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, query, room, token]);

  const visibleResults = useMemo(
    () => results.filter((user) => !selectedUsers.some((entry) => entry.id === user.id)),
    [results, selectedUsers],
  );

  if (!open || !room) return null;

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-slate-950/30 px-6" onClick={onClose}>
      <div
        className="w-full max-w-[560px] rounded-[28px] border border-[var(--panel-border)] bg-[var(--window-bg)] p-6 shadow-[0_32px_80px_rgba(15,23,36,0.2)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold text-[var(--text-strong)]">Edit room</div>
            <div className="pt-1 text-sm text-[var(--text-muted)]">Update room details and add members.</div>
          </div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="mt-5 grid gap-3">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Room name"
            className="h-12 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-strong)] outline-none"
          />
          <textarea
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Topic"
            rows={3}
            className="rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 py-3 text-sm text-[var(--text-strong)] outline-none"
          />
          <button
            type="button"
            onClick={() =>
              void onSave({ name, topic }).catch((error: unknown) => {
                setStatus(error instanceof Error ? error.message : "Failed to update room");
              })
            }
            className="inline-flex h-12 items-center justify-center rounded-2xl bg-[#8fb0ff] px-4 text-sm font-semibold text-white transition hover:bg-[#7ea2f8]"
          >
            Save changes
          </button>
        </div>

        <div className="mt-5 rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-4">
          <div className="pb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-soft)]">Members</div>
          <div className="flex flex-wrap gap-2">
            {room.participants.map((member) => (
              <div key={member.id} className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)]">
                {member.display_name || member.username}
              </div>
            ))}
            {selectedUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => setSelectedUsers((current) => current.filter((entry) => entry.id !== user.id))}
                className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
              >
                {userLabel(user)} x
              </button>
            ))}
          </div>

          <label className="mt-4 flex h-11 items-center gap-3 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-soft)]">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search people to add"
              className="w-full bg-transparent outline-none placeholder:text-[var(--text-soft)]"
            />
          </label>

          <div className="mt-3 max-h-[180px] overflow-auto rounded-[20px] border border-[var(--panel-border)]">
            {query.trim().length < 2 ? <div className="px-4 py-5 text-sm text-[var(--text-muted)]">Type at least 2 characters to search.</div> : null}
            {loading ? <div className="px-4 py-5 text-sm text-[var(--text-muted)]">Searching...</div> : null}
            {!loading && query.trim().length >= 2 && visibleResults.length === 0 ? (
              <div className="px-4 py-5 text-sm text-[var(--text-muted)]">Nobody to add.</div>
            ) : null}
            {!loading &&
              visibleResults.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => setSelectedUsers((current) => [...current, user])}
                  className="flex w-full items-center gap-3 border-b border-[var(--panel-border)] px-4 py-3 text-left transition last:border-b-0 hover:bg-[var(--surface-hover)]"
                >
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-[linear-gradient(135deg,#60768a_0%,#d6b28e_100%)] text-sm font-semibold text-white">
                    {userLabel(user).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--text-strong)]">{userLabel(user)}</div>
                    <div className="truncate text-xs text-[var(--text-muted)]">@{user.username}</div>
                  </div>
                </button>
              ))}
          </div>

          <button
            type="button"
            disabled={selectedUsers.length === 0}
            onClick={() =>
              void onAddMembers(selectedUsers.map((user) => user.id)).catch((error: unknown) => {
                setStatus(error instanceof Error ? error.message : "Failed to add members");
              })
            }
            className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--panel-border)] px-4 text-sm font-semibold text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)] disabled:opacity-60"
          >
            <UserPlus size={16} />
            Add members
          </button>
        </div>

        {status ? <div className="mt-4 text-sm text-[var(--text-muted)]">{status}</div> : null}
      </div>
    </div>
  );
}
