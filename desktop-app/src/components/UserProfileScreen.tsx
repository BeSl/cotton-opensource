import { motion } from "framer-motion";
import { ArrowLeft, MessageCircle, Phone, Bell, MoreHorizontal, Image, Music, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { Avatar } from "./Avatar";
import type { PresenceEntry, ProfileUser } from "../types/chat";
import type { UserProfileAttachmentItem } from "@cotton/chat-core/types";
import styles from "./UserProfileScreen.module.scss";

type Tab = "media" | "audio";

function formatLastSeen(value: string | null | undefined) {
  if (!value) return "Не в сети";
  return `Был(а) в сети ${new Date(value).toLocaleString([], {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function formatAudioMeta(item: UserProfileAttachmentItem) {
  const sizeMb = item.size_bytes > 0 ? `${(item.size_bytes / 1024 / 1024).toFixed(1)} MB` : null;
  const date = new Date(item.created_at).toLocaleDateString([], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return [sizeMb, date].filter(Boolean).join(" • ");
}

export function UserProfileScreen({
  user,
  presence,
  mediaItems,
  audioItems,
  isMediaLoading,
  onClose,
  onSendMessage,
  onStartCall,
}: {
  user: ProfileUser;
  presence: PresenceEntry | null;
  mediaItems: UserProfileAttachmentItem[];
  audioItems: UserProfileAttachmentItem[];
  isMediaLoading: boolean;
  onClose: () => void;
  onSendMessage?: () => void;
  onStartCall?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("media");
  const isOnline = presence?.state === "online";
  const statusLabel = isOnline ? "В сети" : formatLastSeen(presence?.lastSeenAt);
  const audioCountLabel = useMemo(() => `${audioItems.length}`, [audioItems.length]);
  const mediaCountLabel = useMemo(() => `${mediaItems.length}`, [mediaItems.length]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={styles.container}
    >
      <div className="flex h-14 items-center gap-4 px-4">
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-hover)]"
        >
          <ArrowLeft size={20} />
        </button>
      </div>

      <div className={styles.content}>
        <div className="relative flex flex-col items-center px-6 pb-6 pt-8">
          <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[var(--chat-surface-bg)] to-transparent" />
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200 }}
            className="relative z-10"
          >
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#8fb0ff]/30 to-[#7698ef]/10 blur-2xl" />
              <Avatar
                from="#50637d"
                to="#c7d4ea"
                size="h-32 w-32"
                imageUrl={user.avatarPreviewUrl || user.avatarUrl}
              />
              {isOnline && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute bottom-1 right-1 h-5 w-5 rounded-full border-4 border-[var(--window-bg)] bg-green-500"
                />
              )}
            </div>
          </motion.div>

          <motion.div
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="mt-5 text-center"
          >
            <h1 className="text-2xl font-bold text-[var(--text-strong)]">{user.displayName || user.username}</h1>
            <div className="mt-1 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
              <span className={`inline-block h-2 w-2 rounded-full ${isOnline ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" : "bg-slate-500"}`}></span>
              <span>{statusLabel}</span>
            </div>
            <div className="mt-1 text-sm text-[var(--text-muted)]">@{user.username}</div>
          </motion.div>
        </div>

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="grid grid-cols-4 gap-3 px-6 pb-6"
        >
          <motion.button
            type="button"
            onClick={onSendMessage}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="group relative flex flex-col items-center gap-2 rounded-2xl bg-[var(--chat-surface-bg)] p-4 transition-all hover:bg-gradient-to-br hover:from-[#8fb0ff]/10 hover:to-[#7698ef]/5 hover:shadow-lg hover:shadow-[#8fb0ff]/10"
          >
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-md group-hover:shadow-lg group-hover:shadow-[#8fb0ff]/20">
              <MessageCircle size={20} className="text-[var(--text-strong)]" />
            </div>
            <span className="text-xs text-[var(--text-muted)]">Написать</span>
          </motion.button>

          <motion.button
            type="button"
            onClick={onStartCall}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="group relative flex flex-col items-center gap-2 rounded-2xl bg-[var(--chat-surface-bg)] p-4 transition-all hover:bg-gradient-to-br hover:from-[#8fb0ff]/10 hover:to-[#7698ef]/5 hover:shadow-lg hover:shadow-[#8fb0ff]/10"
          >
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-md group-hover:shadow-lg group-hover:shadow-[#8fb0ff]/20">
              <Phone size={20} className="text-[var(--text-strong)]" />
            </div>
            <span className="text-xs text-[var(--text-muted)]">Позвонить</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="group relative flex flex-col items-center gap-2 rounded-2xl bg-[var(--chat-surface-bg)] p-4 transition-all hover:bg-gradient-to-br hover:from-[#8fb0ff]/10 hover:to-[#7698ef]/5 hover:shadow-lg hover:shadow-[#8fb0ff]/10"
          >
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-md group-hover:shadow-lg group-hover:shadow-[#8fb0ff]/20">
              <Bell size={20} className="text-[var(--text-strong)]" />
            </div>
            <span className="text-xs text-[var(--text-muted)]">Убрать звук</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="group relative flex flex-col items-center gap-2 rounded-2xl bg-[var(--chat-surface-bg)] p-4 transition-all hover:bg-gradient-to-br hover:from-[#8fb0ff]/10 hover:to-[#7698ef]/5 hover:shadow-lg hover:shadow-[#8fb0ff]/10"
          >
            <div className="grid h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-md group-hover:shadow-lg group-hover:shadow-[#8fb0ff]/20">
              <MoreHorizontal size={20} className="text-[var(--text-strong)]" />
            </div>
            <span className="text-xs text-[var(--text-muted)]">Ещё</span>
          </motion.button>
        </motion.div>

        {user.bio ? (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mx-6 mb-4 rounded-2xl border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)] p-4 shadow-md"
          >
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-soft)]">О себе</div>
            <div className="text-sm leading-relaxed text-[var(--text-strong)]">{user.bio}</div>
          </motion.div>
        ) : null}

        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.25 }}
          className="mx-6 mb-4"
        >
          <div className="relative flex gap-2 rounded-2xl bg-[var(--chat-surface-bg)] p-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("media")}
              className={`relative flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                activeTab === "media"
                  ? "bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] text-white shadow-lg shadow-[#8fb0ff]/25"
                  : "text-[var(--text-muted)] hover:text-[var(--text-strong)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              Медиа {mediaCountLabel}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("audio")}
              className={`relative flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                activeTab === "audio"
                  ? "bg-gradient-to-r from-[#8fb0ff] to-[#7698ef] text-white shadow-lg shadow-[#8fb0ff]/25"
                  : "text-[var(--text-muted)] hover:text-[var(--text-strong)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              Аудио {audioCountLabel}
            </button>
          </div>
        </motion.div>

        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="mx-6 mb-6"
        >
          {isMediaLoading ? (
            <div className="rounded-2xl bg-[var(--chat-surface-bg)] p-8 text-center text-sm text-[var(--text-muted)]">
              Загружаю вложения...
            </div>
          ) : null}

          {!isMediaLoading && activeTab === "media" ? (
            <div className="overflow-hidden rounded-2xl border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)]">
              {mediaItems.length > 0 ? (
                <div className="grid grid-cols-3 gap-0.5">
                  {mediaItems.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative aspect-square overflow-hidden bg-[var(--window-bg)] transition hover:opacity-90"
                    >
                      {item.kind === "video" ? (
                        <video src={item.url} className="h-full w-full object-cover" muted playsInline />
                      ) : (
                        <img src={item.url} alt={item.file_name} className="h-full w-full object-cover" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
                    </a>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 p-10">
                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff]/15 to-[#7698ef]/5 shadow-lg shadow-[#8fb0ff]/10">
                    <Image size={28} className="text-[var(--text-muted)]" />
                  </div>
                  <div className="text-sm text-[var(--text-muted)] text-center">Здесь будут фото и видео из ваших общих чатов</div>
                </div>
              )}
            </div>
          ) : null}

          {!isMediaLoading && activeTab === "audio" ? (
            <div className="overflow-hidden rounded-2xl border border-[var(--panel-border)] bg-gradient-to-br from-[var(--chat-surface-bg)] to-[var(--window-bg)]">
              {audioItems.length > 0 ? (
                <div>
                  {audioItems.map((item, idx) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      className="group border-b border-[var(--panel-border)] p-4 last:border-b-0 transition hover:bg-[var(--surface-hover)]"
                    >
                      <div className="flex items-center gap-4">
                        <motion.div
                          whileHover={{ scale: 1.1 }}
                          className="grid h-12 w-12 flex-shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff]/20 to-[#7698ef]/10 shadow-md group-hover:shadow-lg group-hover:shadow-[#8fb0ff]/20"
                        >
                          <Play size={18} className="translate-x-[1px] text-[var(--text-strong)]" />
                        </motion.div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-[var(--text-strong)]">
                            {item.file_name}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">{formatAudioMeta(item)}</div>
                        </div>
                      </div>
                      <audio className="mt-3 w-full" controls preload="none" src={item.url} />
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 p-10">
                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-[#8fb0ff]/15 to-[#7698ef]/5 shadow-lg shadow-[#8fb0ff]/10">
                    <Music size={28} className="text-[var(--text-muted)]" />
                  </div>
                  <div className="text-sm text-[var(--text-muted)] text-center">Здесь будут голосовые и аудиофайлы из ваших общих чатов</div>
                </div>
              )}
            </div>
          ) : null}
        </motion.div>
      </div>
    </motion.div>
  );
}
