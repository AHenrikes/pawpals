import { FursonaTypes } from "@/types/fursona";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Check, MessageCircle, Send, Smile } from "lucide-react";
import { Dispatch, RefObject, SetStateAction, UIEvent, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  TypographyH2,
  TypographyLead,
  TypographyP,
  TypographySmall,
  TypographyXSmall,
} from "@repo/ui/typography";
import { type Conversation, Message } from "./MessagesPage";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@repo/ui/input-group";
import Link from "next/link";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";

type MessageContentProps = {
  selected?: Conversation;
  standalone: boolean;
  messagesLoading: boolean;
  messages: Message[];
  currentFursona: FursonaTypes | null;
  bottomRef: RefObject<HTMLLIElement | null>;
  onMessagesScroll: (event: UIEvent<HTMLDivElement>) => void;
  day: (date: string) => string;
  time: (date: string) => string;
  chatError: string;
  sendMessage: () => Promise<void>;
  draft: string;
  sending: boolean;
  setDraft: Dispatch<SetStateAction<string>>;
  draftRef: RefObject<HTMLTextAreaElement | null>;
  loading: boolean;
  userLoading: boolean;
  peerLoading: boolean;
  onRespondToRequest: (accept: boolean) => Promise<void>;
  requestBusy: boolean;
  hasOlderMessages: boolean;
  olderLoading: boolean;
  loadOlderMessages: () => Promise<void>;
  messageScrollerRef: RefObject<HTMLDivElement | null>;
};

type MessageListProps = Pick<
  MessageContentProps,
  | "messagesLoading"
  | "messages"
  | "currentFursona"
  | "bottomRef"
  | "day"
  | "time"
> & { selected: Conversation };

const emoji = [
  "😀",
  "😂",
  "🥰",
  "😍",
  "😊",
  "😎",
  "🥺",
  "😭",
  "😴",
  "🤔",
  "👋",
  "👍",
  "❤️",
  "🔥",
  "🎉",
  "🐾",
  "✨",
  "💜",
  "🌈",
  "👀",
  "🙏",
  "💯",
  "😸",
  "🐶",
];

function MessageRow({
  message,
  previous,
  isLast,
  mine,
  bottomRef,
  day,
  time,
}: Readonly<{
  message: Message;
  previous?: Message;
  isLast: boolean;
  mine: boolean;
  bottomRef: RefObject<HTMLLIElement | null>;
  day: MessageContentProps["day"];
  time: MessageContentProps["time"];
}>) {
  const newDay =
    !previous ||
    new Date(previous.created_at).toDateString() !==
      new Date(message.created_at).toDateString();

  return (
    <li key={message.id} ref={isLast ? bottomRef : undefined}>
      {newDay && (
        <div className="my-4 text-center">
          <span className="rounded-full bg-foreground/10 px-3 py-1 text-xs font-medium text-text-muted backdrop-blur">
            {day(message.created_at)}
          </span>
        </div>
      )}

      <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
        <div
          className={cn(
            "max-w-[85%] rounded-[18px] px-3.5 py-2 shadow-sm sm:max-w-[75%]",
            mine
              ? "rounded-br-md bg-primary text-primary-foreground"
              : "rounded-bl-md border border-foreground/5 bg-background text-text",
          )}
        >
          <TypographySmall className="text-inherit whitespace-pre-wrap wrap-break-word leading-relaxed">
            {message.body}
          </TypographySmall>

          <span
            className={cn(
              "mt-0.5 flex items-center justify-end gap-1 text-[10px]",
              mine ? "text-primary-foreground" : "text-text-muted",
            )}
          >
            {time(message.created_at)}

            {mine && <Check aria-label="Sent" className="size-3.5" />}
          </span>
        </div>
      </div>
    </li>
  );
}

