import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import { ScenicImage } from "./ScenicImage";
import type { Message } from "../types/chat";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function MessageList({
  messages,
  topInsetClassName = "pt-6",
  bottomInsetClassName = "pb-6",
}: {
  messages: Message[];
  topInsetClassName?: string;
  bottomInsetClassName?: string;
}) {
  const { t } = useI18n();
  const imageEntries = useMemo(
    () =>
      messages
        .filter((entry) => entry.kind === "image" && Boolean(entry.mediaUrl))
        .map((entry) => ({
          id: entry.id,
          src: entry.mediaUrl ?? "",
          alt: entry.fileName ?? "image attachment",
        })),
    [messages],
  );
  const [expandedImageIndex, setExpandedImageIndex] = useState<number | null>(null);

  useEffect(() => {
    if (expandedImageIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpandedImageIndex(null);
      } else if (event.key === "ArrowLeft") {
        setExpandedImageIndex((current) => {
          if (current === null) return current;
          return (current - 1 + imageEntries.length) % imageEntries.length;
        });
      } else if (event.key === "ArrowRight") {
        setExpandedImageIndex((current) => {
          if (current === null) return current;
          return (current + 1) % imageEntries.length;
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expandedImageIndex, imageEntries.length]);

  return (
    <>
      <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto">
        <div className={cn("space-y-7 px-7", topInsetClassName, bottomInsetClassName)}>
        {messages.map((entry, index) => (
          <motion.div
            key={entry.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 + index * 0.03, duration: 0.22 }}
            className={cn("flex gap-4", entry.author === "me" && "justify-end")}
          >
            {entry.author === "contact" ? <Avatar from="#6b4b37" to="#dbad91" size="h-11 w-11" /> : null}

            <div className={cn("max-w-[72%]", entry.author === "me" && "flex flex-col items-end")}>
              {entry.author === "contact" ? (
                <div className="pb-1 pl-2 text-[12px] font-semibold lowercase tracking-[0.12em] text-[var(--text-soft)]">
                  {entry.senderName}
                </div>
              ) : null}

              {entry.text ? (
                <div
                  className={cn(
                    "rounded-[20px] px-5 py-3 text-[15px] font-medium leading-7",
                    entry.author === "contact"
                      ? "rounded-tl-[10px] bg-[var(--bubble-left)] text-[var(--text-strong)]"
                      : "rounded-tr-[10px] bg-[var(--bubble-right)] text-[var(--text-strong)]",
                  )}
                >
                  {entry.text}
                </div>
              ) : null}

              {entry.kind === "image" && entry.mediaUrl ? (
                <div className="pt-4">
                  <button
                    type="button"
                    className="overflow-hidden rounded-[24px] border border-[var(--panel-border)]"
                    onClick={() => {
                      const imageIndex = imageEntries.findIndex((image) => image.id === entry.id);
                      setExpandedImageIndex(imageIndex >= 0 ? imageIndex : null);
                    }}
                  >
                    <img
                      src={entry.mediaUrl}
                      alt={entry.fileName ?? "image attachment"}
                      className="h-auto max-h-[280px] w-[315px] object-cover transition hover:scale-[1.01]"
                    />
                  </button>
                </div>
              ) : null}

              {entry.kind === "image" && !entry.mediaUrl && entry.imageVariant ? (
                <div className="pt-4">
                  <div className="h-[176px] w-[315px] overflow-hidden rounded-[24px] border border-[var(--panel-border)]">
                    <ScenicImage kind={entry.imageVariant} />
                  </div>
                </div>
              ) : null}

              {entry.kind === "video" && entry.mediaUrl ? (
                <div className="pt-4">
                  <video
                    src={entry.mediaUrl}
                    controls
                    className="h-auto max-h-[280px] w-[315px] rounded-[24px] border border-[var(--panel-border)]"
                  />
                </div>
              ) : null}

              {(entry.kind === "audio" || entry.kind === "voice_note") && entry.mediaUrl ? (
                <div className="pt-4">
                  <audio src={entry.mediaUrl} controls className="w-[315px] max-w-full" />
                </div>
              ) : null}

              {entry.kind === "file" && entry.mediaUrl ? (
                <div className="pt-4">
                  <a
                    href={entry.mediaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-[315px] max-w-full items-center justify-between rounded-[22px] border border-[var(--panel-border)] bg-[var(--window-bg)] px-4 py-3 text-[13px] text-[var(--text-strong)]"
                  >
                    <span className="truncate">{entry.fileName ?? "attachment"}</span>
                    <span className="text-[var(--text-soft)]">
                      {entry.sizeBytes ? `${Math.max(1, Math.round(entry.sizeBytes / 1024))} KB` : "Open"}
                    </span>
                  </a>
                </div>
              ) : null}

              <div className="pt-2 text-[11px] text-[var(--text-soft)]">
                {entry.sentAt} · {t(`chat.${entry.status}`)}
              </div>
            </div>
          </motion.div>
        ))}
        </div>
      </div>
      <AnimatePresence>
        {expandedImageIndex !== null && imageEntries[expandedImageIndex] ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(4,8,15,0.82)] p-8 backdrop-blur-md"
            onClick={() => setExpandedImageIndex(null)}
          >
            <button
              type="button"
              className="absolute right-6 top-6 grid h-11 w-11 place-items-center rounded-full bg-white/8 text-white transition hover:bg-white/12"
              onClick={(event) => {
                event.stopPropagation();
                setExpandedImageIndex(null);
              }}
              aria-label="Close image viewer"
            >
              <X size={20} />
            </button>
            {imageEntries.length > 1 ? (
              <button
                type="button"
                className="absolute left-6 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/8 text-white transition hover:bg-white/12"
                onClick={(event) => {
                  event.stopPropagation();
                  setExpandedImageIndex((current) => {
                    if (current === null) return current;
                    return (current - 1 + imageEntries.length) % imageEntries.length;
                  });
                }}
                aria-label="Previous image"
              >
                <ChevronLeft size={22} />
              </button>
            ) : null}
            <motion.img
              key={imageEntries[expandedImageIndex].id}
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              src={imageEntries[expandedImageIndex].src}
              alt={imageEntries[expandedImageIndex].alt}
              className="max-h-[88vh] max-w-[88vw] rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.4)]"
              onClick={(event) => event.stopPropagation()}
            />
            {imageEntries.length > 1 ? (
              <button
                type="button"
                className="absolute right-6 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/8 text-white transition hover:bg-white/12"
                onClick={(event) => {
                  event.stopPropagation();
                  setExpandedImageIndex((current) => {
                    if (current === null) return current;
                    return (current + 1) % imageEntries.length;
                  });
                }}
                aria-label="Next image"
              >
                <ChevronRight size={22} />
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
