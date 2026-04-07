import { motion } from "framer-motion";
import { useI18n } from "../i18n/useI18n";
import { Avatar } from "./Avatar";
import { ScenicImage } from "./ScenicImage";
import type { Message } from "../types/chat";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function MessageList({ messages }: { messages: Message[] }) {
  const { t } = useI18n();

  return (
    <div className="space-y-7 px-7 pb-6 pt-6">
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

            {entry.kind === "image" && entry.imageVariant ? (
              <div className="pt-4">
                <div className="h-[176px] w-[315px] overflow-hidden rounded-[24px] border border-[var(--panel-border)]">
                  <ScenicImage kind={entry.imageVariant} />
                </div>
              </div>
            ) : null}

            <div className="pt-2 text-[11px] text-[var(--text-soft)]">
              {entry.sentAt} · {t(`chat.${entry.status}`)}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
