import styles from "./Sidebar.module.scss";
import { SettingsIcon } from "../assets/icons";
import type { AppTheme, Room } from "../types/models";
import { getBrandAsset } from "../assets/branding";
import { initials, resolveMediaUrl } from "../utils/media";

export type AppSection = "chats" | "settings";

interface SidebarProps {
  activeSection: AppSection;
  activeServerId: string | null;
  profileLabel: string;
  servers: Room[];
  theme: AppTheme;
  onSectionChange: (section: AppSection) => void;
  onSelectServer: (serverId: string | null) => void;
  onProfileClick?: () => void;
}

function getServerUnread(server: Room, rooms: Room[]): number {
  return rooms
    .filter((r) => r.server_id === server.id)
    .reduce((sum, r) => sum + (r.unread_count || 0), 0);
}

export function Sidebar({ activeSection, activeServerId, profileLabel, servers, theme, onSectionChange, onSelectServer, onProfileClick }: SidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <button type="button" className={styles.brand} onClick={() => { onSectionChange("chats"); onSelectServer(null); }} title="Home">
        <img className={styles.brandImage} src={getBrandAsset(theme)} alt="Cotton" />
      </button>
      {servers.length > 0 && (
        <div className={styles.serverRail}>
          {servers.map((server) => {
            const iconUrl = resolveMediaUrl(server.icon_url);
            const unread = getServerUnread(server, []);
            return (
              <button
                key={server.id}
                type="button"
                className={`${styles.serverItem} ${activeServerId === server.id ? styles.serverItemActive : ""}`}
                onClick={() => { onSectionChange("chats"); onSelectServer(server.id); }}
                title={server.name}
              >
                {iconUrl ? <img className={styles.serverImage} src={iconUrl} alt={server.name} /> : initials(server.name)}
                {unread > 0 && <span className={styles.serverBadge}>{unread > 99 ? "99+" : unread}</span>}
              </button>
            );
          })}
        </div>
      )}
      <div className={styles.spacer} />
      <button type="button" className={`${styles.item} ${activeSection === "settings" ? styles.itemActive : ""}`} onClick={() => onSectionChange("settings")} title="Settings">
        <SettingsIcon width={18} height={18} />
      </button>
      <button type="button" className={styles.profile} title="Profile" onClick={() => { onProfileClick?.(); onSectionChange("settings"); }}>
        {profileLabel}
      </button>
    </aside>
  );
}