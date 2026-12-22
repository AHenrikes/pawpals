import { Fragment, useMemo } from "react";
import { MessageCircle } from "lucide-react";
import { Card } from "@repo/ui/card";
import { MessageGroup } from "@repo/ui/message";
import { TypographyLead, TypographySmall } from "@repo/ui/typography";
import type { FursonaTypes } from "@/types/fursona";
import type { Conversation, Message } from "./useMessagesPage";
import MessageRow from "./MessageRow";

export type MessageListProps = {
  selected: Conversation;
  messagesLoading: boolean;
  messages: Message[];
  currentFursona: Pick<
    FursonaTypes,
    "id" | "display_name" | "avatar_url"
  > | null;
  day: (date: string) => string;
  time: (date: string) => string;
  onAction: (
    id: string,
    action: "edit" | "delete" | "pin" | "unpin",
    body?: string,
  ) => Promise<void>;
  onForward: (message: Message) => void;
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  selectedMessages: string[];
  onReaction: (
    messageId: string,
    emoji: string,
    active: boolean,
  ) => Promise<void>;
  onReport: (messageId: string) => void;
  onJump: (messageId: string) => void;
  unreadMessageId?: string;
  onToggleSelection: (id: string) => void;
};

const messageGroupWindow = 1 * 60 * 1000;
const sameMessageGroup = (a: Message | undefined, b: Message | undefined) => {
  if (!a || !b) return false;
  return (
    a.sender_fursona_id === b.sender_fursona_id &&
    new Date(a.created_at).toDateString() ===
      new Date(b.created_at).toDateString() &&
    Math.abs(
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    ) <= messageGroupWindow
  );
};

export default function MessageList({
  selected,
  messagesLoading,
  messages,
  currentFursona,
  day,
  time,
  onAction,
  onForward,
  onReply,
  onEdit,
  onReaction,
  onReport,
  onJump,
  unreadMessageId,
  selectedMessages,
  onToggleSelection,
}: Readonly<MessageListProps>) {
  const isGroup = selected.id.startsWith("g_");
  const messagesById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages],
  );

  if (messagesLoading && !messages.length) {
    return (
      <div className="grid place-content-center h-full">
        <TypographySmall className="text-text-muted">
          Loading messages…
        </TypographySmall>
      </div>
    );
  }

  if (!messages.length) {
    return (
      <Card className="grid place-content-center h-full text-center">
        <MessageCircle className="mx-auto mb-3 size-10 text-primary/50" />

        <TypographyLead className="text-text">
          Start the conversation
        </TypographyLead>

        <TypographySmall className="mt-1 text-sm text-text-muted">
          {isGroup
            ? "Say hello to the group."
            : `Send a message to ${selected.display_name}.`}
        </TypographySmall>
      </Card>
    );
  }

  const groupedMessages: Array<Array<{ message: Message; index: number }>> = [];
  messages.forEach((message, index) => {
    const previous = messages[index - 1];
    if (!sameMessageGroup(previous, message)) groupedMessages.push([]);
    groupedMessages.at(-1)?.push({ message, index });
  });

  return (
    <ol
      data-message-groups
      className="flex flex-col mx-auto w-full max-w-3xl gap-1.5 px-2 py-3"
    >
      {groupedMessages.map((group) => {
        const first = group[0];
        if (!first) return null;
        const { message: firstMessage, index: firstIndex } = first;
        const messageDay = new Date(firstMessage.created_at).toDateString();
        const startsDay =
          firstIndex === 0 ||
          new Date(
            messages[firstIndex - 1]?.created_at ?? "",
          ).toDateString() !== messageDay;

        return (
          <li key={firstMessage.id} data-message-date={firstMessage.created_at}>
            {startsDay && (
              <div className="my-4 text-center">
                <time
                  dateTime={firstMessage.created_at}
                  className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-text-muted backdrop-blur"
                >
                  {day(firstMessage.created_at)}
                </time>
              </div>
            )}

            <MessageGroup className="gap-1.5">
              {group.map(({ message, index }) => {
                const repliedTo = message.reply_to
                  ? messagesById.get(message.reply_to)
                  : undefined;
                const next = messages[index + 1];
                const endsMessageGroup = !sameMessageGroup(message, next);
                const startsMessageGroup = index === firstIndex;
                const mine = message.sender_fursona_id === currentFursona?.id;
                let senderName: string;

                if (mine) {
                  senderName = currentFursona.display_name;
                } else if (isGroup) {
                  senderName = message.sender_name || "Group member";
                } else {
                  senderName = selected.display_name;
                }
                let senderAvatarUrl: string | null;
                if (mine) {
                  senderAvatarUrl = currentFursona.avatar_url;
                } else if (isGroup) {
                  senderAvatarUrl = message.sender_avatar_url ?? null;
                } else {
                  senderAvatarUrl = selected.avatar_url;
                }

                let replySenderName: string | undefined;
                if (isGroup && message.reply_to) {
                  replySenderName =
                    repliedTo?.sender_fursona_id === currentFursona?.id
                      ? "You"
                      : (repliedTo?.sender_name ??
                        message.reply_sender_name ??
                        "Group member");
                }

                return (
                  <Fragment key={message.id}>
                    {unreadMessageId === message.id && (
                      <p className="border-t border-primary/60 pt-1 text-center text-xs font-medium text-text-muted">
                        New messages
                      </p>
                    )}
                    <MessageRow
                      chatId={selected.id}
                      actor={currentFursona?.id}
                      onReaction={onReaction}
                      onReport={onReport}
                      onJump={onJump}
                      message={message}
                      mine={mine}
                      senderName={senderName}
                      senderAvatarUrl={senderAvatarUrl}
                      showSenderName={isGroup && !mine && startsMessageGroup}
                      showAvatar={isGroup && endsMessageGroup}
                      timestamp={time(message.created_at)}
                      animateOnEntry={index === messages.length - 1}
                      showTimestamp={endsMessageGroup}
                      onAction={onAction}
                      onForward={onForward}
                      onReply={onReply}
                      onEdit={onEdit}
                      selected={selectedMessages.includes(message.id)}
                      selectionMode={selectedMessages.length > 0}
                      onToggleSelection={onToggleSelection}
                      replyPreview={repliedTo?.body}
                      replySenderName={replySenderName}
                    />
                  </Fragment>
                );
              })}
            </MessageGroup>
          </li>
        );
      })}
    </ol>
  );
}