function MessageList({
  messagesLoading,
  messages,
  currentFursona,
  bottomRef,
  day,
  time,
  selected,
}: MessageListProps) {
  if (messagesLoading && !messages.length) {
    return (
      <div className="grid place-content-center py-4">
        <TypographySmall className="text-text-muted">
          Loading messages…
        </TypographySmall>
      </div>
    );
  }

  if (!messages.length) {
    return (
      <Card
        variant="rounded"
        className="mx-auto mt-12 max-w-sm border-0 bg-background/75 p-6 text-center shadow-sm"
      >
        <MessageCircle className="mx-auto mb-3 size-10 text-primary/50" />

        <TypographyLead className="text-text">
          Start the conversation
        </TypographyLead>

        <TypographySmall className="mt-1 text-sm text-text-muted">
          {selected.id.startsWith("g_")
            ? "Say hello to the group."
            : `Send a message to ${selected.display_name}.`}
        </TypographySmall>
      </Card>
    );
  }

  return (
    <ol className="flex flex-col max-w-3xl mt-6 gap-1.5 mx-auto list-none p-0 md:mt-0">
      {messages.map((message, index) => (
        <MessageRow
          key={message.id}
          message={message}
          previous={messages[index - 1]}
          isLast={index === messages.length - 1}
          mine={message.sender_fursona_id === currentFursona?.id}
          bottomRef={bottomRef}
          day={day}
          time={time}
        />
      ))}
    </ol>
  );
}

