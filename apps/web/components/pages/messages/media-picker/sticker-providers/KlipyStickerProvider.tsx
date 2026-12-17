"use client";

import { useEffect, useState } from "react";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { api } from "@/lib/api/api-client";
import { TypographySmall } from "@repo/ui/typography";
import { withMediaPreview, type MediaPickerProviderProps } from "../types";

type KlipySticker = {
  id: string;
  title: string;
  url: string;
  previewUrl?: string | null;
};

export function KlipyStickerProvider({
  search,
  onSelect,
}: MediaPickerProviderProps) {
  const [stickers, setStickers] = useState<KlipySticker[]>([]);
  const { reduceMotion } = useAppPreferences();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = search.trim();
      const endpoint = query
        ? `/api/media/klipy/stickers/search?q=${encodeURIComponent(query)}`
        : "/api/media/klipy/stickers/search";
      setLoading(true);
      setError(false);
      void api
        .get<{ items: KlipySticker[] }>(endpoint, { signal: controller.signal })
        .then((result) => setStickers(result.items))
        .catch((requestError: unknown) => {
          if (!controller.signal.aborted) {
            setStickers([]);
            setError(true);
            console.error("Klipy stickers unavailable:", requestError);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  if (loading) {
    return (
      <TypographySmall className="block py-4 text-center text-text-muted">
        Loading Klipy stickers…
      </TypographySmall>
    );
  }

  if (error) {
    return (
      <TypographySmall className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted">
        Klipy stickers are unavailable right now.
      </TypographySmall>
    );
  }

  if (!stickers.length) {
    return (
      <TypographySmall className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted">
        No Klipy stickers found.
      </TypographySmall>
    );
  }

  return (
    <div
      className="grid max-h-56 grid-cols-4 gap-1 overflow-y-auto"
      aria-label="Klipy stickers"
    >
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
          className="min-h-16 rounded-lg p-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
        >
          {/* KLIPY returns GIF/WebP media URLs; this keeps animation in the picker. */}
          {reduceMotion ? (
            <span className="text-xs">{sticker.title}</span>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sticker.url}
                alt=""
                width={128}
                height={128}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full object-contain"
              />
            </>
          )}
        </button>
      ))}
    </div>
  );
}
