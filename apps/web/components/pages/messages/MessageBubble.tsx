import { useState } from "react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { cn } from "@repo/ui/lib/utils";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import {
  Emoji,
  emojiTokenPattern,
  getMessageBodyInfo,
} from "./media-picker/EmojiProvider";

const klipyMediaPattern = /^https:\/\/static\d*\.klipy\.com\//i;

function getMediaSources(value: string) {
  const marker = "#pawpals-preview=";
  const markerIndex = value.indexOf(marker);
  if (markerIndex < 0) return { url: value, previewUrl: null };
  const url = value.slice(0, markerIndex);
  try {
    return {
      url,
      previewUrl: decodeURIComponent(value.slice(markerIndex + marker.length)),
    };
  } catch {
    return { url, previewUrl: null };
  }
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
  const { reduceMotion } = useAppPreferences();
  const [paused, setPaused] = useState(reduceMotion);
  const [hovering, setHovering] = useState(false);
  const playing = !paused || hovering;

  return (
    <button
      type="button"
      className="group/media relative inline-flex max-w-full touch-manipulation overflow-hidden rounded-xl focus:outline-2 focus:outline-offset-2 focus:outline-primary/10"
      aria-label={playing ? "Pause shared media" : "Play shared media"}
      onPointerEnter={() => setHovering(true)}
      onPointerLeave={() => setHovering(false)}
      onClick={() => setPaused((current) => !current)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        referrerPolicy="no-referrer"
        src={playing ? url : (previewUrl ?? url)}
        alt="Shared sticker or GIF; tap to pause or play"
        className={cn(
          "block h-auto max-h-[60vh] w-auto max-w-[min(70vw,24rem)] rounded-xl object-contain sm:max-w-[24rem]",
          !playing && !previewUrl && "blur-md",
        )}
      />
      {!playing && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xl bg-background/10 border border-foreground/10 backdrop-blur-md"
        />
      )}

      {showTimestamp && (
        <time
          dateTime={timestampDate}
          className={cn(
            "pointer-events-none absolute bottom-0.5 bg-secondary/20 rounded-lg py-1.5 px-1.5 text-[10px] backdrop-blur-xl leading-none text-text",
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
  body,
  mine,
  timestamp,
  timestampDate,
  animateOnEntry = false,
  showTimestamp,
}: Readonly<{
  body: string;
  mine: boolean;
  timestamp: string;
  timestampDate: string;
  animateOnEntry?: boolean;
  showTimestamp: boolean;
}>) {
  const trimmedBody = body.trim();
  const mediaSources = getMediaSources(trimmedBody);
  const text = klipyMediaPattern.test(trimmedBody)
    ? null
    : getMessageBodyInfo(body);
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
                  "pointer-events-none absolute bottom-0 rounded-full py-1 px-2.5 text-[11.8px] backdrop-blur-xl leading-none text-text",
                  mine ? "right-0" : "left-0",
                )}
              >
                {timestamp}
              </time>
            )}
          </div>
        ) : (
          <SharedMedia
            url={mediaSources.url}
            previewUrl={mediaSources.previewUrl}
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
