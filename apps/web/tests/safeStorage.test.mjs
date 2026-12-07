import assert from "node:assert/strict";
import test from "node:test";
import {
  readStorage,
  writeStorage,
  clearSearchHistory,
  SEARCH_HISTORY_KEY,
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
    assert.doesNotThrow(() => clearSearchHistory("account-a"));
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
