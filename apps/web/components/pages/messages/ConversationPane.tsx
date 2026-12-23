"use client";

import Link from "next/link";
import { ArrowDown, MessageCircle } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type UIEvent,
} from "react";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { cn } from "@repo/ui/lib/utils";
import { toast } from "@repo/ui/sonner";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { TypographyH2, TypographyP } from "@repo/ui/typography";
import { type Conversation, Message } from "@/types/messages";
import MessageList, { type MessageListProps } from "./MessageList";
import MessageComposer, {
  type MessageComposerProps,
} from "./composer/MessageComposer";
import MessageHeader, { type MessageHeaderActions } from "./MessageHeader";
import ConversationInfoPanel from "./conversation-info/ConversationInfoPanel";
import ForwardMessageDialog from "./ForwardMessageDialog";
import ConversationLibrary from "./ConversationLibrary";
import ReportMessageDialog from "./ReportMessageDialog";
import { api } from "@/lib/api/api-client";

type ConversationPaneProps = MessageComposerProps &
  Omit<MessageHeaderActions, "onOpenInfo" | "onSafetyUpdated"> &
  Omit<
    MessageListProps,
    | "selected"
    | "onAction"
    | "onForward"
    | "onReply"
    | "onEdit"
    | "onToggleSelection"
    | "selectedMessages"
    | "onJump"
    | "onReport"
    | "unreadMessageId"
  > & {
    selected?: Conversation;
    standalone: boolean;
    atBottom: boolean;
    setAtBottom: (value: boolean) => void;
    onChatPreferences: (settings: {
      pinned?: boolean;
      muted?: boolean;
      marked_unread?: boolean;
    }) => Promise<void>;
    onMessagesScroll: (event: UIEvent<HTMLDivElement>) => void;
    chatError: string;
    loading: boolean;
    userLoading: boolean;
    onRespondToRequest: (accept: boolean) => Promise<void>;
    requestBusy: boolean;
    hasOlderMessages: boolean;
    olderLoading: boolean;
    loadOlderMessages: () => Promise<void>;
    loadConversation: () => Promise<unknown>;
    setMessageScroller: (element: HTMLDivElement | null) => void;
    container?: HTMLElement | null;
    messageAction: (
      id: string,
      action: "edit" | "delete" | "pin" | "unpin",
      body?: string,
    ) => Promise<void>;
    forwardMessage: (destination: string, message: Message) => Promise<void>;
    replyTo: Message | null;
    setReplyTo: (message: Message | null) => void;
    startEdit: (message: Message) => void;
  };

