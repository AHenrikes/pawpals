import { useEffect, useState } from "react";
import { limitImagePlayback } from "@/lib/uploads/limitImagePlayback";
import { useHasEnteredView } from "@/hooks/useHasEnteredView";

export default function KlipySticker({
  url,
  previewUrl,
  playback = 0,
  fallback,
}: Readonly<{
  url: string;
  previewUrl: string | null;
  playback?: number;
  fallback: string;
}>) {
  const { ref, hasEnteredView } = useHasEnteredView<HTMLSpanElement>();
  const [image, setImage] = useState<Blob>();
  const [source, setSource] = useState<string>();
  const [failedSource, setFailedSource] = useState<string>();

  useEffect(() => {
    if (image || (!hasEnteredView && playback === 0)) return;
    const controller = new AbortController();
    void fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Sticker unavailable.");
        const image = limitImagePlayback(await response.arrayBuffer());
        if (!controller.signal.aborted) setImage(image);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailedSource(url);
      });
    return () => controller.abort();
  }, [hasEnteredView, url, playback, image]);

  useEffect(() => {
    if (!image) return;
    // A fresh object URL restarts the decoder without downloading the sticker again.
    const objectUrl = URL.createObjectURL(image);
    setSource(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [image, playback]);

  const visibleSource = source && source !== failedSource ? source : previewUrl;
  return (
    <span ref={ref} className="grid size-full place-items-center">
      {visibleSource && visibleSource !== failedSource ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={visibleSource}
          src={visibleSource}
          alt=""
          width={160}
          height={160}
          referrerPolicy="no-referrer"
          loading={visibleSource === previewUrl ? "lazy" : undefined}
          onError={() => setFailedSource(visibleSource)}
          className="block size-full object-contain"
        />
      ) : (
        <span className="text-center text-xs">
          {failedSource ? fallback : null}
        </span>
      )}
    </span>
  );
}
