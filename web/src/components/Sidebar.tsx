import { motion } from "framer-motion";
import styles from "./Sidebar.module.scss";
import { ServerIcon, SettingsIcon } from "../assets/icons";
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

export function Sidebar({ activeSection, activeServerId, profileLabel, servers, theme, onSectionChange, onSelectServer }: SidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <button type="button" className={styles.brand} onClick={() => { onSectionChange("chats"); onSelectServer(null); }} aria-label="All conversations">
        <img className={styles.brandImage} src={getBrandAsset(theme)} alt="Cotton" />
      </button>
      <div className={styles.serverRail}>
        <motion.button
          whileHover={{ opacity: 0.95 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          className={`${styles.serverItem} ${activeSection === "chats" && activeServerId === null ? styles.serverItemActive : ""}`}
          onClick={() => { onSectionChange("chats"); onSelectServer(null); }}
          aria-label="Home"
        >
          <ServerIcon width={18} height={18} />
        </motion.button>
        {servers.map((server) => {
          const iconUrl = resolveMediaUrl(server.icon_url);
          return (
            <motion.button
              key={server.id}
              whileHover={{ opacity: 0.95 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              className={`${styles.serverItem} ${activeServerId === server.id ? styles.serverItemActive : ""}`}
              onClick={() => { onSectionChange("chats"); onSelectServer(server.id); }}
              aria-label={server.name}
            >
              {iconUrl ? <img className={styles.serverImage} src={iconUrl} alt={server.name} /> : initials(server.name)}
            </motion.button>
          );
        })}
      </div>
      <div className={styles.spacer} />
      <motion.button
        whileHover={{ opacity: 0.95 }}
        whileTap={{ scale: 0.98 }}
        type="button"
        aria-label="Settings"
        className={`${styles.serverItem} ${activeSection === "settings" ? styles.serverItemActive : ""}`}
        onClick={() => onSectionChange("settings")}
      >
        <SettingsIcon width={18} height={18} />
      </motion.button>
      <button type="button" className={styles.profile} aria-label="Profile">
        {profileLabel}
      </button>
    </aside>
  );
}
