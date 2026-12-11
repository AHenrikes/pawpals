import assert from "node:assert/strict";
import test from "node:test";
import {
  readStorage,
  writeStorage,
  clearSearchHistory,
  SEARCH_HISTORY_KEY,
  conversationNoteKey,
  clearConversationNotes,
  CONVERSATION_NOTE_PREFIX,
} from "../lib/helpers/safeStorage.ts";

test("restricted storage cannot break account actions", () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );

  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("Blocked");
      },
    });
    assert.equal(readStorage("anything"), null);
    assert.doesNotThrow(() => writeStorage("anything", "value"));
    assert.equal(writeStorage("anything", "value"), false);
    assert.doesNotThrow(() => clearConversationNotes());
    assert.doesNotThrow(() => clearSearchHistory("account-a"));
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});

test("conversation notes are isolated by account and persona and cleared on logout", () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  const authorKey = conversationNoteKey(
    "account-a",
    "persona-a",
    "shared-chat",
  );
  const otherAccountKey = conversationNoteKey(
    "account-b",
    "persona-b",
    "shared-chat",
  );
  const otherPersonaKey = conversationNoteKey(
    "account-a",
    "persona-b",
    "shared-chat",
  );
  const items = new Map([
    ["theme", "dark"],
    [`${CONVERSATION_NOTE_PREFIX}shared-chat`, "legacy private note"],
  ]);
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        get length() {
          return items.size;
        },
        key: (index) => [...items.keys()][index] ?? null,
        getItem: (key) => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, value),
        removeItem: (key) => items.delete(key),
      },
    });
    assert.equal(writeStorage(authorKey, "private"), true);
    assert.equal(readStorage(authorKey), "private");
    assert.equal(readStorage(otherAccountKey), null);
    assert.equal(readStorage(otherPersonaKey), null);
    clearConversationNotes();
    assert.equal(readStorage(authorKey), null);
    assert.equal(items.has(`${CONVERSATION_NOTE_PREFIX}shared-chat`), false);
    assert.equal(readStorage("theme"), "dark");
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});

test("sign-out cleanup clears only the account and legacy search history", () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );

  const items = new Map([
    [SEARCH_HISTORY_KEY, "legacy"],
    [`${SEARCH_HISTORY_KEY}:a`, "private"],
    [`${SEARCH_HISTORY_KEY}:b`, "other"],
  ]);

  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key) => items.get(key) ?? null,
        removeItem: (key) => items.delete(key),
      },
    });
    clearSearchHistory("a");
    assert.equal(items.has(SEARCH_HISTORY_KEY), false);
    assert.equal(items.has(`${SEARCH_HISTORY_KEY}:a`), false);
    assert.equal(items.get(`${SEARCH_HISTORY_KEY}:b`), "other");
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
});
