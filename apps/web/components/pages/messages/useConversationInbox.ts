import { useEffect, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { api } from "@/lib/api/api-client";
import { useMessageRealtime } from "@/providers/MessageRealtimeProvider";
import type { Conversation } from "./useMessagesPage";

export type InboxView = "all" | "unread" | "requests";
export type GroupInvitation = {
  group_id: string;
  name: string;
  inviter_name: string;
  created_at: string;
};
type InboxPage = {
  conversations: Conversation[];
  hasMore: boolean;
  groupInvitations?: GroupInvitation[];
};

export function useConversationInbox({
  actor,
  query,
  enabled,
  visible,
  poll = true,
  view = "all",
}: {
  actor?: string;
  query: string;
  enabled: boolean;
  visible: boolean;
  poll?: boolean;
  view?: InboxView | "alerts";
}) {
  const { connected, subscribe } = useMessageRealtime();
  const [search] = useDebounce(query.trim(), 250);
  const {
    data,
    error,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery<InboxPage>({
    queryKey: ["message-inbox", actor, view, search],
    enabled: Boolean(actor && enabled && visible),
    staleTime: 30_000,
    queryFn: ({ pageParam, signal }) => {
      const cursor = new URLSearchParams({ q: search, view });
      if (pageParam) {
        cursor.set("beforeAt", pageParam.last_message_at);
        cursor.set("beforeId", pageParam.id);
        cursor.set("beforePinned", pageParam.pinned_chat ? "1" : "0");
      }
      return api.get(`/api/social/messages?${cursor}`, { signal });
    },
    getNextPageParam: (page) =>
      page.hasMore ? page.conversations.at(-1) : undefined,
  });

  useEffect(() => {
    if (!actor || !enabled || !visible || !poll) return;
    let debounce: number | undefined;
    const refresh = () => {
      if (document.hidden) return;
      window.clearTimeout(debounce);
      debounce = window.setTimeout(
        () => void refetch({ refetchPage: (_page, index) => index === 0 }),
        200,
      );
    };
    const unsubscribe = subscribe(refresh);
    const timer = window.setInterval(refresh, connected ? 120_000 : 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    if (connected) refresh();
    return () => {
      unsubscribe();
      window.clearTimeout(debounce);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [actor, connected, enabled, poll, refetch, subscribe, visible]);

  const conversations = useMemo(() => {
    const found = new Map<string, Conversation>();
    for (const page of data?.pages ?? []) {
      for (const item of page.conversations) {
        if (!found.has(item.id)) found.set(item.id, item);
      }
    }
    return [...found.values()];
  }, [data]);

  return {
    conversations,
    invitations: data?.pages[0]?.groupInvitations ?? [],
    error,
    loading: isLoading || search !== query.trim(),
    olderChatsLoading: isFetchingNextPage,
    hasOlderChats: Boolean(hasNextPage),
    loadOlderChats: () => fetchNextPage({ cancelRefetch: false }),
    loadConversations: () =>
      refetch({ refetchPage: (_page, index) => index === 0 }),
  };
}
