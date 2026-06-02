import { motion, AnimatePresence } from "framer-motion";
import styles from "./NotificationCenter.module.scss";

interface AppNotification {
  id: string;
  kind: "message" | "call" | "system" | "network";
  title: string;
  body: string;
  createdAt: string;
  actions: { id: string; label: string }[];
}

interface NotificationCenterProps {
  isOpen: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onClear: () => void;
  onMarkAllMentionsRead: () => void;
  onAction: (notificationId: string, actionId: string) => void;
  onDismiss: (notificationId: string) => void;
}

const KIND_CONFIG: Record<AppNotification["kind"], { accent: string; pill: string }> = {
  message: { accent: "linear-gradient(135deg, #8fb0ff, #7698ef)", pill: "var(--accent)" },
  call:    { accent: "linear-gradient(135deg, #f28e6b, #f15f5f)", pill: "#f15f5f" },
  system:  { accent: "linear-gradient(135deg, #68d4c2, #52b69a)", pill: "#52b69a" },
  network: { accent: "linear-gradient(135deg, #f3b46f, #df8f3c)", pill: "#df8f3c" },
};

function KindIcon({ kind }: { kind: AppNotification["kind"] }) {
  const props = { width: 18, height: 18 };
  switch (kind) {
    case "message":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
          <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
        </svg>
      );
    case "call":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
          <path d="M6.5 4.5h3l1.2 4-1.8 1.8a16 16 0 005.3 5.3l1.8-1.8 4 1.2v3A2 2 0 0118 20C10.3 20 4 13.7 4 6a2 2 0 012.5-1.5z"/>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
          <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/>
        </svg>
      );
  }
}

export function NotificationCenter({
  isOpen,
  notifications,
  onClose,
  onClear,
  onMarkAllMentionsRead,
  onAction,
  onDismiss,
}: NotificationCenterProps) {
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
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={styles.backdrop}
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: 420, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 420, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className={styles.panel}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.header}>
              <div className={styles.headerGlow} />
              <div className={styles.headerContent}>
                <div>
                  <div className={styles.headerLabel}>Inbox</div>
                  <div className={styles.headerTitle}>Notifications</div>
                  <div className={styles.headerDesc}>Mentions, replies, reactions, calls and system events.</div>
                </div>
                <div className={styles.headerActions}>
                  <button onClick={onMarkAllMentionsRead} disabled={grouped.mentions.length === 0} className={styles.headerAction}>
                    Mark all mentions read
                  </button>
                  <button onClick={onClear} className={styles.headerAction}>
                    Clear all
                  </button>
                  <button onClick={onClose} className={styles.closeButton}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M18 6L6 18M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.body}>
              {notifications.length === 0 ? (
                <div className={styles.empty}>Nothing here yet.</div>
              ) : (
                <div className={styles.sections}>
                  {sections.map((section) => (
                    <section key={section.key} className={styles.section}>
                      <div className={styles.sectionHeader}>
                        <span className={styles.sectionTitle}>{section.title}</span>
                        <span className={styles.sectionCount}>{section.items.length}</span>
                      </div>
                      <div className={styles.sectionItems}>
                        {section.items.map((notification) => {
                          const config = KIND_CONFIG[notification.kind];
                          return (
                            <motion.article
                              key={notification.id}
                              layout
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -12 }}
                              whileHover={{ y: -2 }}
                              className={styles.notification}
                            >
                              <div className={styles.notifInner}>
                                <div className={styles.notifIcon} style={{ background: config.accent }}>
                                  <KindIcon kind={notification.kind} />
                                </div>
                                <div className={styles.notifBody}>
                                  <div className={styles.notifTop}>
                                    <div className={styles.notifContent}>
                                      <span className={styles.notifKind} style={{ color: config.pill }}>{notification.kind}</span>
                                      <div className={styles.notifTitle}>{notification.title}</div>
                                      <div className={styles.notifText}>{notification.body}</div>
                                    </div>
                                    <button onClick={() => onDismiss(notification.id)} className={styles.dismissButton}>
                                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <polyline points="20 6 9 17 4 12"/>
                                      </svg>
                                    </button>
                                  </div>
                                  {notification.actions.length > 0 && (
                                    <div className={styles.notifActions}>
                                      {notification.actions.map((action) => (
                                        <button key={action.id} onClick={() => onAction(notification.id, action.id)} className={styles.notifAction}>
                                          {action.label}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  <div className={styles.notifTime}>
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
      )}
    </AnimatePresence>
  );
}
