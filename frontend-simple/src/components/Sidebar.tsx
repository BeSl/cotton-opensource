import { motion } from "framer-motion";
import styles from "./Sidebar.module.scss";
import { ChatsIcon, SettingsIcon } from "../assets/icons";

export type AppSection = "chats" | "settings";

interface SidebarProps {
  activeSection: AppSection;
  profileLabel: string;
  onSectionChange: (section: AppSection) => void;
}

const items = [
  { key: "chats" as const, icon: ChatsIcon, label: "Chats" },
  { key: "settings" as const, icon: SettingsIcon, label: "Settings" },
];

export function Sidebar({ activeSection, profileLabel, onSectionChange }: SidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>C</div>
      <nav className={styles.nav}>
        {items.map(({ key, icon: Icon, label }) => (
          <motion.button
            key={key}
            whileHover={{ opacity: 0.95 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            aria-label={label}
            className={`${styles.item} ${activeSection === key ? styles.itemActive : ""}`}
            onClick={() => onSectionChange(key)}
          >
            <Icon width={18} height={18} />
          </motion.button>
        ))}
      </nav>
      <div className={styles.spacer} />
      <button type="button" className={styles.profile} aria-label="Profile">
        {profileLabel}
      </button>
    </aside>
  );
}
