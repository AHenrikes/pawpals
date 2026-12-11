export function readStorage(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string | null): boolean {
  try {
    if (!globalThis.localStorage) return false;
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export const CONVERSATION_NOTE_PREFIX = "pawpals:conversation-note:";

export function conversationNoteKey(
  accountId: string,
  personaId: string,
  conversationId: string,
) {
  return `${CONVERSATION_NOTE_PREFIX}${accountId}:${personaId}:${conversationId}`;
}

export function clearConversationNotes() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    const keys = Array.from({ length: storage.length }, (_, index) =>
      storage.key(index),
    );
    for (const key of keys) {
      if (key?.startsWith(CONVERSATION_NOTE_PREFIX)) storage.removeItem(key);
    }
  } catch {}
}

export const SEARCH_HISTORY_KEY = "pawpals:recent-search-selections";
export function clearSearchHistory(accountId?: string | null) {
  writeStorage(SEARCH_HISTORY_KEY, null); // Remove legacy, unscoped history too.
  if (accountId) writeStorage(`${SEARCH_HISTORY_KEY}:${accountId}`, null);
}
