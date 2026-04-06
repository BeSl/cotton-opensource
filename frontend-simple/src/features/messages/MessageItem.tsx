import { motion } from "framer-motion";
import styles from "./MessageItem.module.scss";
import type { Message } from "../../types/models";

interface MessageItemProps {
  message: Message;
  mine: boolean;
  showSender: boolean;
}

function getSenderLabel(message: Message) {
  return message.sender.display_name || message.sender.username;
}

function getReceiptLabel(message: Message) {
  if (message.receipts.total_recipients === 0) return "Sent";
  if (message.receipts.read_count >= message.receipts.total_recipients) return "Read";
  if (message.receipts.delivered_count >= message.receipts.total_recipients) return "Delivered";
  return "Sent";
}

export function MessageItem({ message, mine, showSender }: MessageItemProps) {
  const createdAt = new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={`${styles.row} ${mine ? styles.mine : styles.other}`}>
      {!mine ? (
        <div className={styles.avatar}>
          {message.sender.avatar_url ? (
            <img className={styles.avatarImage} src={message.sender.avatar_url} alt={getSenderLabel(message)} />
          ) : (
            getSenderLabel(message).slice(0, 2).toUpperCase()
          )}
        </div>
      ) : null}
      <div className={`${styles.bubble} ${mine ? styles.bubbleMine : ""}`}>
        {showSender && !mine ? <div className={styles.sender}>{getSenderLabel(message)}</div> : null}
        <p className={styles.text}>{message.content}</p>
        <div className={styles.meta}>
          <span>{createdAt}</span>
          {mine ? <span>{getReceiptLabel(message)}</span> : null}
        </div>
      </div>
    </motion.div>
  );
}
