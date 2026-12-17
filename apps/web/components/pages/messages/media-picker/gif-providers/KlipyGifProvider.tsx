"use client";

import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { TypographySmall } from "@repo/ui/typography";
import { Skeleton } from "@repo/ui/skeleton";
import { withMediaPreview, type MediaPickerProviderProps } from "../types";
import { useKlipyItems } from "../useKlipyItems";

export function KlipyGifProvider({
  search,
  onSelect,
}: MediaPickerProviderProps) {
  const {
    items: gifs,
    loading,
    loadingMore,
    error,
    moreError,
    onScroll,
    loadMore,
  } = useKlipyItems("gifs", search);
  const { reduceMotion } = useAppPreferences();

  if (loading) {
    return (
      <TypographySmall
        role="status"
        className="block py-4 text-center text-text-muted"
      >
        Loading GIFs…
      </TypographySmall>
    );
  }

  if (error) {
    return (
      <TypographySmall
        role="status"
        className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted"
      >
        Klipy GIFs are unavailable right now.
      </TypographySmall>
    );
  }

  if (!gifs.length) {
    return (
      <TypographySmall
        role="status"
        className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted"
      >
        No GIFs found.
      </TypographySmall>
    );
  }

  return (
    <div
      className="h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto scrollbar-hide"
      aria-label="Klipy GIFs"
      onScroll={onScroll}
    >
      <div className="grid min-w-0 grid-cols-2 auto-rows-32 gap-2">
        {gifs.map((gif) => (
          <button
            key={gif.id}
            type="button"
            title={gif.title}
            aria-label={`Insert ${gif.title}`}
            onClick={() =>
              onSelect({
                kind: "gif",
                value: withMediaPreview(gif.url, gif.previewUrl),
              })
            }
            className="flex size-full min-w-0 items-center justify-center overflow-hidden rounded-lg p-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
          >
            {/* KLIPY GIF URLs remain animated in the picker. */}
            {reduceMotion && !gif.previewUrl ? (
              <span className="text-xs">{gif.title}</span>
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={reduceMotion ? (gif.previewUrl ?? gif.url) : gif.url}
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
          Array.from({ length: 4 }, (_, index) => (
            <Skeleton
              key={`gif-skeleton-${index}`}
              aria-hidden="true"
              className="size-full rounded-lg motion-reduce:animate-none"
            />
          ))}
      </div>

      {loadingMore && (
        <TypographySmall role="status" className="sr-only">
          Loading more GIFs…
        </TypographySmall>
      )}

      {moreError && (
        <button
          type="button"
          className="min-h-11 w-full text-sm underline"
          onClick={loadMore}
        >
          Could not load more GIFs. Retry
        </button>
      )}
    </div>
  );
}
