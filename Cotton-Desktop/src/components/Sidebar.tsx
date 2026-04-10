import { motion } from "framer-motion";
import { MoreHorizontal, Pin, Plus, Search, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import type { ChatPreview, CurrentUser } from "../types/chat";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Sidebar({
  chats,
  selectedChatId,
  searchQuery,
  currentUser,
  onSearchChange,
  onSelectChat,
  onOpenProfile,
  onOpenChatProfile,
  onOpenNewRoom,
  onTogglePinned,
  onDeleteChat,
}: {
  chats: ChatPreview[];
  selectedChatId: string | null;
  searchQuery: string;
  currentUser: CurrentUser;
  onSearchChange: (value: string) => void;
  onSelectChat: (chatId: string) => void;
  onOpenProfile: () => void;
  onOpenChatProfile: (userId: string) => void;
  onOpenNewRoom: () => void;
  onTogglePinned: (chatId: string, pinned: boolean) => void;
  onDeleteChat: (chatId: string) => void;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [menuChatId, setMenuChatId] = useState<string | null>(null);
  const filteredChats = chats.filter((chat) =>
    `${chat.title} ${chat.subtitle}`.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  useEffect(() => {
    const handler = () => inputRef.current?.focus();
    window.addEventListener("cotton:focus-search", handler as EventListener);
    return () => window.removeEventListener("cotton:focus-search", handler as EventListener);
  }, []);

  useEffect(() => {
    const close = () => setMenuChatId(null);
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
    };
  }, []);

  return (
    <aside className="flex min-h-0 flex-col border-r border-[var(--panel-border)] bg-[var(--sidebar-bg)]">
      <div className="flex h-[68px] items-center justify-start border-b border-[var(--panel-border)] px-5">
        <button
          onClick={onOpenProfile}
          className="group flex items-center gap-2 rounded-full px-2 py-1.5 transition hover:bg-[var(--surface-hover)]"
        >
          <div className="relative">
            <Avatar
              from="#50637d"
              to="#c7d4ea"
              size="h-8 w-8"
              imageUrl={currentUser.avatarPreviewUrl || currentUser.avatarUrl}
            />
            <span className="absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full border-2 border-[var(--avatar-ring)] bg-[#8fb0ff] text-white">
              <Settings2 size={7} strokeWidth={2.6} />
            </span>
          </div>
          <div className="max-w-[88px] truncate text-[13px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-strong)]">
            {currentUser.displayName || currentUser.username}
          </div>
        </button>
      </div>

      <div className="px-5 pt-5">
        <label className="flex h-10 items-center gap-3 rounded-full bg-[var(--search-bg)] px-4 text-sm text-[var(--text-soft)]">
          <Search size={14} />
          <input
            ref={inputRef}
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("sidebar.searchChats")}
            className="w-full bg-transparent outline-none placeholder:text-[var(--text-soft)]"
          />
        </label>
        <button
          type="button"
          onClick={onOpenNewRoom}
          className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[var(--panel-border)] text-sm font-medium text-[var(--text-strong)] transition hover:bg-[var(--surface-hover)]"
        >
          <Plus size={14} />
          New chat
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1 px-4 pb-4 pt-4">
        {filteredChats.map((chat, index) => (
          <motion.div
            key={chat.id}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 + index * 0.02, duration: 0.22 }}
            className={cn(
              "group flex items-center gap-4 rounded-[22px] px-4 py-3 text-left transition",
              selectedChatId === chat.id ? "bg-[var(--active-chat-bg)]" : "hover:bg-[var(--surface-hover)]",
            )}
          >
            <button type="button" onClick={() => onOpenChatProfile(chat.contact.id)} className="relative">
              <Avatar from={chat.contact.avatarFrom} to={chat.contact.avatarTo} imageUrl={chat.contact.avatarUrl} />
              <span
                className={cn(
                  "absolute bottom-[2px] right-[2px] h-3.5 w-3.5 rounded-full border-2 border-[var(--avatar-ring)]",
                  chat.contact.accent === "online" ? "bg-[#41d89b]" : "bg-[#55b9ff]",
                )}
              />
            </button>

            <button type="button" onClick={() => onSelectChat(chat.id)} className="min-w-0 flex-1 text-left">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-[15px] font-medium text-[var(--text-strong)]">
                  {chat.title}
                </h3>
                {chat.isPinned ? <Pin size={10} className="text-[var(--text-soft)]" /> : null}
                {chat.contact.verified ? <ShieldCheck size={10} className="text-[#7ea1ff]" /> : null}
              </div>
              <p className="truncate pt-0.5 text-[12.5px] text-[var(--text-soft)]">
                {chat.subtitle}
              </p>
            </button>

            <div className="relative">
              {chat.unreadCount > 0 ? (
                <div className="min-w-6 rounded-full bg-[#8fb0ff] px-2 py-0.5 text-center text-[11px] font-semibold text-white">
                  {chat.unreadCount}
                </div>
              ) : null}
              {chat.hasActions ? (
                <>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setMenuChatId((current) => (current === chat.id ? null : chat.id));
                    }}
                    className="grid h-7 w-7 place-items-center rounded-full text-[var(--text-soft)] transition hover:bg-[var(--surface-raised)]"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                  {menuChatId === chat.id ? (
                    <div
                      className="absolute right-0 top-9 z-20 min-w-[170px] overflow-hidden rounded-[18px] border border-[rgba(255,255,255,0.12)] bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(255,255,255,0.04)),rgba(17,25,38,0.5)] p-1.5 shadow-[0_22px_54px_rgba(0,0,0,0.32)] backdrop-blur-[50px] saturate-[180%]"
                      style={{ WebkitBackdropFilter: 'blur(50px) saturate(180%)' }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onTogglePinned(chat.id, !(chat.isPinned ?? false));
                          setMenuChatId(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.08)]"
                      >
                        <Pin size={14} />
                        {chat.isPinned ? "Unpin chat" : "Pin chat"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteChat(chat.id);
                          setMenuChatId(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[14px] px-3 py-2.5 text-left text-sm text-[#f28a94] transition hover:bg-[rgba(232,106,118,0.08)]"
                      >
                        <Trash2 size={14} />
                        Delete chat
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </motion.div>
        ))}
      </div>
    </aside>
  );
}
