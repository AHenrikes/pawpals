import { useEffect, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { api } from "@/lib/api/api-client";
import type { Conversation } from "./useMessagesPage";

type InboxPage = { conversations: Conversation[]; hasMore: boolean };

export function useConversationInbox({
  actor,
  query,
  enabled,
  visible,
  poll = true,
}: {
  actor?: string;
  query: string;
  enabled: boolean;
  visible: boolean;
  poll?: boolean;
}) {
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
    queryKey: ["message-inbox", actor, search],
    enabled: Boolean(actor && enabled && visible),
    staleTime: 30_000,
    queryFn: ({ pageParam, signal }) => {
      const cursor = new URLSearchParams({ q: search });
      if (pageParam) {
        cursor.set("beforeAt", pageParam.last_message_at);
        cursor.set("beforeId", pageParam.id);
      }
      return api.get(`/api/social/messages?${cursor}`, { signal });
    },
    getNextPageParam: (page) =>
      page.hasMore ? page.conversations.at(-1) : undefined,
  });

  useEffect(() => {
    if (!actor || !enabled || !visible || !poll) return;
    const timer = window.setInterval(() => {
      void refetch({ refetchPage: (_page, index) => index === 0 });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [actor, enabled, poll, refetch, visible]);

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
    error,
    loading: isLoading || search !== query.trim(),
    olderChatsLoading: isFetchingNextPage,
    hasOlderChats: Boolean(hasNextPage),
    loadOlderChats: () => fetchNextPage({ cancelRefetch: false }),
    loadConversations: () =>
      refetch({ refetchPage: (_page, index) => index === 0 }),
  };
}
