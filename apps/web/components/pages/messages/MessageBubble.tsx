import { useState } from "react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { cn } from "@repo/ui/lib/utils";
import { parseKlipyMedia } from "@/lib/uploads/klipyMedia";
import { getMessageEmojis } from "./media-picker/messageEmoji";
import { useHasEnteredView } from "./media-picker/useHasEnteredView";
import KlipySticker from "./media-picker/KlipySticker";

export function getMessageContent(body: string, hasAttachment = false) {
  const media = parseKlipyMedia(body);
  return media
    ? { media, text: null }
    : {
        media: null,
        text: { body, emojis: hasAttachment ? null : getMessageEmojis(body) },
      };
}

const mediaButtonClass =
  "relative inline-grid min-h-11 min-w-11 max-w-full cursor-pointer touch-manipulation place-items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Gif({
  url,
  previewUrl,
}: Readonly<{ url: string; previewUrl: string | null }>) {
  const [source, setSource] = useState<string | null>(url);

  return (
    <div className="relative w-fit max-w-full">
      {source ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          referrerPolicy="no-referrer"
          src={source}
          alt="GIF"
          loading="lazy"
          decoding="async"
          onError={() =>
            setSource(source === url && previewUrl !== url ? previewUrl : null)
          }
          className="block h-auto max-h-[60vh] w-auto max-w-[min(100%,70vw,24rem)] rounded-xl object-contain"
        />
      ) : (
        <span className="grid min-h-20 w-32 max-w-full place-items-center rounded-xl bg-secondary p-2 text-center text-xs">
          GIF unavailable
        </span>
      )}

      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-1 rounded-md bg-background/85 px-1 text-xs text-text"
      >
        GIF
      </span>
    </div>
  );
}

function EmojiSticker({ value }: Readonly<{ value: string }>) {
  const { ref, hasEnteredView } = useHasEnteredView<HTMLButtonElement>();
  const [playback, setPlayback] = useState(0);

  return (
    <button
      ref={ref}
      type="button"
      aria-label={`Replay ${value} sticker`}
      className={cn(mediaButtonClass, "size-24 text-7xl leading-none")}
      onClick={() => setPlayback((current) => current + 1)}
    >
      <span
        key={playback}
        className={cn(
          (hasEnteredView || playback > 0) &&
            "animate-[message-sticker-pop_350ms_ease-out]",
        )}
      >
        {value}
      </span>
    </button>
  );
}

function SharedSticker({
  url,
  previewUrl,
}: Readonly<{ url: string; previewUrl: string | null }>) {
  const [playback, setPlayback] = useState(0);

  return (
    <button
      type="button"
      aria-label="Replay sticker"
      className={cn(mediaButtonClass, "size-36")}
      onClick={() => setPlayback((current) => current + 1)}
    >
      <KlipySticker
        url={url}
        previewUrl={previewUrl}
        playback={playback}
        fallback="Sticker unavailable"
      />
    </button>
  );
}

export default function MessageBubble({
  content: { media, text },
  mine,
  timestamp,
  timestampDate,
  showTimestamp,
}: Readonly<{
  content: ReturnType<typeof getMessageContent>;
  mine: boolean;
  timestamp: string;
  timestampDate: string;
  showTimestamp: boolean;
}>) {
  const emojis = text?.emojis;
  const stickerEmoji = emojis?.length === 1 ? emojis[0] : undefined;
  const frameless = Boolean(media || emojis);
  const variant = frameless ? "ghost" : mine ? "default" : "secondary";

  return (
    <Bubble variant={variant} className="max-w-full">
      <BubbleContent
        className={cn(
          "overflow-visible rounded-xl wrap-anywhere",
          frameless
            ? "relative flex border-0 leading-none"
            : cn(
                "px-3 py-1.5",
                showTimestamp && (mine ? "rounded-br-xs" : "rounded-bl-xs"),
              ),
          mine ? "text-end" : "text-start",
        )}
      >
        {text &&
          (stickerEmoji ? (
            <EmojiSticker key={stickerEmoji} value={stickerEmoji} />
          ) : (
            <span
              className={cn(
                "whitespace-pre-wrap",
                emojis
                  ? emojis.length === 2
                    ? "text-5xl leading-tight"
                    : "text-3xl leading-tight"
                  : "leading-relaxed",
              )}
            >
              {emojis ? emojis.join(" ") : text.body}
            </span>
          ))}

        {media &&
          (media.kind === "sticker" ? (
            <SharedSticker
              key={media.url}
              url={media.url}
              previewUrl={media.previewUrl}
            />
          ) : (
            <Gif
              key={media.url}
              url={media.url}
              previewUrl={media.previewUrl}
            />
          ))}

        {frameless && showTimestamp && (
          <time
            dateTime={timestampDate}
            className="pointer-events-none absolute right-1 bottom-1 rounded-md bg-background/85 px-1 py-0.5 text-xs leading-none text-text"
          >
            {timestamp}
          </time>
        )}
      </BubbleContent>
    </Bubble>
  );
}
