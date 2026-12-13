import { MessageCircle } from "lucide-react";
import { Card } from "@repo/ui/card";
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
};

export default function MessageList({
  selected,
  messagesLoading,
  messages,
  currentFursona,
  day,
  time,
}: Readonly<MessageListProps>) {
  const isGroup = selected.id.startsWith("g_");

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

  return (
    <ol className="flex flex-col mx-auto w-full max-w-3xl gap-1.5 px-2 py-3 pb-22">
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const next = messages[index + 1];
        const messageDay = new Date(message.created_at).toDateString();
        const startsDay =
          !previous ||
          new Date(previous.created_at).toDateString() !== messageDay;
        const startsSenderRun =
          startsDay ||
          previous?.sender_fursona_id !== message.sender_fursona_id;

        const endsSenderRun =
          next?.sender_fursona_id !== message.sender_fursona_id ||
          new Date(next?.created_at ?? "").toDateString() !== messageDay;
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
          senderAvatarUrl = null;
        } else {
          senderAvatarUrl = selected.avatar_url;
        }

        return (
          <li key={message.id} data-message-date={message.created_at}>
            {startsDay && (
              <div className="my-4 text-center">
                <time
                  dateTime={message.created_at}
                  className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-text-muted backdrop-blur"
                >
                  {day(message.created_at)}
                </time>
              </div>
            )}

            <MessageRow
              message={message}
              mine={mine}
              senderName={senderName}
              senderAvatarUrl={senderAvatarUrl}
              showSenderName={isGroup && !mine && startsSenderRun}
              showAvatar={isGroup && endsSenderRun}
              timestamp={time(message.created_at)}
              animateOnEntry={index === messages.length - 1}
            />
          </li>
        );
      })}
    </ol>
  );
}
