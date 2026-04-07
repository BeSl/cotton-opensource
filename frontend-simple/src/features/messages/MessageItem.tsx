import { motion } from "framer-motion";
import styles from "./MessageItem.module.scss";
import type { Message } from "../../types/models";

interface MessageItemProps {
  message: Message;
  mine: boolean;
  showSender: boolean;
  inThread?: boolean;
  onReply?: (message: Message) => void;
  onOpenThread?: (message: Message) => void;
  onJumpToMessage?: (messageId: string) => void;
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

function formatMessageTime(iso: string) {
  return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function MessageItem({ message, mine, showSender, inThread, onReply, onOpenThread, onJumpToMessage }: MessageItemProps) {
  const createdAt = formatMessageTime(message.created_at);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`${styles.row} ${mine ? styles.mine : styles.other} ${inThread ? styles.threadRow : ""}`}
    >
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
        {message.reply_to ? (
          <button type="button" className={styles.replyPreview} onClick={() => message.reply_to && onJumpToMessage?.(message.reply_to.id)} aria-label="Jump to replied message">
            <span className={styles.replyAuthor}>{message.reply_to.sender_display_name || "Reply"}</span>
            <span className={styles.replyContent}>{message.reply_to.content}</span>
          </button>
        ) : null}
        <p className={styles.text}>{message.content}</p>
        <div className={styles.meta}>
          <span title={new Date(message.created_at).toLocaleString()}>{createdAt}</span>
          {mine ? <span>{getReceiptLabel(message)}</span> : null}
          <button type="button" className={styles.replyAction} onClick={() => onReply?.(message)}>
            Reply
          </button>
          <button type="button" className={styles.replyAction} onClick={() => onOpenThread?.(message)}>
            Thread
          </button>
        </div>
      </div>
    </motion.div>
  );
}
