import { Fragment, useState } from "react";
import styles from "./MessageItem.module.scss";
import { SafeImage } from "../../components/SafeImage";
import { VoiceMessage } from "../../components/VoiceMessage";
import { AudioPlayer } from "../../components/AudioPlayer";
import { PencilIcon, SmileIcon, TrashIcon } from "../../assets/icons";
import type { Message, MessageAttachment, RoomMemberProfile } from "../../types/models";
import { initials, resolveMediaUrl } from "../../utils/media";

function CheckIcon({ read }: { read: boolean }) {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={read ? "var(--accent-light)" : "currentColor"} strokeWidth="2" style={{ opacity: read ? 1 : 0.5 }}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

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
  onReact?: (messageId: string, emoji: string) => void;
  onEdit?: (message: Message) => void;
  onDelete?: (message: Message) => void;
  onImageClick?: (url: string, name: string) => void;
}

function getSenderLabel(message: Message) {
  return message.sender.display_name || message.sender.username;
}

function isRead(message: Message) {
  return message.receipts.read_count >= message.receipts.total_recipients;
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

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderAttachment(attachment: MessageAttachment, isOwn: boolean, onImageClick?: (url: string, name: string) => void) {
  const url = resolveMediaUrl(attachment.url);
  if (!url) return null;
  if (attachment.kind === "image") return <img className={styles.attachmentImage} src={url} alt={attachment.file_name} onClick={() => onImageClick?.(url, attachment.file_name)} style={{ cursor: onImageClick ? "pointer" : undefined }} />;
  if (attachment.kind === "video") return <video className={styles.attachmentMedia} src={url} controls />;
  if (attachment.kind === "voice_note") return <VoiceMessage src={url} isOwn={isOwn} />;
  if (attachment.kind === "audio") return <AudioPlayer src={url} fileName={attachment.file_name} isOwn={isOwn} />;
  const ext = attachment.file_name.split(".").pop()?.toUpperCase() || "FILE";
  return (
    <a className={styles.attachmentFile} href={url} target="_blank" rel="noreferrer">
      <div className={styles.attachmentFileIcon}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        <span className={styles.attachmentFileExt}>{ext}</span>
      </div>
      <div className={styles.attachmentFileInfo}>
        <span className={styles.attachmentFileName}>{attachment.file_name}</span>
        <span className={styles.attachmentFileSize}>{attachment.size_bytes ? formatFileSize(attachment.size_bytes) : ""}</span>
      </div>
    </a>
  );
}

export function MessageItem({ message, mine, showSender, inThread, members, onReply, onOpenThread, onJumpToMessage, onOpenUser, onReact, onEdit, onDelete, onImageClick }: MessageItemProps) {
  const [showPicker, setShowPicker] = useState(false);
  const time = formatMessageTime(message.created_at);
  const senderLabel = getSenderLabel(message);
  const senderAvatarUrl = resolveMediaUrl(message.sender.avatar_url);
  const hasReactions = message.reactions && message.reactions.length > 0;

  return (
    <div className={`${styles.row} ${mine ? styles.mine : styles.other} ${inThread ? styles.threadRow : ""}`}>
      {!mine && <button type="button" className={styles.avatar} onClick={() => onOpenUser?.(message.sender.id)}><SafeImage src={senderAvatarUrl ?? undefined} alt={senderLabel} fallback={initials(senderLabel)} /></button>}
      <div className={`${styles.bubble} ${mine ? styles.bubbleMine : ""}`}>
        {showSender && <button type="button" className={styles.sender} onClick={() => onOpenUser?.(message.sender.id)}>{senderLabel}</button>}
        {message.reply_to && <button type="button" className={styles.replyPreview} onClick={() => onJumpToMessage?.(message.reply_to!.id)}><span className={styles.replyAuthor}>{message.reply_to.sender_display_name || "Reply"}</span><span className={styles.replyContent}>{message.reply_to.content}</span></button>}
        {message.content && <p className={styles.text}>{renderContent(message, members, onOpenUser)}</p>}
        {message.attachments && message.attachments.length > 0 && (() => {
          const atts = message.attachments!;
          const isGrid = atts.every((a) => a.kind === "image");
          return (
            <div className={`${styles.attachments} ${isGrid ? styles.attachmentsGrid : ""}`}>
              {atts.map((a) => (
                <div key={a.id} className={`${styles.attachmentCard} ${a.kind === "image" && atts.length > 1 ? styles.attachmentCardGrid : ""}`}>
                  {renderAttachment(a, mine, onImageClick)}
                </div>
              ))}
            </div>
          );
        })()}
        <div className={styles.meta}>
          <span>{time}</span>
          {mine && <span className={styles.receipt}><CheckIcon read={isRead(message)} />{isRead(message) && <CheckIcon read />}</span>}
          <button type="button" className={styles.replyAction} onClick={() => onReply?.(message)}>Reply</button>
          <button type="button" className={styles.replyAction} onClick={() => onOpenThread?.(message)}>Thread</button>
          {mine && onEdit && <button type="button" className={styles.replyAction} onClick={() => onEdit(message)}><PencilIcon width={11} height={11} /></button>}
          {mine && onDelete && <button type="button" className={styles.replyAction} onClick={() => onDelete(message)}><TrashIcon width={11} height={11} /></button>}
          {onReact && (
            <div className={styles.reactWrap}>
              <button type="button" className={styles.reactButton} onClick={() => setShowPicker((c) => !c)}>
                <SmileIcon width={13} height={13} />
              </button>
              {showPicker && (
                <div className={styles.emojiPicker} onMouseLeave={() => setShowPicker(false)}>
                  {QUICK_EMOJIS.map((emoji) => (
                    <button key={emoji} type="button" className={styles.emojiOption} onClick={() => { onReact(message.id, emoji); setShowPicker(false); }}>
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {hasReactions && (
          <div className={styles.reactions}>
            {message.reactions!.map((reaction) => (
              <button
                key={`${message.id}-${reaction.emoji}`}
                type="button"
                className={`${styles.reaction} ${reaction.reacted_by_viewer ? styles.reactionActive : ""}`}
                onClick={() => onReact?.(message.id, reaction.emoji)}
              >
                <span>{reaction.emoji}</span>
                <span>{reaction.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