function ConversationView({
  selected,
  messages,
  currentFursona,
  standalone,
  atBottom,
  setAtBottom,
  onChatPreferences,
  onReaction,
  onCloseChat,
  onClearChat,
  loadConversation,
  setMessageScroller,
  onMessagesScroll,
  hasOlderMessages,
  olderLoading,
  loadOlderMessages,
  messagesLoading,
  day,
  time,
  requestBusy,
  onRespondToRequest,
  container,
  sendMessage,
  sendMedia,
  draft,
  sending,
  personaName,
  enterToSend,
  attachment,
  selectAttachment,
  clearAttachment,
  sendStatus,
  retrySend,
  dismissSendStatus,
  setDraft,
  messageAction,
  forwardMessage,
  replyTo,
  setReplyTo,
  startEdit,
  editMessage,
  editText,
  setEditText,
  editBusy,
  cancelEdit,
  saveEdit,
}: Omit<ConversationPaneProps, "chatError"> & { selected: Conversation }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [reportId, setReportId] = useState<string>();
  const [contextMessages, setContextMessages] = useState<Message[]>();
  const [jumpTarget, setJumpTarget] = useState<string>();
  const displayedMessages = contextMessages ?? messages;
  const hasMessages = displayedMessages.length > 0;
  const [unreadMessageId] = useState(() => {
    if (!selected.unread_count && !selected.marked_unread) return undefined;
    return (
      messages.find(
        (message) =>
          message.sender_fursona_id !== currentFursona?.id &&
          (!selected.last_read_at ||
            message.created_at > selected.last_read_at ||
            (message.created_at === selected.last_read_at &&
              selected.last_read_id &&
              message.id > selected.last_read_id)),
      )?.id ?? messages.at(-1)?.id
    );
  });
  const [selectedMessages, setSelectedMessages] = useState<string[]>([]);
  const [forwarding, setForwarding] = useState<{
    messages: Message[];
    bulk?: boolean;
  }>();
  const forwardTrigger = useRef<HTMLElement | null>(null);
  const selectedMessageRows = displayedMessages.filter((message) =>
    selectedMessages.includes(message.id),
  );
  const openForwarding = (messages: Message[], bulk = false) => {
    if (!messages.length) return;
    forwardTrigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setForwarding({ messages, bulk });
  };
  const deleteSelectedMessages = async () => {
    if (
      !window.confirm(
        `Delete ${selectedMessages.length} selected messages for you?`,
      )
    )
      return;
    try {
      await Promise.all(
        selectedMessages.map((id) => messageAction(id, "delete")),
      );
      setSelectedMessages([]);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };
  const copySelectedMessages = async () => {
    try {
      await navigator.clipboard.writeText(
        selectedMessageRows.map((message) => message.body).join("\n"),
      );
      toast.success("Selected messages copied");
    } catch {
      toast.error("Could not copy selected messages");
    }
  };
  const [historyScrolling, setHistoryScrolling] = useState(false);
  const scrollIdle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const header = useRef<HTMLDivElement>(null);
  const history = useRef<HTMLDivElement | null>(null);
  const setHistory = useCallback(
    (element: HTMLDivElement | null) => {
      history.current = element;
      setMessageScroller(element);
    },
    [setMessageScroller],
  );
  const jumpToMessage = async (id: string) => {
    setAtBottom(false);
    if (!displayedMessages.some((message) => message.id === id)) {
      const page = await api.get<{ messages: Message[] }>(
        `/api/social/messages/${selected.id}/details?mode=context&message=${encodeURIComponent(id)}`,
      );
      if (!page.messages.some((message) => message.id === id))
        throw new Error("This message is unavailable.");
      setContextMessages([...page.messages].reverse());
      setSelectedMessages([]);
    }
    setJumpTarget(id);
  };
  const jumpToLatest = () => {
    setJumpTarget(undefined);
    setContextMessages(undefined);
    setSelectedMessages([]);
    setAtBottom(true);
    requestAnimationFrame(() => {
      if (history.current)
        history.current.scrollTop = history.current.scrollHeight;
    });
  };

  useLayoutEffect(() => {
    const element = header.current;
    const pane = element?.parentElement;
    if (!element || !pane) return;

    const reserveHeaderSpace = () => {
      pane.style.setProperty(
        "--message-header-height",
        `${element.offsetHeight}px`,
      );
    };
    reserveHeaderSpace();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reserveHeaderSpace);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const scroller = history.current;
    if (!atBottom || contextMessages || !scroller || !window.ResizeObserver)
      return;

    let previousHeight = scroller.clientHeight;
    let previousContentHeight = scroller.scrollHeight;
    const observer = new ResizeObserver(() => {
      const height = scroller.clientHeight;
      const contentHeight = scroller.scrollHeight;
      if (height === previousHeight && contentHeight === previousContentHeight)
        return;
      previousHeight = height;
      previousContentHeight = contentHeight;
      scroller.scrollTop = contentHeight;
    });
    observer.observe(scroller);
    const messageDays = scroller.querySelector(":scope > ol");
    if (messageDays) observer.observe(messageDays);
    return () => observer.disconnect();
  }, [atBottom, contextMessages, hasMessages]);

  useEffect(() => {
    if (!jumpTarget) return;
    const frame = requestAnimationFrame(() => {
      const row = history.current?.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(jumpTarget)}"]`,
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center" });
      setJumpTarget(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [jumpTarget]);
  useEffect(
    () => () => {
      if (scrollIdle.current) clearTimeout(scrollIdle.current);
    },
    [],
  );
  const handleHistoryScroll = (event: UIEvent<HTMLDivElement>) => {
    if (!contextMessages) onMessagesScroll(event);
    setHistoryScrolling(true);
    if (scrollIdle.current) clearTimeout(scrollIdle.current);
    scrollIdle.current = setTimeout(() => setHistoryScrolling(false), 700);
  };
  const reducedMotion = useReducedMotion();
  const newest = messages.at(-1);
  const ownId = currentFursona?.id;
  const previousNewest = useRef<typeof newest>(undefined);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    const previous = previousNewest.current;
    previousNewest.current = newest;
    if (
      !previous ||
      !newest ||
      previous.id === newest.id ||
      newest.created_at < previous.created_at ||
      newest.sender_fursona_id === ownId
    )
      return;
    const sender = newest.sender_name || selected.display_name;
    setAnnouncement(`New message from ${sender}: ${newest.body}`);
  }, [newest, ownId, selected.display_name]);
  const requestReceived =
    selected.request_state === "received" && selected.can_message !== false;
  const requestSent =
    selected.request_state === "sent" &&
    (selected.request_has_message ?? Boolean(selected.last_message));

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col pt-[var(--message-header-height,4rem)]">
      <div
        ref={header}
        className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-linear-to-b from-background via-background/95 to-transparent p-2"
      >
        <MessageHeader
          key={selected.id}
          selected={selected}
          standalone={standalone}
          onCloseChat={onCloseChat}
          onClearChat={onClearChat}
          onSafetyUpdated={loadConversation}
          onOpenInfo={() => setInfoOpen(true)}
          onOpenLibrary={() => setLibraryOpen(true)}
          onChatPreferences={onChatPreferences}
        />
      </div>

      <div className="flex min-h-0 min-w-0 flex-1">
        <motion.div
          layout={reducedMotion ? false : "size"}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { layout: { duration: 0.24, ease: [0.32, 0.72, 0, 1] } }
          }
          className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {requestSent && (
            <TypographyP
              className="border-b border-border bg-secondary/40 px-4 py-3 text-sm text-text-muted"
              role="status"
            >
              Request sent. You can message again after {selected.display_name}{" "}
              accepts.
            </TypographyP>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col">
            <section
              ref={setHistory}
              onScroll={handleHistoryScroll}
              data-scrolling={historyScrolling || undefined}
              className="group/history min-h-0 flex-1 scroll-pt-12 overflow-y-auto overscroll-contain scrollbar-hide [overflow-anchor:none]"
              aria-label="Message history"
            >
              {hasOlderMessages && !contextMessages && (
                <div className="p-3 text-center">
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={olderLoading}
                    onClick={() =>
                      void loadOlderMessages().catch((error: unknown) =>
                        toast.error(getErrorMessage(error)),
                      )
                    }
                  >
                    {olderLoading
                      ? "Loading older messages…"
                      : "Load older messages"}
                  </Button>
                </div>
              )}

              <MessageList
                selected={selected}
                messages={displayedMessages}
                unreadMessageId={contextMessages ? undefined : unreadMessageId}
                messagesLoading={messagesLoading}
                currentFursona={currentFursona}
                day={day}
                time={time}
                onAction={messageAction}
                onForward={(message) => openForwarding([message])}
                onReaction={onReaction}
                onReport={setReportId}
                onJump={(id) =>
                  void jumpToMessage(id).catch((cause) =>
                    toast.error(getErrorMessage(cause)),
                  )
                }
                onReply={(message) => {
                  if (contextMessages) jumpToLatest();
                  setReplyTo(message);
                }}
                onEdit={(message) => {
                  if (contextMessages) jumpToLatest();
                  startEdit(message);
                }}
                selectedMessages={selectedMessages}
                onToggleSelection={(id) =>
                  setSelectedMessages((current) =>
                    current.includes(id)
                      ? current.filter((value) => value !== id)
                      : [...current, id],
                  )
                }
              />
            </section>

            {(!atBottom || contextMessages) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-2 z-10 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size={"icon-sm"}
                  className="pointer-events-auto rounded-full bg-background/60 border-border/40 text-text-muted backdrop-blur-blur shadow-md"
                  aria-label="Jump to latest message"
                  onClick={jumpToLatest}
                >
                  <ArrowDown aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          {requestReceived && (
            <Card
              variant="rounded"
              className="shrink-0 space-y-4 rounded-none bg-secondary/40 px-4 py-3 text-sm"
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
                  disabled={requestBusy}
                  onClick={() => void onRespondToRequest(true)}
                  className="min-h-11 rounded-lg px-4"
                >
                  Accept
                </Button>

                <Button
                  variant="outline"
                  disabled={requestBusy}
                  onClick={() => void onRespondToRequest(false)}
                  className="min-h-11 rounded-lg px-4"
                >
                  Decline
                </Button>
              </div>
            </Card>
          )}

          <output className="sr-only">{announcement}</output>

          {selected.can_message === false && (
            <output className="shrink-0 p-4 text-sm text-text-muted">
              {selected.blocked_by_me
                ? "You blocked messages from this account."
                : "Sending messages is unavailable."}
            </output>
          )}

          {(!contextMessages || selectedMessages.length > 0) &&
            (selectedMessages.length > 0 ||
              editMessage ||
              (selected.can_message !== false &&
                !requestReceived &&
                !requestSent)) && (
              <MessageComposer
                sendMessage={sendMessage}
                sendMedia={sendMedia}
                draft={draft}
                sending={sending}
                personaName={personaName}
                enterToSend={enterToSend}
                attachment={attachment}
                selectAttachment={selectAttachment}
                clearAttachment={clearAttachment}
                sendStatus={sendStatus}
                retrySend={retrySend}
                dismissSendStatus={dismissSendStatus}
                setDraft={setDraft}
                replyTo={replyTo}
                onCancelReply={() => setReplyTo(null)}
                editMessage={editMessage}
                editText={editText}
                setEditText={setEditText}
                editBusy={editBusy}
                cancelEdit={cancelEdit}
                saveEdit={saveEdit}
                selection={{
                  messages: selectedMessageRows,
                  onDelete: deleteSelectedMessages,
                  onCopy: copySelectedMessages,
                  onForward: () => openForwarding(selectedMessageRows, true),
                  onReply: () => {
                    if (selectedMessageRows.length !== 1) return;
                    setReplyTo(selectedMessageRows[0]!);
                    setSelectedMessages([]);
                  },
                  onClear: () => setSelectedMessages([]),
                }}
              />
            )}
        </motion.div>

        <ConversationInfoPanel
          selected={selected}
          messages={messages}
          open={infoOpen}
          container={container}
          onClose={() => setInfoOpen(false)}
          onLeaveGroup={() => {
            onCloseChat();
            void loadConversation();
          }}
          onGroupUpdated={() => void loadConversation()}
        />
      </div>
      {reportId && (
        <ReportMessageDialog
          chatId={selected.id}
          messageId={reportId}
          close={() => setReportId(undefined)}
        />
      )}
      {libraryOpen && currentFursona && (
        <ConversationLibrary
          chatId={selected.id}
          actor={currentFursona.id}
          close={() => setLibraryOpen(false)}
          jump={jumpToMessage}
        />
      )}
      {forwarding && currentFursona && (
        <ForwardMessageDialog
          actor={currentFursona.id}
          sourceId={selected.id}
          messages={forwarding.messages}
          onForward={forwardMessage}
          onClose={() => setForwarding(undefined)}
          onSuccess={() => {
            if (forwarding.bulk) setSelectedMessages([]);
            setForwarding(undefined);
            toast.success(
              forwarding.messages.length === 1
                ? "Message forwarded"
                : "Messages forwarded",
            );
            void loadConversation();
          }}
          restoreFocus={() => {
            const trigger = forwardTrigger.current;
            (trigger?.isConnected ? trigger : history.current)?.focus({
              preventScroll: true,
            });
          }}
        />
      )}
    </div>
  );
}

function EmptyConversation({
  standalone,
  chatError,
  loading,
  userLoading,
}: Readonly<
  Pick<
    ConversationPaneProps,
    "standalone" | "chatError" | "loading" | "userLoading"
  >
>) {
  const isLoading = loading || userLoading;
  let title = isLoading ? "Loading conversation…" : "Your messages";

  if (standalone) {
    title = isLoading ? "Loading conversation…" : "Conversation unavailable";
  }

  const standaloneDescription =
    chatError || (isLoading ? "" : "This chat could not be found.");
  const regularDescription = isLoading
    ? ""
    : "Select a chat to start messaging.";
  const description = standalone
    ? standaloneDescription
    : chatError || regularDescription;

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

export default function ConversationPane({
  selected,
  standalone,
  setMessageScroller,
  onMessagesScroll,
  chatError,
  ...props
}: Readonly<ConversationPaneProps>) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (chatError) toast.error(chatError);
  }, [chatError]);

  return (
    <section
      ref={setContainer}
      aria-label={
        selected ? `Conversation with ${selected.display_name}` : "Conversation"
      }
      className={cn(
        "relative flex-col flex-1 min-h-0 min-w-0 overflow-hidden",
        standalone ? "flex" : "hidden md:flex",
      )}
    >
      {selected ? (
        <ConversationView
          key={selected.id}
          {...props}
          selected={selected}
          standalone={standalone}
          container={container}
          setMessageScroller={setMessageScroller}
          onMessagesScroll={onMessagesScroll}
        />
      ) : (
        <EmptyConversation
          standalone={standalone}
          chatError={chatError}
          loading={props.loading}
          userLoading={props.userLoading}
        />
      )}
    </section>
  );
}
