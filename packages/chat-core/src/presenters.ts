import type { Message, Room, User } from "./types";

export type Presence = "online" | "away";

export interface CurrentUserModel {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  avatarPreviewUrl: string | null;
  bio: string | null;
  accentColor: string | null;
}

export interface ProfileUserModel {
  id: string;
  username: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  avatarPreviewUrl: string | null;
  bio: string | null;
  accentColor: string | null;
}

export interface ChatPreviewContactModel {
  id: string;
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  accent: Presence;
  avatarFrom: string;
  avatarTo: string;
  verified?: boolean;
}

export interface ChatPreviewModel {
  id: string;
  title: string;
  subtitle: string;
  unreadCount: number;
  roomKind?: string;
  serverId?: string | null;
  isPinned?: boolean;
  hasActions?: boolean;
  contact: ChatPreviewContactModel;
}

export interface UiMessageModel {
  id: string;
  chatId: string;
  author: "me" | "contact";
  senderName: string;
  text: string;
  kind: "text" | "image" | "video" | "audio" | "voice_note" | "file";
  mediaUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  imageVariant?: "beach" | "fruit";
  sentAt: string;
  status: "sent" | "delivered" | "read";
  deliveryState?: "queued" | "sending" | "failed" | null;
  isEdited?: boolean;
  isDeleted?: boolean;
  reactions?: Array<{
    emoji: string;
    count: number;
    reactedByViewer: boolean;
  }>;
  replyTo?: {
    id: string;
    text: string;
    senderName: string;
  } | null;
}

const attachmentSubtitleByKind = {
  image: "Photo",
  video: "Video",
  audio: "Audio",
  voice_note: "Voice message",
  file: "File",
} as const;

const avatarPalette = [
  ["#5d422f", "#d6a58e"],
  ["#63748b", "#d9b08d"],
  ["#607d8b", "#bd9775"],
  ["#5e402c", "#d7a38b"],
  ["#5f788c", "#d8b28f"],
  ["#4f6884", "#d5ab8d"],
  ["#60768a", "#d6b28e"],
  ["#597a86", "#c9b186"],
] as const;

export function createIdempotencyKey(prefix: string) {
  return `${prefix}:${crypto.randomUUID()}`;
}

function withVersionedUrl(path: string | null | undefined, version: string | null | undefined) {
  if (!path) return null;
  const resolved = path;
  if (!version) return resolved;
  const separator = resolved.includes("?") ? "&" : "?";
  return `${resolved}${separator}v=${encodeURIComponent(version)}`;
}

export function mapUserToCurrentUser(
  user: User,
  resolveMediaUrl: (path: string | null | undefined) => string | null,
): CurrentUserModel {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.display_name,
    avatarUrl: withVersionedUrl(resolveMediaUrl(user.avatar_url), user.updated_at ?? null),
    avatarPreviewUrl: null,
    bio: user.bio ?? null,
    accentColor: user.accent_color ?? null,
  };
}

export function mapUserToProfileUser(
  user: User,
  resolveMediaUrl: (path: string | null | undefined) => string | null,
): ProfileUserModel {
  return {
    id: user.id,
    username: user.username,
    email: user.email ?? null,
    displayName: user.display_name,
    avatarUrl: withVersionedUrl(resolveMediaUrl(user.avatar_url), user.updated_at ?? null),
    avatarPreviewUrl: null,
    bio: user.bio ?? null,
    accentColor: user.accent_color ?? null,
  };
}

