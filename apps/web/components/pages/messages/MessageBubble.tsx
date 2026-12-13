import Image from "next/image";
import { useState } from "react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { cn } from "@repo/ui/lib/utils";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import {
  Emoji,
  emojiTokenPattern,
  getMessageBodyInfo,
} from "./media-picker/EmojiProvider";
import useIsMobile from "@/hooks/useIsMobile";

const klipyMediaPattern = /^https:\/\/static\d*\.klipy\.com\//i;

function SharedMedia({
  url,
  timestamp,
  timestampDate,
  mine,
}: Readonly<{
  url: string;
  timestamp: string;
  timestampDate: string;
  mine: boolean;
}>) {
  const { reduceMotion } = useAppPreferences();
  const isMobile = useIsMobile();
  const [paused, setPaused] = useState(reduceMotion);
  const [hovering, setHovering] = useState(false);
  const playing = !paused || hovering;

  return (
    <button
      type="button"
      className="group/media relative inline-flex max-w-full pb-1.5 touch-manipulation rounded-xl focus:outline-2 focus:outline-offset-2 focus:outline-primary"
      aria-label={playing ? "Pause shared media" : "Play shared media"}
      onPointerEnter={() => setHovering(true)}
      onPointerLeave={() => setHovering(false)}
      onClick={() => setPaused((current) => !current)}
    >
      {playing ? (
        <Image
          unoptimized
          referrerPolicy="no-referrer"
          src={url}
          width={256}
          height={256}
          decoding="async"
          alt="Shared sticker or GIF; tap to pause or play"
          className="aspect-square w-48 max-w-[min(70vw,12rem)] rounded-xl object-contain sm:w-56 sm:max-w-56"
        />
      ) : (
        <div className="flex aspect-square w-48 max-w-[min(70vw,12rem)] items-center justify-center rounded-xl bg-secondary px-3 text-center text-xs text-text-muted underline sm:w-56 sm:max-w-56">
          Media paused — {isMobile ? "tap to play" : "hover to play"}
        </div>
      )}

      <time
        dateTime={timestampDate}
        className={cn(
          "pointer-events-none absolute bottom-1 rounded-full bg-secondary/60 py-1.5 px-2 text-[10px] backdrop-blur-xl leading-none text-text",
          mine ? "right-1" : "left-1",
        )}
      >
        {timestamp}
      </time>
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
    if (emojiCount === 1) emojiClassName = "size-20 text-7xl";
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
}: Readonly<{
  body: string;
  mine: boolean;
  timestamp: string;
  timestampDate: string;
  animateOnEntry?: boolean;
}>) {
  const trimmedBody = body.trim();
  const text = klipyMediaPattern.test(trimmedBody)
    ? null
    : getMessageBodyInfo(body);
  const frameless = text === null || text.emojiOnly;

  let variant: "outline" | "ghost" | "default" = "outline";
  if (frameless) variant = "ghost";
  else if (mine) variant = "default";

  let bubbleContentClassName = "rounded-bl-md";
  if (frameless) bubbleContentClassName = "border-0";
  else if (mine) bubbleContentClassName = "rounded-br-md";

  return (
    <Bubble variant={variant} className="max-w-full">
      <BubbleContent
        className={cn("overflow-visible wrap-anywhere", bubbleContentClassName)}
      >
        {text ? (
          <div className={cn("relative", text.emojiOnly && "inline-flex pb-4")}>
            <MessageText {...text} animateOnEntry={animateOnEntry} />
            {text.emojiOnly && (
              <time
                dateTime={timestampDate}
                className={cn(
                  "pointer-events-none absolute bottom-0 rounded-full bg-secondary/60 py-1 px-2 text-[10px] backdrop-blur-xl leading-none text-text",
                  mine ? "right-0" : "left-0",
                )}
              >
                {timestamp}
              </time>
            )}
          </div>
        ) : (
          <SharedMedia
            url={trimmedBody}
            timestamp={timestamp}
            timestampDate={timestampDate}
            mine={mine}
          />
        )}
      </BubbleContent>
    </Bubble>
  );
}
