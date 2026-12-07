"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api/api-client";
import { useUser } from "@/providers/UserProvider";
import { cn } from "@repo/ui/lib/utils";
import { useHeaderSearch } from "@/components/navigations/HeaderSearchProvider";
import MessageHeader from "@/components/pages/messages/MessageHeader";
import MessageAside from "./MessageAside";
import MessageContent from "./MessageContent";
import NewMessageDialog from "./NewMessageDialog";
import { useSupabaseClient } from "@/hooks/useSupabaseClient";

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
};

export type Message = {
  id: string;
  sender_fursona_id: string;
  body: string;
  created_at: string;
  sender_name?: string;
};

const time = (date: string) =>
  new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));

const day = (date: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    new Date(date),
  );

const listTime = (date: string) =>
  new Date(date).toDateString() === new Date().toDateString()
    ? time(date)
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
      }).format(new Date(date));

const errorMessage = (error: unknown) =>
  error && typeof error === "object" && "message" in error
    ? String(error.message)
    : "Something went wrong. Please try again.";

const mergeMessages = (current: Message[], incoming: Message[]) => {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  const next = [...byId.values()].sort(
    (a, b) =>
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  return next.length === current.length &&
    next.every((message, index) => message.id === current[index]?.id)
    ? current
    : next;
};

export default function MessagesPage({
  conversationId,
  standalone = false,
}: Readonly<{ conversationId?: string; standalone?: boolean }>) {
  const { currentFursona, loading: userLoading } = useUser();
  const supabase = useSupabaseClient();
  const params = useSearchParams();
  const router = useRouter();
  const peerParam = params.get("peer");
  const conversationParam = params.get("conversation");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [openedConversation, setOpenedConversation] =
    useState<Conversation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    conversationId ?? null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [hasOlderChats, setHasOlderChats] = useState(false);
  const [olderChatsLoading, setOlderChatsLoading] = useState(false);
  const [chatCursor, setChatCursor] = useState<Conversation | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const historyExpanded = useRef(false);
  const chatsExpanded = useRef(false);
  const readThrough = useRef(new Map<string, string>());
  const messageScroller = useRef<HTMLDivElement>(null);
  const { query, setQuery } = useHeaderSearch();
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [peerLoading, setPeerLoading] = useState(
    Boolean(standalone && peerParam),
  );
  const [pageVisible, setPageVisible] = useState(true);
  const listRequest = useRef(0);
  const chatRequest = useRef(0);
  const bottomRef = useRef<HTMLLIElement>(null);
  const atBottom = useRef(true);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const openedPeer = useRef<string | null>(null);
  const activeChat = useRef<string | null>(null);

  useEffect(() => {
    const syncVisibility = () => setPageVisible(!document.hidden);
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () =>
      document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const loadConversations = useCallback(async (quiet = false) => {
    if (!quiet) chatsExpanded.current = false;
    const request = ++listRequest.current;
    if (!quiet) setLoading(true);
    try {
      const result = await api.get<{
        conversations: Conversation[];
        hasMore: boolean;
      }>("/api/social/messages");
      const items = (result.conversations ?? [])
        .map((item) => ({
          ...item,
          peer_id: item.peer_id ?? "",
          username: item.username ?? "",
          avatar_url: item.avatar_url ?? null,
          banner_url: item.banner_url ?? null,
        }))
        .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
      if (request === listRequest.current) {
        setConversations((current) =>
          chatsExpanded.current
            ? [
                ...new Map(
                  [...current, ...items].map((item) => [item.id, item]),
                ).values(),
              ].sort(
                (a, b) =>
                  b.last_message_at.localeCompare(a.last_message_at) ||
                  b.id.localeCompare(a.id),
              )
            : items,
        );
        if (!chatsExpanded.current) {
          setHasOlderChats(result.hasMore);
          setChatCursor(items.at(-1) ?? null);
        }
        setError("");
      }
      return items;
    } catch (cause) {
      if (request === listRequest.current && !quiet)
        setError(errorMessage(cause));
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, []);

  const openPeer = useCallback(
    async (peerId: string) => {
      const { id } = await api.post<{ id: string }>("/api/social/messages", {
        peerId,
      });
      const [profile, items] = await Promise.all([
        api.get<{
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          banner_url: string | null;
        }>(`/api/core/fursonas/${peerId}`),
        loadConversations(true),
      ]);
      const listed = items?.find((item) => item.id === id);
      setOpenedConversation(
        listed ?? {
          id,
          peer_id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          banner_url: profile.banner_url,
          last_message: null,
          last_message_at: new Date().toISOString(),
          unread_count: 0,
        },
      );
      if (window.matchMedia("(max-width: 767px)").matches) {
        router.push(`/messages/${id}?peer=${peerId}`);
      } else {
        activeChat.current = id;
        setSelectedId(id);
        setMessages([]);
        setChatError("");
        router.replace("/messages", { scroll: false });
        window.setTimeout(() => draftRef.current?.focus(), 100);
      }
    },
    [loadConversations, router],
  );

  const loadMessages = useCallback(async (id: string, quiet = false) => {
    const request = ++chatRequest.current;
    if (!quiet) setMessagesLoading(true);
    try {
      const result = await api.get<{ messages: Message[]; hasMore: boolean }>(
        `/api/social/messages/${id}`,
      );
      if (request !== chatRequest.current) return;
      setMessages((current) => mergeMessages(current, result.messages ?? []));
      if (!historyExpanded.current) setHasOlderMessages(result.hasMore);
      setChatError("");
      const newest = result.messages.at(-1);
      if (newest && readThrough.current.get(id) !== newest.id) {
        await api.patch(`/api/social/messages/${id}`);
        readThrough.current.set(id, newest.id);
      }
      setConversations((items) =>
        items.map((item) =>
          item.id === id ? { ...item, unread_count: 0 } : item,
        ),
      );
    } catch (cause) {
      if (request === chatRequest.current && !quiet)
        setChatError(errorMessage(cause));
    } finally {
      if (request === chatRequest.current) setMessagesLoading(false);
    }
  }, []);

  const loadOlderMessages = async () => {
    const oldest = messages[0];
    const id = selectedId;
    if (!oldest || !id || olderLoading) return;
    const actor = api.getActingFursona();
    setOlderLoading(true);
    const scroller = messageScroller.current;
    const previousHeight = scroller?.scrollHeight ?? 0;
    const previousTop = scroller?.scrollTop ?? 0;
    try {
      const cursor = new URLSearchParams({
        beforeAt: oldest.created_at,
        beforeId: oldest.id,
      });
      const result = await api.get<{ messages: Message[]; hasMore: boolean }>(
        `/api/social/messages/${id}?${cursor}`,
      );
      if (activeChat.current !== id || actor !== api.getActingFursona()) return;
      historyExpanded.current = true;
      setMessages((current) => mergeMessages(current, result.messages));
      setHasOlderMessages(result.hasMore);
      setChatError("");
      // Preserve the viewport when older rows are prepended.
      requestAnimationFrame(() => {
        if (scroller?.isConnected && activeChat.current === id)
          scroller.scrollTop =
            previousTop + scroller.scrollHeight - previousHeight;
      });
    } catch (cause) {
      if (activeChat.current === id) setChatError(errorMessage(cause));
    } finally {
      setOlderLoading(false);
    }
  };

  const loadOlderChats = async () => {
    if (!chatCursor || olderChatsLoading) return;
    const actor = api.getActingFursona();
    setOlderChatsLoading(true);
    try {
      const cursor = new URLSearchParams({
        beforeAt: chatCursor.last_message_at,
        beforeId: chatCursor.id,
      });
      const result = await api.get<{
        conversations: Conversation[];
        hasMore: boolean;
      }>(`/api/social/messages?${cursor}`);
      if (actor !== api.getActingFursona()) return;
      chatsExpanded.current = true;
      setConversations((current) =>
        [
          ...new Map(
            [...result.conversations, ...current].map((item) => [
              item.id,
              item,
            ]),
          ).values(),
        ].sort(
          (a, b) =>
            b.last_message_at.localeCompare(a.last_message_at) ||
            b.id.localeCompare(a.id),
        ),
      );
      setChatCursor(result.conversations.at(-1) ?? null);
      setHasOlderChats(result.hasMore);
      setError("");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setOlderChatsLoading(false);
    }
  };

  useEffect(() => {
    if (!currentFursona?.id) return;
    setConversations([]);
    setOpenedConversation(null);
    setSelectedId(conversationId ?? null);
    activeChat.current = conversationId ?? null;
    setMessages([]);
    historyExpanded.current = false;
    chatsExpanded.current = false;
    readThrough.current.clear();
    setHasOlderMessages(false);
    setHasOlderChats(false);
    setChatCursor(null);
    openedPeer.current = null;
  }, [currentFursona?.id, conversationId]);

  useEffect(() => {
    if (!currentFursona?.id || !pageVisible) return;
    void loadConversations();
    const interval = window.setInterval(
      () => void loadConversations(true),
      30000,
    );
    return () => {
      window.clearInterval(interval);
      // Invalidate an in-flight response when polling stops.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      listRequest.current++;
    };
  }, [currentFursona?.id, conversationId, loadConversations, pageVisible]);

  useEffect(() => {
    historyExpanded.current = false;
    setHasOlderMessages(false);
  }, [selectedId, currentFursona?.id]);

  useEffect(() => {
    if (!selectedId || !currentFursona?.id || !pageVisible) return;
    void loadMessages(selectedId);
    const interval = window.setInterval(
      () => void loadMessages(selectedId, true),
      realtimeConnected ? 60000 : 10000,
    );
    return () => {
      window.clearInterval(interval);
      // Invalidate an in-flight response when polling stops.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      chatRequest.current++;
    };
  }, [
    selectedId,
    currentFursona?.id,
    loadMessages,
    pageVisible,
    realtimeConnected,
  ]);

  useEffect(() => {
    if (
      !selectedId ||
      selectedId.startsWith("g_") ||
      !currentFursona?.id ||
      !pageVisible
    )
      return;
    const id = selectedId;
    const channel = supabase
      .channel(`direct-messages:${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "social",
          table: "direct_messages",
          filter: `conversation_id=eq.${id}`,
        },
        ({ new: row }) => {
          if (activeChat.current !== id) return;
          const message = row as Message;
          setMessages((current) => mergeMessages(current, [message]));
          if (readThrough.current.get(id) !== message.id) {
            void api
              .patch(`/api/social/messages/${id}`)
              .then(() => readThrough.current.set(id, message.id))
              .catch(() => {});
          }
          void loadConversations(true);
        },
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") void loadMessages(id, true);
      });
    return () => {
      setRealtimeConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [
    selectedId,
    currentFursona?.id,
    pageVisible,
    supabase,
    loadMessages,
    loadConversations,
  ]);

  useEffect(() => {
    if (!peerParam) openedPeer.current = null;
  }, [peerParam]);

  useEffect(() => {
    if (
      standalone ||
      !peerParam ||
      !currentFursona?.id ||
      openedPeer.current === peerParam
    )
      return;
    openedPeer.current = peerParam;
    let active = true;
    void openPeer(peerParam).catch((cause) => {
      if (active) {
        openedPeer.current = null;
        setError(errorMessage(cause));
      }
    });
    return () => {
      active = false;
    };
  }, [standalone, peerParam, currentFursona?.id, openPeer]);

  useEffect(() => {
    if (!standalone || !conversationId || !peerParam || !currentFursona?.id)
      return;
    let active = true;
    void api
      .get<{
        id: string;
        username: string;
        display_name: string;
        avatar_url: string | null;
        banner_url: string | null;
      }>(`/api/core/fursonas/${peerParam}`)
      .then((profile) => {
        if (!active) return;
        setOpenedConversation({
          id: conversationId,
          peer_id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          banner_url: profile.banner_url,
          last_message: null,
          last_message_at: new Date().toISOString(),
          unread_count: 0,
        });
        setPeerLoading(false);
      })
      .catch((cause) => {
        if (active) {
          setChatError(errorMessage(cause));
          setPeerLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [standalone, conversationId, peerParam, currentFursona?.id]);

  useEffect(() => {
    if (standalone || !conversationParam || !currentFursona?.id) return;
    if (window.matchMedia("(max-width: 767px)").matches) {
      router.replace(`/messages/${conversationParam}`);
      return;
    }
    activeChat.current = conversationParam;
    setSelectedId(conversationParam);
    router.replace("/messages", { scroll: false });
  }, [standalone, conversationParam, currentFursona?.id, router]);

  useEffect(() => {
    if (!standalone || !conversationId) return;
    const media = window.matchMedia("(min-width: 768px)");
    const moveToSplitLayout = () => {
      if (media.matches) {
        router.replace(
          peerParam
            ? `/messages?peer=${peerParam}`
            : `/messages?conversation=${conversationId}`,
        );
      }
    };
    moveToSplitLayout();
    media.addEventListener("change", moveToSplitLayout);
    return () => media.removeEventListener("change", moveToSplitLayout);
  }, [standalone, conversationId, peerParam, router]);

  const lastMessageId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    if (lastMessageId && atBottom.current) {
      const scroller = bottomRef.current?.parentElement?.parentElement;
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }
  }, [lastMessageId, selectedId]);

  const allConversations = useMemo(
    () =>
      openedConversation &&
      !conversations.some((item) => item.id === openedConversation.id)
        ? [openedConversation, ...conversations]
        : conversations,
    [openedConversation, conversations],
  );

  const selected = allConversations.find((item) => item.id === selectedId);

  const respondToRequest = async (accept: boolean) => {
    if (!selectedId || requestBusy) return;
    setRequestBusy(true);
    setChatError("");
    try {
      await api.post(`/api/social/messages/${selectedId}/request`, { accept });
      if (!accept) {
        setSelectedId(null);
        setOpenedConversation(null);
        activeChat.current = null;
        if (standalone) router.replace("/messages");
      }
      await loadConversations();
    } catch (cause) {
      setChatError(errorMessage(cause));
    } finally {
      setRequestBusy(false);
    }
  };

  useEffect(() => {
    if (standalone || !selectedId) return;
    const media = window.matchMedia("(max-width: 767px)");
    const moveToReturnLayout = () => {
      if (media.matches) {
        const peerQuery =
          openedConversation?.id === selectedId
            ? `?peer=${openedConversation.peer_id}`
            : "";
        router.replace(`/messages/${selectedId}${peerQuery}`);
      }
    };
    media.addEventListener("change", moveToReturnLayout);
    return () => media.removeEventListener("change", moveToReturnLayout);
  }, [standalone, selectedId, openedConversation, router]);

  const visible = useMemo(
    () =>
      allConversations.filter((item) => {
        return `${item.display_name} ${item.username} ${item.last_message ?? ""}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase());
      }),
    [allConversations, query],
  );

  const selectConversation = (id: string) => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      router.push(`/messages/${id}`);
      return;
    }
    activeChat.current = id;
    atBottom.current = true;
    setSelectedId(id);
    setMessages([]);
    setChatError("");
    window.setTimeout(() => draftRef.current?.focus(), 100);
  };

  const sendMessage = async () => {
    const body = draft.trim();
    if (!selectedId || !body || body.length > 4000 || sending) return;
    const conversationId = selectedId;
    setSending(true);
    setChatError("");
    setDraft("");
    draftRef.current?.focus({ preventScroll: true });
    try {
      const result = await api.post<{ message: Message }>(
        `/api/social/messages/${conversationId}`,
        { body },
      );
      if (activeChat.current === conversationId) {
        setMessages((items) => mergeMessages(items, [result.message]));
      }
      void loadConversations(true);
      if (selected?.request_state === "sent") {
        setConversations((items) =>
          items.map((item) =>
            item.id === conversationId ? { ...item, last_message: body } : item,
          ),
        );
        setOpenedConversation((item) =>
          item?.id === conversationId ? { ...item, last_message: body } : item,
        );
      }
    } catch (cause) {
      if (activeChat.current === conversationId) {
        setChatError(errorMessage(cause));
        setDraft((current) => current || body);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {standalone &&
        (selected?.id.startsWith("g_") ? (
          <header className="flex min-h-16 items-center gap-3 border-b border-border px-4">
            <button
              type="button"
              onClick={() => router.push("/messages")}
              className="flex min-h-11 items-center text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              Back to chats
            </button>
            <span className="truncate font-semibold">
              {selected.display_name}
            </span>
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
          />
        ))}

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "flex h-svh min-h-0 min-w-0 flex-1 overflow-hidden border-foreground/10 bg-background md:h-[calc(100dvh-4rem)]",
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
            atBottom.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              80;
          }}
          day={day}
          time={time}
          chatError={chatError}
          sendMessage={sendMessage}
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
