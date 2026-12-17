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

export function Emoji({
  value,
  className,
  animateOnEntry = false,
  interactive = true,
}: Readonly<{
  value: string;
  className: string;
  animateOnEntry?: boolean;
  interactive?: boolean;
}>) {
  const { reduceMotion } = useAppPreferences();
  const [hovered, setHovered] = useState(false);
  const [manualPlaying, setManualPlaying] = useState(false);
  const [entryPlaying, setEntryPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!animateOnEntry || reduceMotion) return;
    setEntryPlaying(true);
    const timer = window.setTimeout(() => setEntryPlaying(false), 1400);
    return () => window.clearTimeout(timer);
  }, [animateOnEntry, reduceMotion]);
  const animate =
    !failed && (hovered || manualPlaying || (entryPlaying && !reduceMotion));
  let ariaLabel: string | undefined;
  if (!interactive) {
    ariaLabel = undefined;
  } else if (animate) {
    ariaLabel = `Pause ${value} animation`;
  } else {
    ariaLabel = `Play ${value} animation`;
  }
  const emojiContent = (
    <>
      {/* Native Unicode is the zero-download default; animation is hover-only. */}
      {animate ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={notoEmojiUrl(value)}
            alt={value}
            width={80}
            height={80}
            className="block size-full object-contain"
            onError={() => setFailed(true)}
          />
        </>
      ) : (
        value
      )}
    </>
  );

  const emojiClassName = cn(
    "inline-flex shrink-0 items-center justify-center align-middle leading-none focus:outline-2 focus:outline-offset-2 focus:outline-primary",
    className,
  );

  if (!interactive) {
    return <span className={emojiClassName}>{emojiContent}</span>;
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onClick={() => setManualPlaying((current) => !current)}
      className={cn(
        emojiClassName,
        "cursor-pointer border-0 bg-transparent p-0",
      )}
    >
      {emojiContent}
    </button>
  );
}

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
      <Emoji value={value} className={className} interactive={false} />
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
