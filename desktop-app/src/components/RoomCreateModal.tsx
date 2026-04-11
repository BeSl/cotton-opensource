import { Plus, Search, UserPlus, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { tauriBackend } from "../services/tauriBackend";
import type { BackendUser } from "../types/chat";

function userLabel(user: BackendUser) {
  return user.display_name || user.username;
}

export function RoomCreateModal({
  open,
  token,
  currentUserId,
  onClose,
  onCreateDirect,
  onCreateGroup,
  onCreateServer,
}: {
  open: boolean;
  token: string;
  currentUserId: string;
  onClose: () => void;
  onCreateDirect: (userId: string) => Promise<void>;
  onCreateGroup: (payload: { name: string; topic: string; memberIds: string[]; iconUrl?: string | null }) => Promise<void>;
  onCreateServer: (payload: { name: string; topic: string; memberIds: string[]; iconUrl?: string | null }) => Promise<void>;
}) {
  const [mode, setMode] = useState<"direct" | "group" | "server">("direct");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BackendUser[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<BackendUser[]>([]);
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setMode("direct");
      setQuery("");
      setResults([]);
      setSelectedUsers([]);
      setName("");
      setTopic("");
      setIconUrl("");
      setLoading(false);
      setIsSubmitting(false);
      setStatus(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const users = await tauriBackend.getUsers(token, query);
        if (!cancelled) {
          setResults(users.filter((user) => user.id !== currentUserId));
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
  }, [currentUserId, open, query, token]);

  const visibleResults = useMemo(
    () => results.filter((user) => !selectedUsers.some((entry) => entry.id === user.id)),
    [results, selectedUsers],
  );

  async function handleCreateDirect(userId: string) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStatus("Opening chat...");
    try {
      await onCreateDirect(userId);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create direct chat");
      setIsSubmitting(false);
    }
  }

  async function handleCreateGroup() {
    if (isSubmitting || !name.trim()) return;
    setIsSubmitting(true);
    setStatus("Creating group...");
    try {
      await onCreateGroup({ name, topic, memberIds: selectedUsers.map((user) => user.id), iconUrl });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create group");
      setIsSubmitting(false);
    }
  }

  async function handleCreateServer() {
    if (isSubmitting || !name.trim()) return;
    setIsSubmitting(true);
    setStatus("Creating server...");
    try {
      await onCreateServer({ name, topic, memberIds: selectedUsers.map((user) => user.id), iconUrl });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Failed to create server");
      setIsSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[rgba(6,10,18,0.15)] px-6 backdrop-blur-[16px]" onClick={isSubmitting ? undefined : onClose}>
      <div
        className="w-full max-w-[560px] rounded-[28px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.3)] backdrop-blur-[20px] saturate-[180%]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-semibold text-[var(--text-strong)]">Start a conversation</div>
            <div className="pt-1 text-sm text-[var(--text-muted)]">Create a direct chat, group, or server with channels.</div>
          </div>
          <button type="button" disabled={isSubmitting} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full transition hover:bg-[var(--surface-hover)] disabled:opacity-50">
            <X size={16} />
          </button>
        </div>

        <div className="mt-5 inline-flex rounded-full bg-[var(--search-bg)] p-1">
          <button
            type="button"
            onClick={() => setMode("direct")}
            disabled={isSubmitting}
            className={`rounded-full px-4 py-2 text-sm font-medium ${mode === "direct" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            <span className="inline-flex items-center gap-2"><UserPlus size={14} /> Direct</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("group")}
            disabled={isSubmitting}
            className={`rounded-full px-4 py-2 text-sm font-medium ${mode === "group" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            <span className="inline-flex items-center gap-2"><Users size={14} /> Group</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("server")}
            disabled={isSubmitting}
            className={`rounded-full px-4 py-2 text-sm font-medium ${mode === "server" ? "bg-[var(--window-bg)] text-[var(--text-strong)]" : "text-[var(--text-muted)]"}`}
          >
            <span className="inline-flex items-center gap-2"><Plus size={14} /> Server</span>
          </button>
        </div>

        <div className="mt-5 rounded-[24px] border border-[var(--panel-border)] bg-[var(--chat-surface-bg)] p-4">
          <label className="flex h-11 items-center gap-3 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-soft)]">
            <Search size={14} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              disabled={isSubmitting}
              placeholder={mode === "direct" ? "Search people" : "Search and add members"}
              className="w-full bg-transparent outline-none placeholder:text-[var(--text-soft)]"
            />
          </label>

          {mode !== "direct" && selectedUsers.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setSelectedUsers((current) => current.filter((entry) => entry.id !== user.id))}
                  className="rounded-full border border-[var(--panel-border)] px-3 py-1.5 text-xs text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
                >
                  {userLabel(user)} x
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-3 max-h-[220px] overflow-auto rounded-[20px] border border-[var(--panel-border)]">
            {query.trim().length < 2 ? <div className="px-4 py-5 text-sm text-[var(--text-muted)]">Type at least 2 characters to search.</div> : null}
            {loading ? <div className="px-4 py-5 text-sm text-[var(--text-muted)]">Searching...</div> : null}
            {!loading && query.trim().length >= 2 && visibleResults.length === 0 ? (
              <div className="px-4 py-5 text-sm text-[var(--text-muted)]">No users found.</div>
            ) : null}
            {!loading &&
              visibleResults.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (mode === "direct") {
                      void handleCreateDirect(user.id);
                      return;
                    }
                    setSelectedUsers((current) => [...current, user]);
                  }}
                  className="flex w-full items-center gap-3 border-b border-[var(--panel-border)] px-4 py-3 text-left transition last:border-b-0 hover:bg-[var(--surface-hover)] disabled:opacity-60"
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
        </div>

        {mode !== "direct" ? (
          <div className="mt-4 grid gap-3">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={isSubmitting}
              placeholder={mode === "server" ? "Server name" : "Group name"}
              className="h-12 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-strong)] outline-none"
            />
            <textarea
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              disabled={isSubmitting}
              placeholder={mode === "server" ? "Server description" : "Topic"}
              rows={3}
              className="rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 py-3 text-sm text-[var(--text-strong)] outline-none"
            />
            <input
              value={iconUrl}
              onChange={(event) => setIconUrl(event.target.value)}
              disabled={isSubmitting}
              placeholder="Icon URL (optional)"
              className="h-12 rounded-2xl border border-[var(--panel-border)] bg-[var(--search-bg)] px-4 text-sm text-[var(--text-strong)] outline-none"
            />
            <button
              type="button"
              disabled={loading || isSubmitting || !name.trim()}
              onClick={() => void (mode === "server" ? handleCreateServer() : handleCreateGroup())}
              className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#8fb0ff] px-4 text-sm font-semibold text-white transition hover:bg-[#7ea2f8] disabled:opacity-60"
            >
              <Plus size={16} />
              {isSubmitting ? (mode === "server" ? "Opening server..." : "Opening group...") : mode === "server" ? "Create server" : "Create group"}
            </button>
          </div>
        ) : null}

        {status ? <div className="mt-4 text-sm text-[#e86a76]">{status}</div> : null}
      </div>
    </div>
  );
}
