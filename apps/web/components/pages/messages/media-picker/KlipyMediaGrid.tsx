"use client";

import { getKlipyMediaUrl, withMediaPreview } from "@/lib/uploads/klipyMedia";
import { Skeleton } from "@repo/ui/skeleton";
import { TypographySmall } from "@repo/ui/typography";
import { useKlipyItems } from "@/hooks/social/messages/useKlipyItems";
import type { MediaPickerProviderProps } from "./types";
import KlipySticker from "./KlipySticker";

export function KlipyMediaGrid({
  kind,
  search,
  onSelect,
}: MediaPickerProviderProps & { kind: "gifs" | "stickers" }) {
  const { items, loading, loadingMore, error, moreError, onScroll, loadMore } =
    useKlipyItems(kind, search);
  const isGif = kind === "gifs";
  const label = isGif ? "GIFs" : "stickers";

  if (loading || error || !items.length) {
    let status = `No ${label} found.`;
    if (loading) status = `Loading ${label}…`;
    if (error) status = `Klipy ${label} are unavailable right now.`;

    return (
      <TypographySmall
        role="status"
        className="block rounded-lg py-4 text-center text-text-muted"
      >
        {status}
      </TypographySmall>
    );
  }

  return (
    <div
      className="h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto scrollbar-hide"
      aria-label={`Klipy ${label}`}
      onScroll={onScroll}
    >
      <div
        className={`grid min-w-0 gap-2 ${isGif ? "grid-cols-2 auto-rows-32" : "grid-cols-4 auto-rows-18"}`}
      >
        {items.map(({ id, title, url, previewUrl }) => {
          const still = getKlipyMediaUrl(previewUrl);
          const source = getKlipyMediaUrl(url);
          return (
            <button
              key={id}
              type="button"
              title={title}
              aria-label={`Insert ${title}`}
              className="flex size-full min-w-0 items-center justify-center overflow-hidden rounded-lg p-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
              onClick={() =>
                onSelect({
                  kind: isGif ? "gif" : "sticker",
                  value: withMediaPreview(
                    url,
                    still,
                    isGif ? "gif" : "sticker",
                  ),
                })
              }
            >
              {source && !isGif ? (
                <KlipySticker
                  key={source}
                  url={source}
                  previewUrl={still}
                  fallback={title}
                />
              ) : source ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={source}
                  alt=""
                  width={128}
                  height={128}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="block size-full min-h-0 min-w-0 object-contain"
                />
              ) : (
                <span className="text-xs">{title}</span>
              )}
            </button>
          );
        })}
        {loadingMore &&
          Array.from({ length: isGif ? 4 : 8 }, (_, index) => (
            <Skeleton
              key={index}
              aria-hidden="true"
              className="size-full rounded-lg"
            />
          ))}
      </div>

      {loadingMore && (
        <TypographySmall role="status" className="sr-only">
          Loading more {label}…
        </TypographySmall>
      )}
      {moreError && (
        <button
          type="button"
          className="min-h-11 w-full text-sm underline"
          onClick={loadMore}
        >
          Could not load more {label}. Retry
        </button>
      )}
    </div>
  );
}
