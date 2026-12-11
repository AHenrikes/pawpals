import { FursonaTypes } from "@/types/fursona";
import {
  ArrowBigUpDashIcon,
  Check,
  MessageCircle,
  PlusIcon,
} from "lucide-react";
import { useEffect, Dispatch, RefObject, SetStateAction, UIEvent } from "react";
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
import { toast } from "@repo/ui/sonner";
import {
  AnimatedEmoji,
  emojiTokenPattern,
  getMessageBodyInfo,
} from "./media-picker/EmojiProvider";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { useMessagePresence } from "@/providers/MessagePresenceProvider";
import MessageActionsMenu from "./MessageActionsMenu";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import MediaPicker from "./media-picker/MediaPicker";

const klipyMediaPattern = /^https:\/\/static\d*\.klipy\.com\//i;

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
  sendMedia: (mediaUrl: string) => Promise<void>;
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
  onCloseChat: () => void;
  onClearChat: () => Promise<void>;
  onOpenInfo: () => void;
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

function MessageBody({ body }: Readonly<{ body: string }>) {
  const { reduceMotion } = useAppPreferences();
  if (klipyMediaPattern.test(body.trim())) {
    if (reduceMotion)
      return (
        <a
          href={body.trim()}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center underline"
        >
          Open shared GIF or sticker (animated)
        </a>
      );
    return (
      <span className="block overflow-hidden rounded-xl">
        <img
          src={body.trim()}
          width={256}
          height={256}
          loading="lazy"
          decoding="async"
          alt="Shared sticker or GIF"
          className="aspect-square w-64 max-w-full object-contain"
        />
      </span>
    );
  }

  const { parts, emojiCount, emojiOnly } = getMessageBodyInfo(body);
  let emojiSize = "size-9 text-3xl";
  if (emojiCount === 1) emojiSize = "size-20 text-7xl";
  else if (emojiCount === 2) emojiSize = "size-14 text-5xl";
  const emojiClassName = emojiOnly ? emojiSize : "size-5 text-xl";

  return (
    <span
      className={cn(
        "whitespace-pre-wrap wrap-break-word leading-relaxed",
        emojiOnly && "flex flex-wrap items-center gap-1",
      )}
    >
      {parts.map((part, index) => {
        if (emojiTokenPattern.test(part)) {
          return (
            <AnimatedEmoji
              key={`${part}-${index}`}
              value={part}
              className={emojiClassName}
            />
          );
        }

        return <span key={`${part}-${index}`}>{part}</span>;
      })}
    </span>
  );
}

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
  const { emojiOnly } = getMessageBodyInfo(message.body);
  const mediaOnly = klipyMediaPattern.test(message.body.trim());
  let messageTone =
    "rounded-bl-md border border-foreground/5 bg-background text-text";

  if (emojiOnly || mediaOnly) {
    messageTone = "border-0 bg-transparent p-0 shadow-none";
  } else if (mine) {
    messageTone = "rounded-br-md bg-primary text-primary-foreground";
  }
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
            messageTone,
          )}
        >
          <TypographySmall className="text-inherit">
            <MessageBody body={message.body} />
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
  sendMessage,
  sendMedia,
  draft,
  setDraft,
  draftRef,
  sending,
}: Readonly<
  Pick<
    MessageContentProps,
    | "chatError"
    | "sendMessage"
    | "sendMedia"
    | "draft"
    | "sending"
    | "setDraft"
    | "draftRef"
  >
>) {
  return (
    <div className="shrink-0 p-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
        className="mx-auto flex gap-2"
      >
        <label htmlFor="message-draft" className="sr-only">
          Message
        </label>

        <InputGroup className="flex min-w-0 gap-2 px-2 py-1 border-none rounded">
          <InputGroupAddon>
            <Button
              type="button"
              size={"icon"}
              variant={"ghost"}
              aria-label="Add files/content"
              disabled
              title="File attachments are not available yet"
              className="size-11 shrink-0"
            >
              <PlusIcon />
            </Button>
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

          <div className="flex gap-0">
            <InputGroupAddon align={"inline-end"}>
              <MediaPicker
                onSelect={(selection) => {
                  if (selection.kind === "emoji") {
                    setDraft((text) => text + selection.value);
                    draftRef.current?.focus();
                    return;
                  }

                  void sendMedia(selection.value);
                }}
              />
            </InputGroupAddon>

            <InputGroupAddon align={"inline-end"}>
              <Button
                type="submit"
                disabled={sending || !draft.trim()}
                size={"icon"}
                variant={"primary"}
                aria-label="Send message"
                className="size-11 shrink-0"
              >
                <ArrowBigUpDashIcon />
              </Button>
            </InputGroupAddon>
          </div>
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
  const presence = useMessagePresence(selected.peer_id);
  const requestReceived = selected.request_state === "received";
  const requestSent =
    selected.request_state === "sent" && Boolean(selected.last_message);

  return (
    <>
      {/* {!props.standalone && selected.id.startsWith("g_") && (
        <header className="flex items-center justify-between h-13 shrink-0 px-1 border-b border-border/60">
          <Button
            type="button"
            variant="ghost"
            onClick={props.onOpenInfo}
            className="min-w-0 flex-col w-full h-auto min-h-16 items-start gap-1 whitespace-normal hover:bg-transparent"
          >
            <span className="font-bold wrap-anywhere">
              {selected.display_name}
            </span>

            <TypographyXSmall className="text-text-muted">
              {selected.member_count ?? 0} members
            </TypographyXSmall>
          </Button>

          <MessageActionsMenu
            username={selected.username}
            onClose={props.onCloseChat}
            onClear={props.onClearChat}
          />
        </header>
      )}

      {!props.standalone && !selected.id.startsWith("g_") && (
        <header className="flex items-center justify-between h-13 shrink-0 px-1 border-b border-border/60">
          <Button
            aria-label="Open profile"
            variant={"ghost"}
            onClick={props.onOpenInfo}
            className="flex w-full h-full justify-start items-center gap-2 hover:bg-transparent"
          >
            <FursonaAvatar
              size={"sm"}
              name={selected.display_name}
              src={selected.avatar_url}
            />

            <span className="flex flex-col min-w-0 text-start">
              <span className="block truncate leading-4">
                {selected.display_name}
              </span>
 
              <TypographyXSmall className="text-text-muted">
                {presence === "online" ? "Online" : "Status unavailable"}
              </TypographyXSmall>
            </span>
          </Button>

          <MessageActionsMenu
            username={selected.username}
            onClose={props.onCloseChat}
            onClear={props.onClearChat}
          />
        </header>
      )} */}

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
        aria-live="polite"
        onScroll={props.onMessagesScroll}
        className="relative min-h-0 flex-1 px-2 pb-4 pt-4 overflow-y-auto overscroll-contain"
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
  useEffect(() => {
    if (props.chatError) toast.error(props.chatError);
  }, [props.chatError]);

  return (
    <section
      aria-label={
        selected ? `Conversation with ${selected.display_name}` : "Conversation"
      }
      className={cn(
        "min-h-0 min-w-0 flex-1 flex-col",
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
