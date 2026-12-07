"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useUser } from "@/providers/UserProvider";
import {
  readStorage,
  writeStorage,
  SEARCH_HISTORY_KEY,
} from "@/lib/helpers/safeStorage";
import {
  addHistorySelection,
  isSearchHistoryEntry,
  MAX_HISTORY_ITEMS,
  type SearchHistoryEntry,
} from "@/lib/search/searchHistoryEntries";

export function useSearchHistory() {
  const { account } = useUser();
  const storageKey = account ? `${SEARCH_HISTORY_KEY}:${account.id}` : null;
  const [stored, setStored] = useState<{
    key: string | null;
    items: SearchHistoryEntry[];
  }>({ key: null, items: [] });
  const history = useMemo(
    () => (stored.key === storageKey ? stored.items : []),
    [stored, storageKey],
  );

  useEffect(() => {
    try {
      writeStorage(SEARCH_HISTORY_KEY, null);
      const parsed: unknown = JSON.parse(
        storageKey ? (readStorage(storageKey) ?? "null") : "null",
      );
      setStored({
        key: storageKey,
        items: Array.isArray(parsed)
          ? parsed.filter(isSearchHistoryEntry).slice(0, MAX_HISTORY_ITEMS)
          : [],
      });
    } catch {
      if (storageKey) writeStorage(storageKey, null);
      setStored({ key: storageKey, items: [] });
    }
  }, [storageKey]);

  const save = useCallback(
    (items: SearchHistoryEntry[]) => {
      setStored({ key: storageKey, items });
      if (storageKey) writeStorage(storageKey, JSON.stringify(items));
    },
    [storageKey],
  );

  const addSelection = useCallback(
    (entry: SearchHistoryEntry) => {
      save(addHistorySelection(history, entry));
    },
    [history, save],
  );

  const clearHistory = useCallback(() => save([]), [save]);

  return { history, addSelection, clearHistory };
}
