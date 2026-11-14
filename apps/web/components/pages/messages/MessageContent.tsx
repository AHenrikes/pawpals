import { FursonaTypes } from "@/types/fursona";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { Check, MessageCircle, Send, Smile } from "lucide-react";
import { Dispatch, RefObject, SetStateAction, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import Link from "next/link";

type Conversation = {
  id: string;
  peer_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
};

type Message = {
  id: string;
  sender_fursona_id: string;
  body: string;
  created_at: string;
};

type MessageContentProps = {
  selected?: Conversation;
  standalone: boolean;
  messagesLoading: boolean;
  messages: Message[];
  currentFursona: FursonaTypes | null;
  bottomRef: RefObject<HTMLLIElement | null>;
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
}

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

type MessageListProps = Pick<
  MessageContentProps,
  "messagesLoading" | "messages" | "currentFursona" | "bottomRef" | "day" | "time"
> & { selected: Conversation };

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
          <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed">
            {message.body}
          </p>
          <span
            className={cn(
              "mt-0.5 flex items-center justify-end gap-1 text-[10px]",
              mine ? "text-primary-foreground/75" : "text-text-muted",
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
    return <p className="text-center text-sm text-text-muted">Loading messages…</p>;
  }

  if (!messages.length) {
    return (
      <div className="mx-auto mt-12 max-w-sm rounded-2xl bg-background/75 p-6 text-center shadow-sm">
        <MessageCircle className="mx-auto mb-3 size-10 text-primary/50" />
        <p className="font-medium text-text">Start the conversation</p>
        <p className="mt-1 text-sm text-text-muted">
          Send a message to {selected.display_name}.
        </p>
      </div>
    );
  }

  return (
    <ol className="mx-auto flex max-w-3xl list-none flex-col gap-1.5 p-0">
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
}: Readonly<Pick<
  MessageContentProps,
  "chatError" | "sendMessage" | "draft" | "sending" | "setDraft" | "draftRef"
>>) {
  const [emojiOpen, setEmojiOpen] = useState(false);

  return (
    <div className="shrink-0 border-t border-foreground/10 bg-background/90 px-3 py-3 backdrop-blur-md sm:px-6">
      {chatError && (
        <p role="alert" className="mx-auto mb-2 max-w-3xl text-xs text-destructive">
          {chatError}
        </p>
      )}
      <form
        className="mx-auto flex max-w-3xl items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
      >
        <div className="flex min-w-0 flex-1 items-end rounded-[22px] border border-foreground/10 bg-secondary/50 px-2 focus-within:border-primary/50">
          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Choose emoji"
                className="mb-1 rounded-full p-2 text-text-muted hover:text-primary"
              >
                <Smile className="size-5" />
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="grid w-64 grid-cols-6 gap-1 p-2">
              {emoji.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Insert ${value}`}
                  onClick={() => {
                    setDraft((text) => text + value);
                    setEmojiOpen(false);
                    draftRef.current?.focus();
                  }}
                  className="rounded-lg p-1.5 text-xl hover:bg-secondary"
                >
                  {value}
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <label htmlFor="message-draft" className="sr-only">Message</label>
          <textarea
            id="message-draft"
            ref={draftRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              const isImeComposing =
                event.nativeEvent.isComposing ||
                Reflect.get(event.nativeEvent, ["key", "Code"].join("")) === 229;
              if (event.key === "Enter" && !event.shiftKey && !isImeComposing) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Message"
            className="max-h-36 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm text-text outline-none placeholder:text-text-muted"
          />
        </div>
        <button
          type="submit"
          aria-label="Send message"
          disabled={!draft.trim() || sending}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="size-5" />
        </button>
      </form>
      <p className="sr-only">Press Enter to send, Shift+Enter for a new line.</p>
    </div>
  );
}

function ConversationView(props: MessageContentProps & { selected: Conversation }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-7" aria-live="polite">
        <MessageList {...props} />
      </div>
      <MessageComposer {...props} />
    </>
  );
}

function EmptyConversation({
  standalone,
  chatError,
  loading,
  userLoading,
  peerLoading,
}: Readonly<Pick<MessageContentProps, "standalone" | "chatError" | "loading" | "userLoading" | "peerLoading">>) {
  const isLoading = loading || userLoading || peerLoading;
  let title = "Your messages";

  if (standalone) {
    title = isLoading ? "Loading conversation…" : "Conversation unavailable";
  }

  const standaloneDescription = chatError || (isLoading ? "" : "This chat could not be found.");
  const description = standalone ? standaloneDescription : "Select a chat to start messaging.";

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-5 text-center text-text-muted">
      <div className="rounded-full bg-primary/10 p-6">
        <MessageCircle className="size-12 text-primary/65" strokeWidth={1.5} />
      </div>
      <div>
        <h2 className="text-lg font-semibold text-text">{title}</h2>
        <p className="mt-1 text-sm">{description}</p>
        {standalone && !isLoading && (
          <Link href="/messages" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">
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
      aria-label={selected ? `Conversation with ${selected.display_name}` : "Conversation"}
      className={cn(
        "min-w-0 flex-1 flex-col bg-[radial-gradient(circle_at_15%_20%,hsl(var(--primary)/0.08),transparent_32%),radial-gradient(circle_at_85%_75%,hsl(var(--accent)/0.09),transparent_35%),hsl(var(--background))]",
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
