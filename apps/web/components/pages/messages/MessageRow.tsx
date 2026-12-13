import { Check } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@repo/ui/message";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import MessageBubble from "./MessageBubble";
import type { Message as ChatMessage } from "./useMessagesPage";

export default function MessageRow({
  message,
  mine,
  senderName,
  senderAvatarUrl,
  showSenderName,
  showAvatar,
  timestamp,
}: Readonly<{
  message: ChatMessage;
  mine: boolean;
  senderName: string;
  senderAvatarUrl?: string | null;
  showSenderName: boolean;
  showAvatar: boolean;
  timestamp: string;
}>) {
  return (
    <Message align={mine ? "end" : "start"}>
      <MessageAvatar
        aria-hidden="true"
        className={cn(
          "size-8 group-has-data-[slot=message-footer]/message:-translate-y-5",
          !showAvatar && "invisible",
        )}
      >
        {showAvatar && (
          <FursonaAvatar
            size="sm"
            name={senderName}
            alt=""
            src={senderAvatarUrl}
          />
        )}
      </MessageAvatar>

      <MessageContent className="max-w-[85%] gap-1 sm:max-w-[75%]">
        <MessageHeader
          className={
            showSenderName ? "wrap-anywhere text-text-muted" : "sr-only"
          }
        >
          {mine ? "You" : senderName}
        </MessageHeader>

        <MessageBubble
          body={message.body}
          mine={mine}
          timestamp={timestamp}
          timestampDate={message.created_at}
        />
        {!/^https:\/\/static\d*\.klipy\.com\//i.test(message.body.trim()) && (
          <MessageFooter className="gap-1 text-text-muted">
            <time dateTime={message.created_at}>{timestamp}</time>
            {mine && (
              <>
                <span className="sr-only">Sent</span>
                <Check aria-hidden="true" className="size-3.5" />
              </>
            )}
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
}
