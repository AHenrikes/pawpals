"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/button";
import { TypographySmall } from "@repo/ui/typography";
import { readStorage, writeStorage } from "@/lib/helpers/safeStorage";
import type { MediaPickerProviderProps } from "./types";

export const emojiCategories = {
  Recent: [],
  Smileys: [
    "😀",
    "😂",
    "🥰",
    "😍",
    "😊",
    "😎",
    "🥺",
    "😭",
    "😴",
    "🤔",
    "😸",
    "😮",
    "😡",
    "🤯",
    "🥳",
    "🤍",
  ],
  People: [
    "👋",
    "👍",
    "🙏",
    "👏",
    "🙌",
    "🤝",
    "💪",
    "🫶",
    "👀",
    "💯",
    "❤️",
    "💜",
    "🫡",
    "🤞",
    "✌️",
    "👌",
    "🤟",
    "👋🏻",
  ],
  Animals: [
    "🐾",
    "🐶",
    "🐱",
    "🦊",
    "🐻",
    "🐼",
    "🐨",
    "🐸",
    "🦄",
    "🐝",
    "🐰",
    "🐹",
    "🦁",
    "🐯",
    "🐷",
    "🐵",
    "🐙",
    "🦋",
  ],
  Food: [
    "🍕",
    "🍔",
    "🍟",
    "🌮",
    "🍩",
    "🍪",
    "🍰",
    "☕",
    "🍺",
    "🍓",
    "🍎",
    "🍉",
    "🍌",
    "🍇",
    "🥑",
    "🍜",
    "🍣",
    "🍦",
  ],
  Activities: [
    "🔥",
    "🎉",
    "✨",
    "🌈",
    "🎈",
    "🎁",
    "⚽",
    "🎮",
    "🎵",
    "🚀",
    "🏆",
    "🎨",
    "🎤",
    "🎸",
    "🏖️",
    "🎬",
    "🎯",
    "🎲",
  ],
  Nature: [
    "🌞",
    "🌙",
    "⭐",
    "🌟",
    "☁️",
    "🌧️",
    "❄️",
    "🌊",
    "🌳",
    "🌻",
    "🌹",
    "🍀",
    "🌵",
    "🍄",
    "🌸",
    "🌺",
    "🌴",
    "🌿",
  ],
  Objects: [
    "💡",
    "📱",
    "💻",
    "📷",
    "🎧",
    "📚",
    "✏️",
    "🔑",
    "💎",
    "🎁",
    "🧸",
    "🛒",
    "✉️",
    "🔔",
    "🎒",
    "🕶️",
    "💰",
    "🛠️",
  ],
  Symbols: [
    "✅",
    "❌",
    "❗",
    "❓",
    "⚡",
    "💥",
    "💫",
    "💤",
    "♻️",
    "🔒",
    "🔓",
    "❤️‍🔥",
    "💔",
    "☮️",
    "🚫",
    "🔴",
    "🔵",
    "🟢",
  ],
} as const;

type EmojiCategory = keyof typeof emojiCategories;
export const emojiCategoryNames = Object.keys(
  emojiCategories,
) as EmojiCategory[];
const recentEmojiStorageKey = "pawpals:recent-emojis";

export function SelectEmojiButton({
  value,
  onSelect,
  className = "size-8",
}: Readonly<{
  value: string;
  onSelect: (value: string) => void;
  className?: string;
}>) {
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={`Insert ${value}`}
      onClick={() => onSelect(value)}
      className="min-h-11 rounded-lg p-2 text-2xl hover:bg-secondary"
    >
      <span
        className={cn("inline-grid place-items-center leading-none", className)}
      >
        {value}
      </span>
    </Button>
  );
}

export function EmojiProvider({ search, onSelect }: MediaPickerProviderProps) {
  const [emojiCategory, setEmojiCategory] = useState<EmojiCategory>("Smileys");
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);

  useEffect(() => {
    const stored = readStorage(recentEmojiStorageKey);
    if (!stored) return;

    try {
      const parsed: unknown = JSON.parse(stored);
      if (
        Array.isArray(parsed) &&
        parsed.every((value): value is string => typeof value === "string")
      ) {
        setRecentEmojis(parsed.slice(0, 24));
      }
    } catch {
      writeStorage(recentEmojiStorageKey, null);
    }
  }, []);

  const visibleEmojis = useMemo(() => {
    const source =
      emojiCategory === "Recent"
        ? recentEmojis
        : emojiCategories[emojiCategory];
    const query = search.trim().toLowerCase();
    return query ? source.filter((value) => value.includes(query)) : source;
  }, [emojiCategory, recentEmojis, search]);

  const selectEmoji = (value: string) => {
    setRecentEmojis((current) => {
      const next = [value, ...current.filter((emoji) => emoji !== value)].slice(
        0,
        24,
      );
      writeStorage(recentEmojiStorageKey, JSON.stringify(next));
      return next;
    });
    onSelect({ kind: "emoji", value });
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-2">
      <fieldset
        aria-label="Emoji categories"
        className="flex w-full min-w-0 max-w-full shrink-0 gap-1 overflow-x-auto overflow-y-hidden pb-1 scrollbar-hide"
      >
        {emojiCategoryNames.map((category) => (
          <Button
            key={category}
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={emojiCategory === category}
            onClick={() => setEmojiCategory(category)}
            className={cn(
              "min-h-11 shrink-0 px-2 text-xs",
              emojiCategory === category && "bg-secondary text-primary",
            )}
          >
            {category}
          </Button>
        ))}
      </fieldset>

      {visibleEmojis.length ? (
        <div className="grid min-h-0 flex-1 content-start grid-cols-6 gap-1 overflow-y-auto scrollbar-hide">
          {visibleEmojis.map((value) => (
            <SelectEmojiButton
              key={value}
              value={value}
              onSelect={selectEmoji}
            />
          ))}
        </div>
      ) : (
        <TypographySmall className="block px-2 py-6 text-center text-text-muted">
          No emojis found
        </TypographySmall>
      )}
    </div>
  );
}
