"use client";

import { useEffect, useState } from "react";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import { api } from "@/lib/api/api-client";
import { TypographySmall } from "@repo/ui/typography";
import { withMediaPreview, type MediaPickerProviderProps } from "../types";

type KlipyGif = {
  id: string;
  title: string;
  url: string;
  previewUrl?: string | null;
};

export function KlipyGifProvider({
  search,
  onSelect,
}: MediaPickerProviderProps) {
  const [gifs, setGifs] = useState<KlipyGif[]>([]);
  const { reduceMotion } = useAppPreferences();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = search.trim();
      const endpoint = query
        ? `/api/media/klipy/gifs/search?q=${encodeURIComponent(query)}`
        : "/api/media/klipy/gifs/search";
      setLoading(true);
      setError(false);
      void api
        .get<{ items: KlipyGif[] }>(endpoint, { signal: controller.signal })
        .then((result) => setGifs(result.items))
        .catch((requestError: unknown) => {
          if (!controller.signal.aborted) {
            setGifs([]);
            setError(true);
            console.error("Klipy GIFs unavailable:", requestError);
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
        Loading GIFs…
      </TypographySmall>
    );
  }

  if (error) {
    return (
      <TypographySmall className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted">
        Klipy GIFs are unavailable right now.
      </TypographySmall>
    );
  }

  if (!gifs.length) {
    return (
      <TypographySmall className="block rounded-lg border border-dashed border-border/70 px-4 py-4 text-center text-text-muted">
        No GIFs found.
      </TypographySmall>
    );
  }

  return (
    <div
      className="grid max-h-56 grid-cols-2 gap-1 overflow-y-auto"
      aria-label="Klipy GIFs"
    >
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
          className="min-h-24 rounded-lg p-1 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary"
        >
          {/* KLIPY GIF URLs remain animated in the picker. */}
          {reduceMotion ? (
            <span className="text-xs">{gif.title}</span>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gif.url}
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
