import { Fragment } from "react";
import styles from "./MessageItem.module.scss";
import { SafeImage } from "../../components/SafeImage";
import type { Message, MessageAttachment, RoomMemberProfile } from "../../types/models";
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
  if (message.receipts.read_count >= message.receipts.total_recipients) return "Read";
  return "Sent";
}

function formatMessageTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function renderContent(message: Message, members: RoomMemberProfile[] | undefined, onOpenUser?: (userId: string) => void) {
  const parts = message.content.split(/(@[a-zA-Z0-9_]+)/g);
  return parts.map((part, index) => {
    const username = part.startsWith("@") ? part.slice(1) : null;
    const member = username ? members?.find((c) => c.username.toLowerCase() === username.toLowerCase()) : null;
    if (!member) return <Fragment key={`${message.id}-${index}`}>{part}</Fragment>;
    return <button key={`${message.id}-${index}`} type="button" className={styles.mention} onClick={() => onOpenUser?.(member.id)}>@{member.display_name || member.username}</button>;
  });
}

function renderAttachment(attachment: MessageAttachment) {
  const url = resolveMediaUrl(attachment.url);
  if (!url) return null;
  if (attachment.kind === "image") return <img className={styles.attachmentImage} src={url} alt={attachment.file_name} />;
  if (attachment.kind === "video") return <video className={styles.attachmentMedia} src={url} controls />;
  if (attachment.kind === "audio" || attachment.kind === "voice_note") return <audio className={styles.attachmentAudio} src={url} controls />;
  return <a className={styles.attachmentFile} href={url} target="_blank" rel="noreferrer">{attachment.file_name}</a>;
}

export function MessageItem({ message, mine, showSender, inThread, members, onReply, onOpenThread, onJumpToMessage, onOpenUser }: MessageItemProps) {
  const time = formatMessageTime(message.created_at);
  const senderLabel = getSenderLabel(message);
  const senderAvatarUrl = resolveMediaUrl(message.sender.avatar_url);

  return (
    <div className={`${styles.row} ${mine ? styles.mine : styles.other} ${inThread ? styles.threadRow : ""}`}>
      {!mine && <button type="button" className={styles.avatar} onClick={() => onOpenUser?.(message.sender.id)}><SafeImage src={senderAvatarUrl ?? undefined} alt={senderLabel} fallback={initials(senderLabel)} /></button>}
      <div className={`${styles.bubble} ${mine ? styles.bubbleMine : ""}`}>
        {showSender && !mine && <button type="button" className={styles.sender} onClick={() => onOpenUser?.(message.sender.id)}>{senderLabel}</button>}
        {message.reply_to && <button type="button" className={styles.replyPreview} onClick={() => onJumpToMessage?.(message.reply_to!.id)}><span className={styles.replyAuthor}>{message.reply_to.sender_display_name || "Reply"}</span><span className={styles.replyContent}>{message.reply_to.content}</span></button>}
        {message.content && <p className={styles.text}>{renderContent(message, members, onOpenUser)}</p>}
        {message.attachments?.length && <div className={styles.attachments}>{message.attachments.map((a) => <div key={a.id} className={styles.attachmentCard}>{renderAttachment(a)}</div>)}</div>}
        <div className={styles.meta}>
          <span>{time}</span>
          {mine && <span>{getReceiptLabel(message)}</span>}
          <button type="button" className={styles.replyAction} onClick={() => onReply?.(message)}>Reply</button>
          <button type="button" className={styles.replyAction} onClick={() => onOpenThread?.(message)}>Thread</button>
        </div>
      </div>
    </div>
  );
}