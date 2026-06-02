import { motion } from "framer-motion";
import styles from "./RightPanel.module.scss";
import { SafeImage } from "./SafeImage";
import { XIcon, MessageIcon } from "../assets/icons";
import type { Room, User, ProfileLink } from "../types/models";
import { resolveMediaUrl } from "../utils/media";
import { useAppStore } from "../store/useAppStore";
import { useServerRolesStore } from "../store/useServerRolesStore";

interface RightPanelProps {
  room: Room | null;
  user: User | null;
  voiceLabel?: string | null;
  selectedServer: Room | null;
  onCloseUser?: () => void;
  onStartDirect?: (userId: string) => void;
}

export function RightPanel({ user, onCloseUser, selectedServer, onStartDirect }: RightPanelProps) {
  const storeBannerUrl = useAppStore((state) => state.bannerUrl);
  const storeProfileLinks = useAppStore((state) => state.profileLinks);
  const getMemberRole = useServerRolesStore((state) => state.getMemberRole);

  if (!user) return null;

  const avatarUrl = resolveMediaUrl(user.avatar_url);
  const userLabel = user.display_name || user.username;
  const isOwn = user.id === useAppStore.getState().user?.id;
  const displayLinks: ProfileLink[] = isOwn ? storeProfileLinks : [];

  const serverRole = selectedServer
    ? getMemberRole(selectedServer.id, user.id)
    : null;

  const roleColor = serverRole?.color || null;

  return (
    <motion.aside
      className={styles.panel}
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.2 }}
    >
      <div className={styles.header}>
        <span className={styles.headerTitle}>Info</span>
        {onCloseUser && (
          <button type="button" className={styles.closeButton} onClick={onCloseUser} title="Close">
            <XIcon width={14} height={14} />
          </button>
        )}
      </div>
      <div className={styles.body}>
        {(storeBannerUrl && isOwn) || user.avatar_url ? (
          <div className={styles.bannerWrap}>
        {(storeBannerUrl && isOwn) || user.avatar_url ? (
          <div className={styles.bannerWrap}>
            {storeBannerUrl && isOwn ? (
              <img src={storeBannerUrl} alt="" className={styles.bannerImg} />
            ) : (
              <div className={styles.bannerPlaceholder} style={{ background: `linear-gradient(135deg, ${user.accent_color || "var(--accent)"}22, transparent)` }} />
            )}
          </div>
        ) : null}
        <div className={styles.avatarWrap}>
          <div className={styles.avatar}>
            <SafeImage src={avatarUrl ?? undefined} alt={userLabel} fallback={userLabel.slice(0, 2).toUpperCase()} />
          </div>
          <div className={styles.name}>{userLabel}</div>
          <div className={styles.username}>@{user.username}</div>
          {serverRole ? (
            <div className={styles.roleBadge} style={{ color: roleColor || undefined, borderColor: roleColor || undefined }}>
              {serverRole.name}
            </div>
          ) : null}
        </div>
        {!isOwn && onStartDirect ? (
          <button type="button" className={styles.messageButton} onClick={() => onStartDirect(user.id)}>
            <MessageIcon width={14} height={14} />
            Send message
          </button>
        ) : null}
        {user.bio && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Bio</div>
            <div className={styles.bio}>{user.bio}</div>
          </div>
        )}
        {user.email && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Email</div>
            <div className={styles.email}>{user.email}</div>
          </div>
        )}
          </div>
        ) : null}
        <div className={styles.avatarWrap}>
          <div className={styles.avatar}>
            <SafeImage src={avatarUrl ?? undefined} alt={userLabel} fallback={userLabel.slice(0, 2).toUpperCase()} />
          </div>
          <div className={styles.name}>{userLabel}</div>
          <div className={styles.username}>@{user.username}</div>
        </div>
        {user.bio && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Bio</div>
            <div className={styles.bio}>{user.bio}</div>
          </div>
        )}
        {user.email && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Email</div>
            <div className={styles.email}>{user.email}</div>
          </div>
        )}
        {displayLinks.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionLabel}>Links</div>
            <div className={styles.linksList}>
              {displayLinks.map((link, i) => (
                <a key={i} href={link.url} target="_blank" rel="noreferrer" className={styles.linkItem}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                    <polyline points="15 3 21 3 21 9"/>
                    <line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                  <span>{link.label}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.aside>
  );
}