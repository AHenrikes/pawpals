import { useState } from "react";
import { Play } from "lucide-react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { cn } from "@repo/ui/lib/utils";
import { parseKlipyMedia } from "@/lib/uploads/klipyMedia";
import {
  Emoji,
  emojiTokenPattern,
  getMessageBodyInfo,
} from "./media-picker/EmojiProvider";

export function getMessageContent(body: string) {
  const media = parseKlipyMedia(body);
  return media
    ? { media, text: null }
    : { media: null, text: getMessageBodyInfo(body) };
}

function SharedMedia({
  url,
  previewUrl,
  timestamp,
  timestampDate,
  mine,
  showTimestamp,
}: Readonly<{
  url: string;
  previewUrl?: string | null;
  timestamp: string;
  timestampDate: string;
  mine: boolean;
  showTimestamp: boolean;
}>) {
  const [playing, setPlaying] = useState(false);
  const [failedSource, setFailedSource] = useState<string>();
  const source = playing ? url : previewUrl;

  return (
    <button
      type="button"
      className="relative inline-flex min-h-11 min-w-11 max-w-full touch-manipulation items-center justify-center overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      aria-label={
        playing ? "Stop shared GIF or sticker" : "Play shared GIF or sticker"
      }
      onClick={() => {
        setFailedSource(undefined);
        setPlaying(!playing);
      }}
    >
      {source && source !== failedSource ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={source}
          referrerPolicy="no-referrer"
          src={source}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => {
            setFailedSource(source);
            setPlaying(false);
          }}
          className="block h-auto max-h-[60vh] w-auto max-w-[min(70vw,24rem)] object-contain"
        />
      ) : (
        <span className="grid h-20 w-32 place-items-center rounded-xl bg-secondary" />
      )}
      {!playing && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full bg-background/90 p-2 text-text"
        >
          <Play className="size-4" />
        </span>
      )}

      {showTimestamp && (
        <time
          dateTime={timestampDate}
          className={cn(
            "pointer-events-none absolute bottom-0.5 rounded-lg bg-background/90 p-1.5 text-[10px] leading-none text-text",
            mine ? "right-0.5" : "left-0.5",
          )}
        >
          {timestamp}
        </time>
      )}
    </button>
  );
}

function MessageText({
  parts,
  emojiCount,
  emojiOnly,
  animateOnEntry,
}: Readonly<
  ReturnType<typeof getMessageBodyInfo> & { animateOnEntry?: boolean }
>) {
  let emojiClassName = "size-5 text-xl";
  if (emojiOnly) {
    if (emojiCount === 1) emojiClassName = "size-[86px] text-7xl";
    else if (emojiCount === 2) emojiClassName = "size-14 text-5xl";
    else emojiClassName = "size-9 text-3xl";
  }

  return (
    <span
      className={cn(
        "whitespace-pre-wrap wrap-anywhere leading-relaxed rounded-xl overflow-hidden",
        emojiOnly && "flex flex-wrap items-center gap-1",
      )}
    >
      {parts.map((part, index) =>
        emojiTokenPattern.test(part) ? (
          <Emoji
            key={`${part}-${index}`}
            value={part}
            className={emojiClassName}
            animateOnEntry={animateOnEntry}
          />
        ) : (
          part
        ),
      )}
    </span>
  );
}

export default function MessageBubble({
  content: { media, text },
  mine,
  timestamp,
  timestampDate,
  animateOnEntry = false,
  showTimestamp,
}: Readonly<{
  content: ReturnType<typeof getMessageContent>;
  mine: boolean;
  timestamp: string;
  timestampDate: string;
  animateOnEntry?: boolean;
  showTimestamp: boolean;
}>) {
  const frameless = text === null || text.emojiOnly;

  let variant: "secondary" | "ghost" | "default" = "secondary";
  if (frameless) variant = "ghost";
  else if (mine) variant = "default";

  let bubbleContentClassName = "rounded-bl-xs";
  if (frameless) bubbleContentClassName = "border-0";
  else if (mine) bubbleContentClassName = "rounded-br-xs";

  return (
    <Bubble variant={variant} className="max-w-2/3">
      <BubbleContent
        className={cn(
          "px-4 py-1.5 rounded-xl overflow-visible wrap-anywhere",
          showTimestamp && bubbleContentClassName,
        )}
      >
        {text ? (
          <div
            className={cn(
              "relative",
              text.emojiOnly && showTimestamp && " pb-4",
              mine ? "text-end" : "text-start",
            )}
          >
            <MessageText {...text} animateOnEntry={animateOnEntry} />
            {text.emojiOnly && showTimestamp && (
              <time
                dateTime={timestampDate}
                className={cn(
                  "pointer-events-none absolute bottom-0 rounded-full bg-background/90 px-2.5 py-1 text-[11.8px] leading-none text-text",
                  mine ? "right-0" : "left-0",
                )}
              >
                {timestamp}
              </time>
            )}
          </div>
        ) : (
          <SharedMedia
            key={media.url}
            url={media.url}
            previewUrl={media.previewUrl}
            timestamp={timestamp}
            timestampDate={timestampDate}
            mine={mine}
            showTimestamp={showTimestamp}
          />
        )}
      </BubbleContent>
    </Bubble>
  );
}
