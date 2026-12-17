import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api/api-client";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { useSupabaseClient } from "@/hooks/useSupabaseClient";
import type { Conversation, Message } from "./useMessagesPage";

type HistoryPage = {
  conversation: Conversation;
  messages: Message[];
  hasMore: boolean;
  clearedAt: string | null;
};

function mergeMessages(current: Message[], incoming: Message[]) {
  if (!incoming.length) return current;
  const messages = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) messages.set(message.id, message);
  return [...messages.values()].sort(
    (a, b) =>
      a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

export function useMessageThread(id: string | null, visible: boolean) {
  const supabase = useSupabaseClient();
  const [snapshot, setSnapshot] = useState<
    (HistoryPage & { id: string }) | null
  >(null);
  const [loadError, setLoadError] = useState<{ id: string; message: string }>();
  const [olderLoading, setOlderLoading] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const active = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const newestFetched = useRef<Message | undefined>(undefined);
  const clearedAt = useRef<string | null>(null);
  const version = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const scrollAnchor = useRef<{ top: number; height: number } | null>(null);
  const acknowledged = useRef<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const isClearing = useRef(false);

  const thread = snapshot?.id === id ? snapshot : null;
  const error = loadError?.id === id ? loadError.message : "";

  useLayoutEffect(() => {
    active.current = id;
    newestFetched.current = undefined;
    clearedAt.current = null;
    acknowledged.current = null;
    scrollAnchor.current = null;
    version.current++;
    setAtBottom(true);
    setOlderLoading(false);
    return () => {
      active.current = null;
      request.current?.abort();
      request.current = null;
    };
  }, [id]);

  const refresh = useCallback(
    async (replacePending = false) => {
      if (!id || active.current !== id || isClearing.current) return;
      if (request.current && !replacePending) return;
      request.current?.abort();
      const controller = new AbortController();
      let generation = version.current;
      request.current = controller;
      try {
        let cursor = newestFetched.current;
        let more = false;
        do {
          const params = new URLSearchParams();
          if (cursor) {
            params.set("afterAt", cursor.created_at);
            params.set("afterId", cursor.id);
          }
          const result = await api.get<HistoryPage>(
            `/api/social/messages/${id}?${params}`,
            {
              signal: controller.signal,
            },
          );
          if (controller.signal.aborted || generation !== version.current)
            return;

          if (cursor && result.clearedAt !== clearedAt.current) {
            clearedAt.current = result.clearedAt;
            newestFetched.current = undefined;
            cursor = undefined;
            more = true;
            generation = ++version.current;
            continue;
          }

          clearedAt.current = result.clearedAt;
          newestFetched.current = result.messages.at(-1) ?? cursor;
          const isDelta = Boolean(cursor);
          more = isDelta && result.hasMore && result.messages.length > 0;
          cursor = newestFetched.current;
          setSnapshot((previous) => ({
            ...result,
            id,
            messages:
              isDelta && previous?.id === id
                ? mergeMessages(previous.messages, result.messages)
                : result.messages,
            hasMore:
              isDelta && previous?.id === id
                ? previous.hasMore
                : result.hasMore,
          }));
          setLoadError(undefined);
        } while (more);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setLoadError({ id, message: getErrorMessage(cause) });
          if (
            cause &&
            typeof cause === "object" &&
            "status" in cause &&
            cause.status === 400
          )
            setSnapshot(null);
        }
      } finally {
        if (request.current === controller) request.current = null;
      }
    },
    [id],
  );

  const reload = useCallback(async () => {
    newestFetched.current = undefined;
    version.current++;
    await refresh(true);
  }, [refresh]);

  useEffect(() => {
    if (!id || !visible) return;
    void refresh();
    let activeSubscription = true;
    let poll: number | undefined;
    let debounce: number | undefined;
    const startPolling = (interval: number) => {
      window.clearInterval(poll);
      poll = window.setInterval(() => void refresh(), interval);
    };
    startPolling(10_000);
    const channel = id.startsWith("g_")
      ? null
      : supabase
          .channel(`direct-messages:${id}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "social",
              table: "direct_messages",
              filter: `conversation_id=eq.${id}`,
            },
            () => {
              if (!activeSubscription) return;
              window.clearTimeout(debounce);
              debounce = window.setTimeout(
                () => void refreshAfterPending(),
                200,
              );
            },
          )
          .subscribe((status) => {
            if (!activeSubscription) return;
            startPolling(status === "SUBSCRIBED" ? 60_000 : 10_000);
            if (status === "SUBSCRIBED") {
              void refreshAfterPending();
            }
          });

    // A notification arriving during a fetch schedules a follow-up fetch.
    function refreshAfterPending() {
      if (!request.current) return refresh();
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => void refreshAfterPending(), 250);
    }

    return () => {
      activeSubscription = false;
      window.clearInterval(poll);
      window.clearTimeout(debounce);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [id, refresh, supabase, visible]);

  const messages = thread?.messages;
  const newestId = messages?.at(-1)?.id;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    if (scrollAnchor.current) {
      const { top, height } = scrollAnchor.current;
      scrollAnchor.current = null;
      element.scrollTop = top + element.scrollHeight - height;
    } else if (newestId && atBottom) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages, newestId, atBottom]);

  useEffect(() => {
    if (
      !visible ||
      !id ||
      !newestId ||
      !atBottom ||
      error ||
      clearing ||
      acknowledged.current === newestId
    )
      return;
    const timer = window.setTimeout(() => {
      void api
        .patch(`/api/social/messages/${id}`, { messageId: newestId })
        .then(() => {
          if (active.current === id) acknowledged.current = newestId;
        })
        .catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [atBottom, clearing, error, id, newestId, visible]);

  const loadOlderMessages = async () => {
    const oldest = thread?.messages[0];
    if (!id || !oldest || olderLoading || isClearing.current) return;
    const generation = version.current;
    const element = scroller.current;
    setOlderLoading(true);
    try {
      const params = new URLSearchParams({
        beforeAt: oldest.created_at,
        beforeId: oldest.id,
      });
      const result = await api.get<HistoryPage>(
        `/api/social/messages/${id}?${params}`,
      );
      if (generation !== version.current || active.current !== id) return;
      if (clearedAt.current !== result.clearedAt) {
        await refresh();
        return;
      }
      // Measure the position immediately before prepending, allowing the user
      // to scroll while the older page is on the wire.
      if (element && result.messages.length) {
        scrollAnchor.current = {
          top: element.scrollTop,
          height: element.scrollHeight,
        };
      }
      setSnapshot((current) =>
        current?.id === id
          ? {
              ...current,
              messages: mergeMessages(current.messages, result.messages),
              hasMore: result.hasMore,
            }
          : current,
      );
    } finally {
      if (active.current === id) setOlderLoading(false);
    }
  };

  const clearChat = async () => {
    if (!id || isClearing.current) return;
    isClearing.current = true;
    setClearing(true);
    version.current++;
    request.current?.abort();
    request.current = null;
    try {
      const result = await api.delete<{ clearedAt: string }>(
        `/api/social/messages/${id}`,
      );
      if (active.current !== id) return;
      newestFetched.current = undefined;
      clearedAt.current = result.clearedAt;
      acknowledged.current = null;
      setSnapshot((current) =>
        current?.id === id
          ? {
              ...current,
              messages: [],
              hasMore: false,
              clearedAt: result.clearedAt,
            }
          : current,
      );
    } finally {
      isClearing.current = false;
      setClearing(false);
      void refresh();
    }
  };

  return {
    thread,
    loading: Boolean(id && !thread && !error),
    error,
    olderLoading,
    loadOlderMessages,
    clearChat,
    clearing,
    refresh,
    reload,
    setScroller: useCallback((element: HTMLDivElement | null) => {
      scroller.current = element;
    }, []),
    setAtBottom,
  };
}
