"use client";

import { useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { useMessagesPage } from "./useMessagesPage";
import MessageHeader from "@/components/pages/messages/MessageHeader";
import MessageAside from "./MessageAside";
import MessageContent from "./MessageContent";
import ConversationInfoAside from "./MessageAsideInfo";
import NewMessageDialog from "./NewMessageDialog";
import MessageActionsMenu from "./MessageActionsMenu";

export type { Conversation, Message } from "./useMessagesPage";

export default function MessagesPage({
  conversationId,
  standalone = false,
}: Readonly<{ conversationId?: string; standalone?: boolean }>) {
  const {
    allConversations,
    atBottomRef,
    bottomRef,
    chatError,
    closeConversation,
    clearChat,
    currentFursona,
    day,
    draft,
    draftRef,
    error,
    hasOlderChats,
    hasOlderMessages,
    listTime,
    loadConversations,
    loadOlderChats,
    loadOlderMessages,
    loading,
    messageScroller,
    messages,
    messagesLoading,
    newMessageOpen,
    olderChatsLoading,
    olderLoading,
    openPeer,
    peerLoading,
    query,
    requestBusy,
    respondToRequest,
    router,
    selectConversation,
    selected,
    selectedId,
    sending,
    sendMessage,
    sendMedia,
    setDraft,
    setNewMessageOpen,
    setQuery,
    time,
    userLoading,
    visible,
  } = useMessagesPage({ conversationId, standalone });
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <>
      {standalone &&
        (selected?.id.startsWith("g_") ? (
          <header className="fixed inset-x-0 top-0 z-40 flex min-h-16 items-center gap-3 border-b border-border bg-background px-4">
            <button
              type="button"
              onClick={() => router.push("/messages")}
              className="flex min-h-11 items-center text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              Back
            </button>

            <MessageActionsMenu
              onClose={closeConversation}
              onClear={clearChat}
            />

            <span className="truncate font-semibold">
              {selected.display_name}
            </span>

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="ml-auto min-h-11 shrink-0 rounded px-3 focus-visible:outline-2 focus-visible:outline-primary"
            >
              Group info
            </button>
          </header>
        ) : (
          <MessageHeader
            backHref="/messages"
            peer={
              selected
                ? {
                    id: selected.peer_id,
                    username: selected.username,
                    displayName: selected.display_name,
                    avatarUrl: selected.avatar_url,
                    bannerUrl: selected.banner_url,
                  }
                : null
            }
            messages={messages}
            onCloseChat={closeConversation}
            onClearChat={clearChat}
            onOpenInfo={() => setInfoOpen(true)}
          />
        ))}

      <main
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-1 overflow-hidden border-border/60 md:h-[calc(100dvh-4rem)] md:border md:rounded-tl-lg",
          standalone &&
            "mt-16 h-[calc(100dvh-8rem-env(safe-area-inset-bottom,0px))] flex-none",
        )}
        aria-label="Messages"
      >
        <MessageAside
          standalone={standalone}
          allConversations={allConversations}
          query={query}
          setQuery={setQuery}
          userLoading={userLoading}
          error={error}
          visible={visible}
          loading={loading}
          loadConversations={loadConversations}
          selectConversation={selectConversation}
          selectedId={selectedId}
          listTime={listTime}
          onNewMessage={() => setNewMessageOpen(true)}
          hasOlderChats={hasOlderChats}
          olderChatsLoading={olderChatsLoading}
          loadOlderChats={loadOlderChats}
        />

        <MessageContent
          selected={selected}
          standalone={standalone}
          messagesLoading={messagesLoading}
          messages={messages}
          currentFursona={currentFursona}
          bottomRef={bottomRef}
          onMessagesScroll={(event) => {
            const element = event.currentTarget;
            atBottomRef.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              80;
          }}
          day={day}
          time={time}
          chatError={chatError}
          sendMessage={sendMessage}
          sendMedia={sendMedia}
          draft={draft}
          sending={sending}
          setDraft={setDraft}
          draftRef={draftRef}
          loading={loading}
          userLoading={userLoading}
          peerLoading={peerLoading}
          onRespondToRequest={respondToRequest}
          requestBusy={requestBusy}
          hasOlderMessages={hasOlderMessages}
          olderLoading={olderLoading}
          loadOlderMessages={loadOlderMessages}
          messageScrollerRef={messageScroller}
          onCloseChat={closeConversation}
          onClearChat={clearChat}
          onOpenInfo={() => setInfoOpen(!infoOpen)}
        />

        <ConversationInfoAside
          selected={selected}
          messages={messages}
          open={infoOpen}
          onClose={() => setInfoOpen(false)}
          onLeaveGroup={() => {
            closeConversation();
            void loadConversations();
          }}
          onGroupUpdated={() => void loadConversations()}
        />
      </main>

      <NewMessageDialog
        open={newMessageOpen}
        onOpenChange={setNewMessageOpen}
        onDirect={openPeer}
        onGroup={(id) => {
          void loadConversations();
          if (window.matchMedia("(max-width: 767px)").matches)
            router.push(`/messages/${id}`);
          else selectConversation(id);
        }}
      />
    </>
  );
}
