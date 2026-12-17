"use client";

import { useEffect, useRef, useState, type UIEvent } from "react";
import { api } from "@/lib/api/api-client";

export type KlipyItem = {
  id: string;
  title: string;
  url: string;
  previewUrl?: string | null;
};

type KlipyPage = { items: KlipyItem[]; hasNext: boolean };

export function useKlipyItems(kind: "gifs" | "stickers", search: string) {
  const [items, setItems] = useState<KlipyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [hasNext, setHasNext] = useState(false);
  const loadMoreRef = useRef<() => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    let page = 0;
    let pending = false;
    let canLoadMore = false;
    const query = search.trim();

    const loadPage = async (nextPage: number) => {
      if (pending || controller.signal.aborted) return;
      pending = true;
      if (nextPage === 1) setLoading(true);
      else setLoadingMore(true);
      setMoreError(false);
      try {
        const params = new URLSearchParams({ page: String(nextPage) });
        if (query) params.set("q", query);
        const result = await api.get<KlipyPage>(
          `/api/media/klipy/${kind}/search?${params}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (!Array.isArray(result.items))
          throw new Error("Invalid media response");
        page = nextPage;
        canLoadMore = Boolean(result.hasNext) && result.items.length > 0;
        setHasNext(canLoadMore);
        setItems((current) => {
          if (nextPage === 1) return result.items;
          const seen = new Set(current.map((item) => item.id));
          return [
            ...current,
            ...result.items.filter((item) => !seen.has(item.id)),
          ];
        });
        setError(false);
      } catch {
        if (!controller.signal.aborted) {
          if (nextPage === 1) setError(true);
          else setMoreError(true);
        }
      } finally {
        pending = false;
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };

    loadMoreRef.current = () => {
      if (canLoadMore && !pending) void loadPage(page + 1);
    };
    setItems([]);
    setHasNext(false);
    setError(false);
    setMoreError(false);
    setLoading(true);
    const timer = window.setTimeout(() => void loadPage(1), 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      loadMoreRef.current = () => {};
    };
  }, [kind, search]);

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const grid = event.currentTarget;
    if (grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 80)
      loadMoreRef.current();
  };

  return {
    items,
    loading,
    loadingMore,
    error,
    moreError,
    hasNext,
    onScroll,
    loadMore: () => loadMoreRef.current(),
  };
}