function MessageComposer({
  chatError,
  sendMessage,
  draft,
  sending,
  setDraft,
  draftRef,
}: Readonly<
  Pick<
    MessageContentProps,
    "chatError" | "sendMessage" | "draft" | "sending" | "setDraft" | "draftRef"
  >
>) {
  const [emojiOpen, setEmojiOpen] = useState(false);

  return (
    <div className="shrink-0 border-t border-foreground/10 p-2">
      {chatError && (
        <TypographySmall
          role="alert"
          className="mx-auto mb-2 max-w-3xl text-destructive"
        >
          {chatError}
        </TypographySmall>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
        className="mx-auto flex max-w-3xl gap-2"
      >
        <label htmlFor="message-draft" className="sr-only">
          Message
        </label>

        <InputGroup className="flex min-w-0 p-1 px-2 rounded-full">
          <InputGroupAddon>
            <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
              <PopoverTrigger
                aria-label="Choose emoji"
                className="hover:text-text"
              >
                <Smile />
              </PopoverTrigger>

              <PopoverContent
                side="top"
                align="start"
                className="grid grid-cols-6 gap-1 p-2 mb-4"
              >
                {emoji.map((value) => (
                  <Button
                    key={value}
                    variant={"ghost"}
                    aria-label={`Insert ${value}`}
                    onClick={() => {
                      setDraft((text) => text + value);
                      setEmojiOpen(false);
                      draftRef.current?.focus();
                    }}
                    className="rounded-full p-2 text-2xl hover:bg-secondary"
                  >
                    {value}
                  </Button>
                ))}
              </PopoverContent>
            </Popover>
          </InputGroupAddon>

          <InputGroupTextarea
            id="message-draft"
            name="message"
            ref={draftRef}
            value={draft}
            enterKeyHint="send"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              const isImeComposing =
                event.nativeEvent.isComposing ||
                Reflect.get(event.nativeEvent, ["key", "Code"].join("")) ===
                  229;
              if (event.key === "Enter" && !event.shiftKey && !isImeComposing) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Message"
            className="max-h-36 min-h-10"
          />

          <Button
            size={"icon-lg"}
            aria-label="Send message"
            disabled={!draft.trim() || sending}
            className="w-fit h-fit p-2 bg-transparent text-text rounded-full"
          >
            <Send />
          </Button>
        </InputGroup>
      </form>

      <TypographyP className="sr-only">
        Press Enter to send, Shift+Enter for a new line.
      </TypographyP>
    </div>
  );
}

function ConversationView(
  props: MessageContentProps & { selected: Conversation },
) {
  const { selected, messageScrollerRef } = props;
  const requestReceived = selected.request_state === "received";
  const requestSent =
    selected.request_state === "sent" && Boolean(selected.last_message);
  return (
    <>
      {selected.id.startsWith("g_") && !props.standalone && (
        <header className="border-b border-border px-4 py-3">
          <TypographyH2 className="text-base">
            {selected.display_name}
          </TypographyH2>
          <TypographyXSmall className="text-text-muted">
            {selected.member_count ?? 0} members
          </TypographyXSmall>
        </header>
      )}

      {props.chatError && (requestReceived || requestSent) && (
        <TypographyP
          role="alert"
          className="px-4 py-2 text-sm text-destructive"
        >
          {props.chatError}
        </TypographyP>
      )}

      {requestSent && (
        <TypographyP
          className="border-b border-border bg-secondary/40 px-4 py-3 text-sm text-text-muted"
          role="status"
        >
          Request sent. You can message again after {selected.display_name}{" "}
          accepts.
        </TypographyP>
      )}

      <div
        ref={messageScrollerRef}
        className="relative min-h-0 flex-1 overflow-y-auto px-2 py-5 sm:px-7"
        aria-live="polite"
        onScroll={props.onMessagesScroll}
      >
        {props.hasOlderMessages && (
          <div className="text-center pt-12 md:pt-0">
            <Button
              variant="outline"
              disabled={props.olderLoading}
              onClick={() => void props.loadOlderMessages()}
            >
              {props.olderLoading
                ? "Loading older messages…"
                : "Load older messages"}
            </Button>
          </div>
        )}
        <MessageList {...props} />

        {requestReceived && (
          <Card
            variant="rounded"
            className="absolute left-0 bottom-0 space-y-4 px-4 py-3 bg-secondary/40 text-sm rounded-none"
            role="status"
          >
            <TypographyP className="font-medium">
              Message request from {selected.display_name}
            </TypographyP>

            <TypographyP className="text-text-muted">
              Accept to reply, or decline to remove this conversation.
            </TypographyP>

            <div className="grid grid-cols-2 gap-4">
              <Button
                variant={"primary"}
                disabled={props.requestBusy}
                onClick={() => void props.onRespondToRequest(true)}
                className="min-h-11 rounded-lg px-4"
              >
                Accept
              </Button>

              <Button
                variant="outline"
                disabled={props.requestBusy}
                onClick={() => void props.onRespondToRequest(false)}
                className="min-h-11 rounded-lg px-4"
              >
                Decline
              </Button>
            </div>
          </Card>
        )}
      </div>

      {!requestReceived && !requestSent && <MessageComposer {...props} />}
    </>
  );
}

function EmptyConversation({
  standalone,
  chatError,
  loading,
  userLoading,
  peerLoading,
}: Readonly<
  Pick<
    MessageContentProps,
    "standalone" | "chatError" | "loading" | "userLoading" | "peerLoading"
  >
>) {
  const isLoading = loading || userLoading || peerLoading;
  let title = "Your messages";

  if (standalone) {
    title = isLoading ? "Loading conversation…" : "Conversation unavailable";
  }

  const standaloneDescription =
    chatError || (isLoading ? "" : "This chat could not be found.");
  const description = standalone
    ? standaloneDescription
    : "Select a chat to start messaging.";

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-5 text-center text-text-muted">
      <Card
        variant="rounded"
        className="rounded-full border-0 bg-primary/10 p-6"
      >
        <MessageCircle className="size-12 text-primary/65" strokeWidth={1.5} />
      </Card>

      <div>
        <TypographyH2 className="text-lg text-text">{title}</TypographyH2>

        <TypographyP className="mt-1 text-sm">{description}</TypographyP>

        {standalone && !isLoading && (
          <Link
            href="/messages"
            className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
          >
            Back to chats
          </Link>
        )}
      </div>
    </div>
  );
}

export default function MessageContent(props: Readonly<MessageContentProps>) {
  const { selected, standalone } = props;

  return (
    <section
      aria-label={
        selected ? `Conversation with ${selected.display_name}` : "Conversation"
      }
      className={cn(
        "h-svh min-w-0 flex-1 flex-col md:h-auto",
        standalone ? "flex" : "hidden md:flex",
      )}
    >
      {selected ? (
        <ConversationView {...props} selected={selected} />
      ) : (
        <EmptyConversation {...props} />
      )}
    </section>
  );
}
