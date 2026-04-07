import { Fragment } from "react";
import { motion } from "framer-motion";
import styles from "./MessageItem.module.scss";
import type { Message, RoomMemberProfile } from "../../types/models";
import { initials, resolveMediaUrl } from "../../utils/media";

interface MessageItemProps {
  message: Message;
  mine: boolean;
  showSender: boolean;
  inThread?: boolean;
  members?: RoomMemberProfile[];
  onReply?: (message: Message) => void;
  onOpenThread?: (message: Message) => void;
  onJumpToMessage?: (messageId: string) => void;
  onOpenUser?: (userId: string) => void;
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

function renderContent(message: Message, members: RoomMemberProfile[] | undefined, onOpenUser?: (userId: string) => void) {
  const parts = message.content.split(/(@[a-zA-Z0-9_]+)/g);

  return parts.map((part, index) => {
    const username = part.startsWith("@") ? part.slice(1) : null;
    const member = username ? members?.find((candidate) => candidate.username.toLowerCase() === username.toLowerCase()) : null;

    if (!member) {
      return <Fragment key={`${message.id}-${index}`}>{part}</Fragment>;
    }

    return (
      <button
        key={`${message.id}-${index}`}
        type="button"
        className={styles.mention}
        onClick={() => onOpenUser?.(member.id)}
      >
        @{member.display_name || member.username}
      </button>
    );
  });
}

export function MessageItem({
  message,
  mine,
  showSender,
  inThread,
  members,
  onReply,
  onOpenThread,
  onJumpToMessage,
  onOpenUser,
}: MessageItemProps) {
  const createdAt = formatMessageTime(message.created_at);
  const senderLabel = getSenderLabel(message);
  const senderAvatarUrl = resolveMediaUrl(message.sender.avatar_url);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`${styles.row} ${mine ? styles.mine : styles.other} ${inThread ? styles.threadRow : ""}`}
    >
      {!mine ? (
        <button type="button" className={styles.avatar} onClick={() => onOpenUser?.(message.sender.id)} aria-label={senderLabel}>
          {senderAvatarUrl ? <img className={styles.avatarImage} src={senderAvatarUrl} alt={senderLabel} /> : initials(senderLabel)}
        </button>
      ) : null}
      <div className={`${styles.bubble} ${mine ? styles.bubbleMine : ""}`}>
        {showSender && !mine ? (
          <button type="button" className={styles.sender} onClick={() => onOpenUser?.(message.sender.id)}>
            {senderLabel}
          </button>
        ) : null}
        {message.reply_to ? (
          <button type="button" className={styles.replyPreview} onClick={() => onJumpToMessage?.(message.reply_to!.id)} aria-label="Jump to replied message">
            <span className={styles.replyAuthor}>{message.reply_to.sender_display_name || "Reply"}</span>
            <span className={styles.replyContent}>{message.reply_to.content}</span>
          </button>
        ) : null}
        <p className={styles.text}>{renderContent(message, members, onOpenUser)}</p>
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
