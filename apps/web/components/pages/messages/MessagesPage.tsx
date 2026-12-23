"use client";

import { useEffect, useRef } from "react";
import { cn } from "@repo/ui/lib/utils";
import { useUser } from "@/providers/UserProvider";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { useMessagesPage } from "@/hooks/social/messages/useMessagesPage";
import ConversationInbox from "./ConversationInbox";
import ConversationPane from "./ConversationPane";
import NewMessageDialog from "./NewMessageDialog";

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const inboxDateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});
const time = (date: string) => timeFormat.format(new Date(date));
const day = (date: string) => {
  const value = new Date(date);
  const now = new Date();
  const calendarDay = (d: Date) =>
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const age = (calendarDay(now) - calendarDay(value)) / 86_400_000;
  if (age === 0) return "Today";
  if (age === 1) return "Yesterday";
  if (age > 1 && age < 7)
    return value.toLocaleDateString("en-US", { weekday: "long" });
  return value.toLocaleDateString(
    "en-US",
    value.getFullYear() === now.getFullYear()
      ? { month: "long", day: "numeric" }
      : { month: "numeric", day: "numeric", year: "numeric" },
  );
};
const listTime = (date: string) =>
  new Date(date).toDateString() === new Date().toDateString()
    ? time(date)
    : inboxDateFormat.format(new Date(date));

type MessagesPageProps = Readonly<{
  conversationId?: string;
  standalone?: boolean;
}>;

export default function MessagesPage(props: MessagesPageProps) {
  const { account, currentFursona } = useUser();
  return (
    <MessagesWorkspace
      key={`${account?.id}:${currentFursona?.id}`}
      {...props}
    />
  );
}

function MessagesWorkspace({
  conversationId,
  standalone = false,
}: MessagesPageProps) {
  const mainRef = useRef<HTMLElement>(null);
  const page = useMessagesPage({ conversationId, standalone });
  const { inbox, thread } = page;
  const chat = thread.thread;

  useEffect(() => {
    const main = mainRef.current;
    const viewport = window.visualViewport;
    if (!standalone || !main || !viewport) return;

    let frame = 0;
    const updateHeight = () => {
      // Pinch zoom should leave the page layout intact.
      if (viewport.scale === 1) {
        main.style.setProperty(
          "--message-viewport-height",
          `${viewport.height}px`,
        );
      } else {
        main.style.removeProperty("--message-viewport-height");
      }
    };
    const onResize = () => {
      // Let the active tap finish before moving its target.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateHeight);
    };
    updateHeight();
    viewport.addEventListener("resize", onResize);
    return () => {
      viewport.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
      main.style.removeProperty("--message-viewport-height");
    };
  }, [standalone]);

  let inboxError = "";
  if (!page.selectedId && page.chatError) {
    inboxError = page.chatError;
  } else if (inbox.error) {
    inboxError = getErrorMessage(inbox.error);
  }

  return (
    <>
      <main
        ref={mainRef}
        className={cn(
          "flex min-h-0 min-w-0 overflow-hidden border-border/60 md:rounded-tl-lg md:border-t md:border-l",
          standalone
            ? "h-screen max-h-(--message-viewport-height) min-w-0 flex-1 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] supports-[height:100dvh]:h-dvh"
            : "h-full flex-1 md:h-[calc(100dvh-4rem)]",
        )}
        aria-label="Messages"
      >
        <ConversationInbox
          standalone={standalone}
          view={page.view}
          setView={page.setInboxView}
          invitations={inbox.invitations}
          answerInvitation={page.answerInvitation}
          query={page.query}
          setQuery={page.setQuery}
          userLoading={page.userLoading}
          error={inboxError}
          visible={
            page.preferences?.show_previews !== true
              ? inbox.conversations.map((item) => ({
                  ...item,
                  last_message: item.last_message ? "Preview hidden" : null,
                }))
              : inbox.conversations
          }
          loading={inbox.loading}
          loadConversations={inbox.loadConversations}
          selectConversation={page.selectConversation}
          selectedId={page.selectedId}
          listTime={listTime}
          onNewMessage={() => page.setNewMessageOpen(true)}
          hasOlderChats={inbox.hasOlderChats}
          olderChatsLoading={inbox.olderChatsLoading}
          loadOlderChats={inbox.loadOlderChats}
        />

        <ConversationPane
          selected={chat?.conversation}
          atBottom={thread.atBottom}
          setAtBottom={thread.setAtBottom}
          onReaction={page.reactToMessage}
          onChatPreferences={page.setChatPreferences}
          personaName={page.currentFursona?.display_name}
          enterToSend={page.preferences?.enter_to_send}
          attachment={page.attachment}
          selectAttachment={page.selectAttachment}
          clearAttachment={page.clearAttachment}
          sendStatus={page.sendStatus}
          retrySend={page.retrySend}
          dismissSendStatus={page.dismissSendStatus}
          standalone={standalone}
          messagesLoading={thread.loading}
          messages={chat?.messages ?? []}
          messageAction={page.messageAction}
          forwardMessage={page.forwardMessage}
          replyTo={page.replyTo}
          setReplyTo={page.setReplyTo}
          editMessage={page.editMessage}
          editText={page.editText}
          setEditText={page.setEditText}
          editBusy={page.editBusy}
          startEdit={page.startEdit}
          cancelEdit={page.cancelEdit}
          saveEdit={page.saveEdit}
          currentFursona={page.currentFursona}
          onMessagesScroll={({ currentTarget: element }) => {
            thread.setAtBottom(
              element.scrollHeight - element.scrollTop - element.clientHeight <
                60,
            );
          }}
          day={day}
          time={time}
          chatError={page.chatError}
          sendMessage={page.sendMessage}
          sendMedia={page.sendMedia}
          draft={page.draft}
          sending={page.sending}
          setDraft={page.setDraft}
          loading={page.selectionPending}
          userLoading={page.userLoading}
          onRespondToRequest={page.respondToRequest}
          requestBusy={page.requestBusy}
          hasOlderMessages={chat?.hasMore ?? false}
          olderLoading={thread.olderLoading}
          loadOlderMessages={thread.loadOlderMessages}
          setMessageScroller={thread.setScroller}
          onCloseChat={page.closeConversation}
          loadConversation={page.loadConversation}
          onClearChat={page.clearChat}
        />
      </main>

      <NewMessageDialog
        open={page.newMessageOpen}
        onOpenChange={page.setNewMessageOpen}
        onDirect={page.openPeer}
        onGroup={(id) => {
          void inbox.loadConversations();
          page.selectConversation(id);
        }}
      />
    </>
  );
}