export function mapRoomToChatPreview(
  room: Room,
  index: number,
  resolveMediaUrl: (path: string | null | undefined) => string | null,
  options: { emptySubtitle?: string } = {},
): ChatPreviewModel {
  const [avatarFrom, avatarTo] = avatarPalette[index % avatarPalette.length];
  const contactName = room.direct_user?.display_name || room.direct_user?.username || room.name;

  return {
    id: room.id,
    title: contactName,
    subtitle: getChatSubtitleFromSummary(room.last_message, room.topic || options.emptySubtitle || ""),
    unreadCount: room.unread_count,
    roomKind: room.room_kind,
    serverId: room.server_id ?? null,
    isPinned: room.is_pinned ?? false,
    hasActions: true,
    contact: {
      id: room.direct_user?.id || room.id,
      name: contactName,
      username: room.direct_user?.username ?? null,
      avatarUrl: withVersionedUrl(resolveMediaUrl(room.direct_user?.avatar_url ?? null), room.updated_at),
      bio: null,
      accent: "away",
      avatarFrom,
      avatarTo,
      verified: room.is_direct,
    },
  };
}

export function getChatSubtitleFromSummary(
  summary:
    | {
        content: string;
        attachments?: Message["attachments"];
        message_type?: string;
        deleted_at?: string | null;
      }
    | null
    | undefined,
  fallback = "",
) {
  if (!summary) return fallback;
  if (summary.deleted_at) return "Message deleted";
  return getChatSubtitleFromMessage(summary, fallback);
}

export function getChatSubtitleFromMessage(
  message: {
    content: string;
    attachments?: Message["attachments"];
    message_type?: string;
  },
  fallback = "",
) {
  const normalizedContent = message.content.trim();
  if (normalizedContent) {
    return normalizedContent;
  }

  const attachmentKind = message.attachments?.[0]?.kind ?? message.message_type;
  if (attachmentKind && attachmentKind in attachmentSubtitleByKind) {
    return attachmentSubtitleByKind[attachmentKind as keyof typeof attachmentSubtitleByKind];
  }

  return fallback;
}

export function mapMessageToUiMessage(
  message: Message,
  currentUserId: string,
  resolveMediaUrl: (path: string | null | undefined) => string | null,
  formatTime: (value: string) => string = defaultTimeFormatter,
): UiMessageModel {
  const attachment = (message.attachments ?? [])[0];
  const normalizedText = message.content.toLowerCase();
  const imageVariant =
    normalizedText.includes("beach") ? "beach" : normalizedText.includes("fruit") ? "fruit" : undefined;
  const attachmentKind = attachment?.kind;
  const kind =
    attachmentKind === "image" ||
    attachmentKind === "video" ||
    attachmentKind === "audio" ||
    attachmentKind === "voice_note" ||
    attachmentKind === "file"
      ? attachmentKind
      : imageVariant
        ? "image"
        : "text";

  const reactions = (message.reactions ?? [])
    .map((reaction) => ({
      emoji: reaction.emoji,
      count: reaction.count,
      reactedByViewer: Boolean(reaction.reacted_by_viewer),
    }))
    .filter((reaction) => reaction.count > 0)
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (a.reactedByViewer !== b.reactedByViewer) return Number(b.reactedByViewer) - Number(a.reactedByViewer);
      return a.emoji.localeCompare(b.emoji);
    });

  return {
    id: message.id,
    chatId: message.room_id,
    author: message.sender_id === currentUserId ? "me" : "contact",
    senderName: message.sender.display_name || message.sender.username,
    text: message.content,
    kind,
    mediaUrl: attachment?.url ? resolveMediaUrl(attachment.url) : null,
    fileName: attachment?.file_name ?? null,
    mimeType: attachment?.mime_type ?? null,
    sizeBytes: attachment?.size_bytes ?? null,
    imageVariant,
    sentAt: formatTime(message.created_at),
    isEdited: Boolean(message.updated_at && message.updated_at !== message.created_at),
    isDeleted: Boolean(message.deleted_at),
    deliveryState: null,
    reactions,
    replyTo: message.reply_to
      ? {
          id: message.reply_to.id,
          text: message.reply_to.content,
          senderName: message.reply_to.sender_display_name || "Reply",
        }
      : null,
    status:
      message.receipts.read_count > 0
        ? "read"
        : message.receipts.delivered_count > 0
          ? "delivered"
          : "sent",
  };
}

function defaultTimeFormatter(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
