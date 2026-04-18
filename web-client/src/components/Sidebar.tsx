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
}

export function Sidebar({ activeServerId, profileLabel, servers, theme, onSectionChange, onSelectServer }: SidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <button type="button" className={styles.brand} onClick={() => { onSectionChange("chats"); onSelectServer(null); }}>
        <img className={styles.brandImage} src={getBrandAsset(theme)} alt="Cotton" />
      </button>
      <div className={styles.serverRail}>
        {servers.map((server) => {
          const iconUrl = resolveMediaUrl(server.icon_url);
          return (
            <button
              key={server.id}
              type="button"
              className={`${styles.serverItem} ${activeServerId === server.id ? styles.serverItemActive : ""}`}
              onClick={() => { onSectionChange("chats"); onSelectServer(server.id); }}
            >
              {iconUrl ? <img className={styles.serverImage} src={iconUrl} alt={server.name} /> : initials(server.name)}
            </button>
          );
        })}
      </div>
      <div className={styles.spacer} />
      <button type="button" className={styles.item} onClick={() => onSectionChange("settings")}>
        <SettingsIcon width={18} height={18} />
      </button>
      <button type="button" className={styles.profile}>
        {profileLabel}
      </button>
    </aside>
  );
}