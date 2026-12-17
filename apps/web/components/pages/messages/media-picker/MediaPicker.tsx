"use client";

import { useState } from "react";
import { Search, Smile } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { cn } from "@repo/ui/lib/utils";
import { EmojiProvider } from "./EmojiProvider";
import { GifProvider } from "./GifProvider";
import { StickerProvider } from "./StickerProvider";
import type { MediaPickerTab, MediaSelection } from "./types";

export default function MediaPicker({
  onSelect,
}: Readonly<{ onSelect: (selection: MediaSelection) => void }>) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<MediaPickerTab>("emoji");
  const [search, setSearch] = useState("");

  const selectTab = (nextTab: MediaPickerTab) => {
    setTab(nextTab);
    setSearch("");
  };

  const selectMedia = (selection: MediaSelection) => {
    onSelect(selection);
    if (selection.kind !== "emoji") setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="none"
          aria-label="Choose emoji, sticker, or GIF"
          className="size-11 shrink-0 hover:text-text"
        >
          <Smile />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        side="top"
        align="end"
        collisionPadding={8}
        className="mb-4 h-96 max-h-[var(--radix-popover-content-available-height)] w-[min(22rem,calc(100vw-1rem))] min-w-0 max-w-[calc(100vw-1rem)] overflow-hidden p-2"
      >
        <fieldset
          aria-label="Message attachment type"
          className="grid grid-cols-3 gap-1 rounded-lg bg-secondary p-1"
        >
          {(
            [
              ["emoji", "Emoji"],
              ["stickers", "Stickers"],
              ["gifs", "GIFs"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant="ghost"
              aria-pressed={tab === value}
              onClick={() => selectTab(value)}
              className={cn(
                "min-h-11 rounded-md",
                tab === value && "bg-background text-primary shadow-sm",
              )}
            >
              {label}
            </Button>
          ))}
        </fieldset>

        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-text-muted focus-within:ring-2 focus-within:ring-primary">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">Search {tab}</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${tab}`}
            className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text-muted"
          />
        </label>

        <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
          {tab === "emoji" && (
            <EmojiProvider search={search} onSelect={selectMedia} />
          )}
          {tab === "stickers" && (
            <StickerProvider search={search} onSelect={selectMedia} />
          )}
          {tab === "gifs" && (
            <GifProvider search={search} onSelect={selectMedia} />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
