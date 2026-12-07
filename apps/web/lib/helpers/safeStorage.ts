// Storage can throw in restricted browser contexts. Persistence is optional.
export function readStorage(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    /* The current visit should still work without persistence. */
  }
}

export const SEARCH_HISTORY_KEY = "pawpals:recent-search-selections";
export function clearSearchHistory(accountId?: string | null) {
  writeStorage(SEARCH_HISTORY_KEY, null); // Remove legacy, unscoped history too.
  if (accountId) writeStorage(`${SEARCH_HISTORY_KEY}:${accountId}`, null);
}
