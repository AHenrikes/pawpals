"use client";

import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { TypographySmall } from "@repo/ui/typography";
import { Skeleton } from "@repo/ui/skeleton";
import { withMediaPreview, type MediaPickerProviderProps } from "../types";
import { useKlipyItems } from "../useKlipyItems";

export function KlipyStickerProvider({
  search,
  onSelect,
}: MediaPickerProviderProps) {
  const {
    items: stickers,
    loading,
    loadingMore,
    error,
    moreError,
    onScroll,
    loadMore,
  } = useKlipyItems("stickers", search);
  const { reduceMotion } = useAppPreferences();

  if (loading) {
    return (
      <TypographySmall
        role="status"
        className="block py-4 text-center text-text-muted"
      >
        Loading Klipy stickers…
      </TypographySmall>
    );
  }

  if (error) {
    return (
      <TypographySmall
        role="status"
        className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted"
      >
        Klipy stickers are unavailable right now.
      </TypographySmall>
    );
  }

  if (!stickers.length) {
    return (
      <TypographySmall
        role="status"
        className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted"
      >
        No Klipy stickers found.
      </TypographySmall>
    );
  }

  return (
    <div
      className="h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto scrollbar-hide"
      aria-label="Klipy stickers"
      onScroll={onScroll}
    >
      <div className="grid min-w-0 grid-cols-4 auto-rows-18 gap-2">
        {stickers.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            title={sticker.title}
            aria-label={`Insert ${sticker.title}`}
            onClick={() =>
              onSelect({
                kind: "sticker",
                value: withMediaPreview(sticker.url, sticker.previewUrl),
              })
            }
            className="flex size-full min-w-0 items-center justify-center overflow-hidden rounded-lg p-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
          >
            {/* KLIPY returns GIF/WebP media URLs; this keeps animation in the picker. */}
            {reduceMotion && !sticker.previewUrl ? (
              <span className="text-xs">{sticker.title}</span>
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    reduceMotion
                      ? (sticker.previewUrl ?? sticker.url)
                      : sticker.url
                  }
                  alt=""
                  width={128}
                  height={128}
                  loading="lazy"
                  decoding="async"
                  className="block size-full min-h-0 min-w-0 object-contain"
                />
              </>
            )}
          </button>
        ))}

        {loadingMore &&
          Array.from({ length: 8 }, (_, index) => (
            <Skeleton
              key={`sticker-skeleton-${index}`}
              aria-hidden="true"
              className="size-full rounded-lg motion-reduce:animate-none"
            />
          ))}
      </div>

      {loadingMore && (
        <TypographySmall role="status" className="sr-only">
          Loading more stickers…
        </TypographySmall>
      )}

      {moreError && (
        <button
          type="button"
          className="min-h-11 w-full text-sm underline"
          onClick={loadMore}
        >
          Could not load more stickers. Retry
        </button>
      )}
    </div>
  );
}
