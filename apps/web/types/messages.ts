import type { MessageAttachmentKind } from "@/lib/uploads/messageAttachments";

export type Conversation = {
  id: string;
  peer_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
  request_state?: "sent" | "received" | null;
  member_count?: number;
  request_has_message?: boolean;
  can_message?: boolean;
  blocked_by_me?: boolean;
  pinned_chat?: boolean;
  muted?: boolean;
  marked_unread?: boolean;
  last_read_at?: string | null;
  last_read_id?: string | null;
  can_block?: boolean;
};

export type Message = {
  id: string;
  sender_fursona_id: string;
  body: string;
  created_at: string;
  reply_to?: string | null;
  reply_sender_name?: string | null;
  edited_at?: string | null;
  pinned?: boolean;
  sender_name?: string;
  sender_avatar_url?: string | null;
  attachment_kind?: MessageAttachmentKind | null;
  reactions?: { emoji: string; count: number; mine: boolean }[];
};

export type AttachmentDraft = {
  file: File;
  kind: MessageAttachmentKind;
  token: string;
};
export type SendAttempt = {
  chatId: string;
  clientId: string;
  body: string;
  replyTarget?: string;
  attachment?: AttachmentDraft;
  fromDraft: boolean;
  draft: string;
  key: string;
};
export type SendStatus = {
  attempt: SendAttempt;
  state: "sending" | "sent" | "failed";
  error?: string;
};

export type InboxView = "all" | "unread" | "requests";
export type GroupInvitation = {
  group_id: string;
  name: string;
  inviter_name: string;
  created_at: string;
};
