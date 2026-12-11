"use client";

import { useEffect, useMemo, useState } from "react";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/button";
import { TypographySmall } from "@repo/ui/typography";
import { readStorage, writeStorage } from "@/lib/helpers/safeStorage";
import type { MediaPickerProviderProps } from "./types";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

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

export const notoEmojiUrl = (value: string) => {
  const codepoints = Array.from(value)
    .map((character) => character.codePointAt(0)?.toString(16))
    .filter((codepoint) => codepoint && codepoint !== "fe0f")
    .join("-");

  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${codepoints}/512.gif`;
};

export const emojiTokenPattern =
  /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}]/u;

const splitGraphemes = (value: string) => {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const Segmenter = (
      Intl as typeof Intl & {
        Segmenter: new (
          locales?: string | string[],
          options?: { granularity: "grapheme" },
        ) => { segment: (input: string) => Iterable<{ segment: string }> };
      }
    ).Segmenter;

    return Array.from(
      new Segmenter(undefined, { granularity: "grapheme" }).segment(value),
      (part) => part.segment,
    );
  }

  return Array.from(value);
};

export const getMessageBodyInfo = (body: string) => {
  const parts = splitGraphemes(body);
  const emojiParts = parts.filter((part) => emojiTokenPattern.test(part));
  const contentParts = parts.filter((part) => part.trim());

  return {
    parts,
    emojiCount: emojiParts.length,
    emojiOnly:
      contentParts.length > 0 &&
      contentParts.every((part) => emojiTokenPattern.test(part)),
  };
};

export function AnimatedEmoji({
  value,
  className,
}: Readonly<{ value: string; className: string }>) {
  const { reduceMotion } = useAppPreferences();
  const [hovered, setHovered] = useState(false);
  const [failed, setFailed] = useState(false);
  const animate = hovered && !reduceMotion && !failed;
  return (
    <span
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      className={cn(
        "inline-flex shrink-0 items-center justify-center align-middle leading-none",
        className,
      )}
    >
      {/* Native Unicode is the zero-download default; animation is hover-only. */}
      {animate ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={notoEmojiUrl(value)}
            alt={value}
            width={80}
            height={80}
            className="size-full object-contain"
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        value
      )}
    </span>
  );
}

export function AnimatedEmojiButton({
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
      <AnimatedEmoji value={value} className={className} />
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
    <>
      <div
        role="group"
        aria-label="Emoji categories"
        className="flex gap-1 overflow-x-auto pb-1"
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
      </div>

      {visibleEmojis.length ? (
        <div className="grid max-h-56 grid-cols-6 gap-1 overflow-y-auto">
          {visibleEmojis.map((value) => (
            <AnimatedEmojiButton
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
    </>
  );
}
