import { motion, AnimatePresence } from "framer-motion";
import { Bell, Check, MessageSquareReply, Phone, Sparkles, X } from "lucide-react";
import type { AppNotification } from "../store/types";

const ICONS: Record<AppNotification["kind"], typeof Bell> = {
  message: Bell,
  call: Phone,
  system: Bell,
  network: Bell,
};

const STYLES: Record<AppNotification["kind"], { accent: string; glow: string; pill: string }> = {
  message: {
    accent: "from-[#8fb0ff] to-[#7698ef]",
    glow: "shadow-[0_18px_48px_rgba(143,176,255,0.14)]",
    pill: "bg-[#8fb0ff]/12 text-[#8fb0ff]",
  },
  call: {
    accent: "from-[#f28e6b] to-[#f15f5f]",
    glow: "shadow-[0_18px_48px_rgba(241,95,95,0.12)]",
    pill: "bg-[#f15f5f]/12 text-[#f15f5f]",
  },
  system: {
    accent: "from-[#68d4c2] to-[#52b69a]",
    glow: "shadow-[0_18px_48px_rgba(82,182,154,0.12)]",
    pill: "bg-[#52b69a]/12 text-[#52b69a]",
  },
  network: {
    accent: "from-[#f3b46f] to-[#df8f3c]",
    glow: "shadow-[0_18px_48px_rgba(223,143,60,0.12)]",
    pill: "bg-[#df8f3c]/12 text-[#df8f3c]",
  },
};

export function NotificationCenter({
  isOpen,
  notifications,
  onClose,
  onClear,
  onMarkAllMentionsRead,
  onAction,
  onDismiss,
}: {
  isOpen: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onClear: () => void;
  onMarkAllMentionsRead: () => void;
  onAction: (notificationId: string, actionId: string) => void;
  onDismiss: (notificationId: string) => void;
}) {
  const grouped = {
    mentions: notifications.filter((item) => item.kind === "message" && item.body.toLowerCase().includes("mentioned you")),
    calls: notifications.filter((item) => item.kind === "call"),
    system: notifications.filter((item) => item.kind === "system" || item.kind === "network"),
  };

  const sections = [
    { key: "mentions", title: "Mentions", items: grouped.mentions },
    { key: "calls", title: "Calls", items: grouped.calls },
    { key: "system", title: "System", items: grouped.system },
  ].filter((section) => section.items.length > 0);

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: 420, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="absolute right-4 top-4 flex h-[calc(100vh-2rem)] w-[440px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[32px] border border-[rgba(255,255,255,0.08)] bg-[linear-gradient(180deg,rgba(18,25,38,0.96),rgba(13,18,28,0.98))] shadow-[0_32px_100px_rgba(0,0,0,0.38)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative overflow-hidden border-b border-[rgba(255,255,255,0.08)] px-5 py-5">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(143,176,255,0.16),transparent_36%),radial-gradient(circle_at_left,rgba(82,182,154,0.12),transparent_30%)]" />
              <div className="relative flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-[rgba(255,255,255,0.55)]">
                  <Sparkles size={14} />
                  Inbox
                </div>
                <div className="mt-1 text-xl font-semibold text-white">
                  Notifications
                </div>
                <div className="mt-1 text-sm text-[rgba(255,255,255,0.58)]">
                  Mentions, replies, reactions, calls and system events.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={onMarkAllMentionsRead}
                  disabled={grouped.mentions.length === 0}
                  className="rounded-full border border-[rgba(255,255,255,0.08)] bg-white/5 px-3 py-2 text-sm font-medium text-[rgba(255,255,255,0.72)] transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Mark all mentions read
                </button>
                <button
                  onClick={onClear}
                  className="rounded-full border border-[rgba(255,255,255,0.08)] bg-white/5 px-3 py-2 text-sm font-medium text-[rgba(255,255,255,0.72)] transition hover:bg-white/10 hover:text-white"
                >
                  Clear all
                </button>
                <button
                  onClick={onClose}
                  className="grid h-10 w-10 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-white/5 text-[rgba(255,255,255,0.72)] transition hover:bg-white/10 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {notifications.length === 0 ? (
                <div className="grid h-full place-items-center rounded-[28px] border border-dashed border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-8 text-center text-sm text-[rgba(255,255,255,0.6)]">
                  Nothing here yet.
                </div>
              ) : (
                <div className="space-y-5">
                  {sections.map((section) => (
                    <section key={section.key} className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[rgba(255,255,255,0.5)]">
                          {section.title}
                        </div>
                        <div className="rounded-full border border-[rgba(255,255,255,0.08)] bg-white/5 px-2 py-1 text-[11px] text-[rgba(255,255,255,0.58)]">
                          {section.items.length}
                        </div>
                      </div>
                      <div className="space-y-3">
                        {section.items.map((notification) => {
                          const Icon = ICONS[notification.kind];
                          const style = STYLES[notification.kind];
                          return (
                            <motion.article
                              key={notification.id}
                              layout
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -12 }}
                              whileHover={{ y: -2 }}
                              className={`group rounded-[28px] border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.04)] p-4 backdrop-blur-xl transition ${style.glow}`}
                            >
                              <div className="flex items-start gap-3">
                                <div className={`mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${style.accent} text-white shadow-lg`}>
                                  <Icon size={18} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${style.pill}`}>
                                        {notification.kind}
                                      </div>
                                      <div className="mt-2 truncate text-sm font-semibold text-white">
                                        {notification.title}
                                      </div>
                                      <div className="mt-1 text-sm leading-5 text-[rgba(255,255,255,0.72)]">
                                        {notification.body}
                                      </div>
                                      <div className="mt-2 max-h-0 overflow-hidden text-xs text-[rgba(255,255,255,0.54)] transition-all duration-200 group-hover:max-h-12">
                                        Open to jump into the conversation and handle it from there.
                                      </div>
                                    </div>
                                    <button
                                      onClick={() => onDismiss(notification.id)}
                                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[rgba(255,255,255,0.08)] bg-white/5 text-[rgba(255,255,255,0.72)] transition hover:bg-white/10 hover:text-white"
                                      aria-label="Dismiss notification"
                                    >
                                      <Check size={16} />
                                    </button>
                                  </div>
                                  <div className="mt-4 flex flex-wrap gap-2">
                                    {notification.actions.map((action) => (
                                      <button
                                        key={action.id}
                                        onClick={() => onAction(notification.id, action.id)}
                                        className="inline-flex items-center gap-1 rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.06)] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[rgba(255,255,255,0.12)]"
                                      >
                                        {action.id === "reply" ? <MessageSquareReply size={13} /> : null}
                                        {action.label}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="mt-3 text-[11px] uppercase tracking-[0.12em] text-[rgba(255,255,255,0.48)]">
                                    {new Date(notification.createdAt).toLocaleString()}
                                  </div>
                                </div>
                              </div>
                            </motion.article>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
