"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api/api-client";
import { useUser } from "@/providers/UserProvider";
import { cn } from "@repo/ui/lib/utils";
import { useHeaderSearch } from "@/components/navigations/HeaderSearchProvider";
import MessageHeader from "@/components/pages/messages/MessageHeader";
import MessageAside from "./MessageAside";
import MessageContent from "./MessageContent";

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

export default function MessagesPage({
  conversationId,
  standalone = false,
}: Readonly<{ conversationId?: string; standalone?: boolean }>) {
  const { currentFursona, loading: userLoading } = useUser();
  const params = useSearchParams();
  const router = useRouter();
  const peerParam = params.get("peer");
  const conversationParam = params.get("conversation");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [openedConversation, setOpenedConversation] =
    useState<Conversation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    conversationId ?? null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const { query, setQuery } = useHeaderSearch();
  const [filter] = useState<"all" | "unread">("all");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [peerLoading, setPeerLoading] = useState(
    Boolean(standalone && peerParam),
  );
  const [pageVisible, setPageVisible] = useState(true);
  const listRequest = useRef(0);
  const chatRequest = useRef(0);
  const bottomRef = useRef<HTMLLIElement>(null);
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
    const request = ++listRequest.current;
    if (!quiet) setLoading(true);
    try {
      const result = await api.get<{ conversations: Conversation[] }>(
        "/api/social/messages",
      );
      if (request === listRequest.current) {
        setConversations(result.conversations ?? []);
        setError("");
      }
    } catch (cause) {
      if (request === listRequest.current && !quiet)
        setError(errorMessage(cause));
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, []);

  const loadMessages = useCallback(async (id: string, quiet = false) => {
    const request = ++chatRequest.current;
    if (!quiet) setMessagesLoading(true);
    try {
      const result = await api.get<{ messages: Message[] }>(
        `/api/social/messages/${id}`,
      );
      if (request !== chatRequest.current) return;
      setMessages((current) => {
        const incoming = result.messages ?? [];
        const byId = new Map(current.map((message) => [message.id, message]));
        for (const message of incoming) byId.set(message.id, message);
        const next = [...byId.values()]
          .sort(
            (a, b) =>
              a.created_at.localeCompare(b.created_at) ||
              a.id.localeCompare(b.id),
          )
          .slice(-100);
        return next.length === current.length &&
          next.every((message, index) => message.id === current[index]?.id)
          ? current
          : next;
      });
      setChatError("");
      await api.patch(`/api/social/messages/${id}`);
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

  useEffect(() => {
    if (!currentFursona?.id) return;
    setConversations([]);
    setOpenedConversation(null);
    setSelectedId(conversationId ?? null);
    activeChat.current = conversationId ?? null;
    setMessages([]);
    openedPeer.current = null;
  }, [currentFursona?.id, conversationId]);

  useEffect(() => {
    if (!currentFursona?.id || !pageVisible) return;
    void loadConversations();
    const interval = window.setInterval(
      () => void loadConversations(true),
      10000,
    );
    return () => {
      window.clearInterval(interval);
      // Invalidate an in-flight response when polling stops.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      listRequest.current++;
    };
  }, [currentFursona?.id, conversationId, loadConversations, pageVisible]);

  useEffect(() => {
    if (!selectedId || !currentFursona?.id || !pageVisible) return;
    void loadMessages(selectedId);
    const interval = window.setInterval(
      () => void loadMessages(selectedId, true),
      5000,
    );
    return () => {
      window.clearInterval(interval);
      // Invalidate an in-flight response when polling stops.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      chatRequest.current++;
    };
  }, [selectedId, currentFursona?.id, loadMessages, pageVisible]);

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
    void api
      .post<{ id: string }>("/api/social/messages", { peerId: peerParam })
      .then(async ({ id }) => {
        if (!active) return;
        const profile = await api.get<{
          id: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          banner_url: string | null;
        }>(`/api/core/fursonas/${peerParam}`);
        await loadConversations(true);
        if (!active) return;
        setOpenedConversation({
          id,
          peer_id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          banner_url: profile.banner_url,
          last_message: null,
          last_message_at: new Date().toISOString(),
          unread_count: 0,
        });
        if (window.matchMedia("(max-width: 767px)").matches) {
          router.replace(`/messages/${id}?peer=${peerParam}`, {
            scroll: false,
          });
        } else {
          setSelectedId(id);
          activeChat.current = id;
          router.replace("/messages", { scroll: false });
        }
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause));
      });
    return () => {
      active = false;
    };
  }, [standalone, peerParam, currentFursona?.id, loadConversations, router]);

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

  useEffect(() => {
    if (messages.length)
      bottomRef.current?.scrollIntoView({
        behavior:
          document.documentElement.dataset.motion === "reduced" ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        block: "end",
      });
  }, [messages.length, selectedId]);

  const allConversations = useMemo(
    () =>
      openedConversation &&
      !conversations.some((item) => item.id === openedConversation.id)
        ? [openedConversation, ...conversations]
        : conversations,
    [openedConversation, conversations],
  );

  const selected = allConversations.find((item) => item.id === selectedId);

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
        if (filter === "unread" && !item.unread_count) return false;
        return `${item.display_name} ${item.username} ${item.last_message ?? ""}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase());
      }),
    [allConversations, filter, query],
  );

  const selectConversation = (id: string) => {
    if (window.matchMedia("(max-width: 767px)").matches) {
      router.push(`/messages/${id}`);
      return;
    }
    activeChat.current = id;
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
    try {
      const result = await api.post<{ message: Message }>(
        `/api/social/messages/${conversationId}`,
        { body },
      );
      if (activeChat.current === conversationId) {
        setMessages((items) =>
          items.some((item) => item.id === result.message.id)
            ? items
            : [...items, result.message],
        );
        setDraft("");
      }
      void loadConversations(true);
      draftRef.current?.focus();
    } catch (cause) {
      if (activeChat.current === conversationId)
        setChatError(errorMessage(cause));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {standalone && (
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
      )}

      <main
        className={cn(
          "flex h-[calc(100svh-env(safe-area-inset-bottom))] min-h-0 min-w-0 flex-1 overflow-hidden border-foreground/10 bg-background md:h-[calc(100svh-4rem)]",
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
        />

        <MessageContent
          selected={selected}
          standalone={standalone}
          messagesLoading={messagesLoading}
          messages={messages}
          currentFursona={currentFursona}
          bottomRef={bottomRef}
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
        />
      </main>
    </>
  );
}
