"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Keyboard, Search } from "lucide-react";
import { PiSmileyStickerFill } from "react-icons/pi";
import { Button } from "@repo/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/popover";
import { cn } from "@repo/ui/lib/utils";
import { EmojiProvider } from "./EmojiProvider";
import { KlipyMediaGrid } from "./KlipyMediaGrid";
import type { MediaPickerTab, MediaSelection } from "./types";

export default function MediaPicker({
  children,
  docked,
  open,
  onOpenChange,
  onShowKeyboard,
  onSelect,
  disabled,
  emojiOnly,
}: Readonly<{
  children: (trigger: ReactNode) => ReactNode;
  docked: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShowKeyboard: () => void;
  onSelect: (selection: MediaSelection) => void;
  disabled?: boolean;
  emojiOnly?: boolean;
}>) {
  const [tab, setTab] = useState<MediaPickerTab>("emoji");
  const [search, setSearch] = useState("");
  const activeTab = emojiOnly ? "emoji" : tab;
  const activeSearch = activeTab === tab ? search : "";
  const label = emojiOnly ? "Choose emoji" : "Choose emoji, sticker, or GIF";
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusPanel = useCallback((panel: HTMLElement | null) => {
    panel?.focus({ preventScroll: true });
  }, []);

  const selectTab = (nextTab: MediaPickerTab) => {
    setTab(nextTab);
    setSearch("");
  };

  const selectMedia = (selection: MediaSelection) => {
    if (!docked || selection.kind !== "emoji") {
      if (docked) triggerRef.current?.focus({ preventScroll: true });
      onOpenChange(false);
    }
    onSelect(selection);
  };

  const trigger = (
    <Button
      ref={triggerRef}
      type="button"
      size="icon-lg"
      variant="none"
      aria-label={docked && open ? "Show keyboard" : label}
      aria-expanded={docked ? open : undefined}
      aria-controls={docked && open ? panelId : undefined}
      disabled={disabled}
      className="shrink-0 hover:text-text"
      onMouseDown={docked ? (event) => event.preventDefault() : undefined}
      onClick={
        docked
          ? () => {
              onOpenChange(!open);
              if (open) onShowKeyboard();
            }
          : undefined
      }
    >
      {docked && open ? (
        <Keyboard aria-hidden="true" />
      ) : (
        <PiSmileyStickerFill aria-hidden="true" />
      )}
    </Button>
  );

  const contents = (
    <>
      {!emojiOnly && (
        <fieldset
          aria-label="Message attachment type"
          className="grid shrink-0 grid-cols-3 gap-1 rounded-lg bg-secondary p-1"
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
              aria-pressed={activeTab === value}
              onClick={() => selectTab(value)}
              className={cn(
                "min-h-11 rounded-md",
                activeTab === value && "bg-background text-primary shadow-sm",
              )}
            >
              {label}
            </Button>
          ))}
        </fieldset>
      )}

      <label className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-text-muted focus-within:ring-2 focus-within:ring-primary">
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only">Search {activeTab}</span>
        <input
          type="search"
          value={activeSearch}
          onChange={(event) => {
            setTab(activeTab);
            setSearch(event.target.value);
          }}
          placeholder={`Search ${activeTab}`}
          className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-muted md:text-sm pointer-coarse:text-base"
        />
      </label>

      <div
        className={cn(
          "min-w-0 flex-1 overflow-hidden",
          docked ? "min-h-16" : "min-h-0",
        )}
      >
        {activeTab === "emoji" ? (
          <EmojiProvider search={activeSearch} onSelect={selectMedia} />
        ) : (
          <KlipyMediaGrid
            key={activeTab}
            kind={activeTab}
            search={activeSearch}
            onSelect={selectMedia}
          />
        )}
      </div>
    </>
  );

  return (
    <Popover open={!docked && open} onOpenChange={onOpenChange}>
      {children(
        docked ? trigger : <PopoverTrigger asChild>{trigger}</PopoverTrigger>,
      )}
      {docked ? (
        open && (
          <section
            id={panelId}
            aria-label={
              emojiOnly ? "Emoji picker" : "Emoji, sticker, and GIF picker"
            }
            ref={focusPanel}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || event.nativeEvent.isComposing)
                return;
              event.stopPropagation();
              onOpenChange(false);
              triggerRef.current?.focus({ preventScroll: true });
            }}
            className="mx-auto mt-2 flex h-[min(19rem,50dvh)] max-h-[max(6rem,calc(var(--message-viewport-height,100dvh)-9rem))] w-full max-w-3xl flex-col gap-2 overflow-y-auto overscroll-contain border-t border-border bg-background px-2 pt-2 pb-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {contents}
          </section>
        )
      ) : (
        <PopoverContent
          side="top"
          align="start"
          collisionPadding={8}
          className="mb-4 h-96 max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-1rem))] min-w-0 max-w-[calc(100vw-1rem)] overflow-hidden p-2"
        >
          {contents}
        </PopoverContent>
      )}
    </Popover>
  );
}
