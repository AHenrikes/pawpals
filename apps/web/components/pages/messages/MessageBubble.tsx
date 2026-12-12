import Image from "next/image";
import { useState } from "react";
import { Button } from "@repo/ui/button";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { cn } from "@repo/ui/lib/utils";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import {
  Emoji,
  emojiTokenPattern,
  getMessageBodyInfo,
} from "./media-picker/EmojiProvider";

const klipyMediaPattern = /^https:\/\/static\d*\.klipy\.com\//i;

function SharedMedia({ url }: Readonly<{ url: string }>) {
  const { reduceMotion } = useAppPreferences();
  const [playing, setPlaying] = useState(false);

  if (reduceMotion) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center underline"
      >
        Open shared GIF or sticker (animated)
      </a>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {playing && (
        <Image
          unoptimized
          referrerPolicy="no-referrer"
          src={url}
          width={256}
          height={256}
          decoding="async"
          alt="Shared sticker or GIF"
          className="aspect-square w-64 max-w-full rounded-xl object-contain"
        />
      )}
      <Button
        type="button"
        variant="outline"
        className="min-h-11 whitespace-normal"
        onClick={() => setPlaying((current) => !current)}
      >
        {playing ? "Stop animation" : "Play shared GIF or sticker"}
      </Button>
    </div>
  );
}

function MessageText({
  parts,
  emojiCount,
  emojiOnly,
}: Readonly<ReturnType<typeof getMessageBodyInfo>>) {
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
}: Readonly<{ body: string; mine: boolean }>) {
  const trimmedBody = body.trim();
  const text = klipyMediaPattern.test(trimmedBody)
    ? null
    : getMessageBodyInfo(body);
  const frameless = text === null || text.emojiOnly;
  const variant = frameless ? "ghost" : mine ? "default" : "outline";

  return (
    <Bubble variant={variant} className="max-w-full">
      <BubbleContent
        className={cn(
          "overflow-visible wrap-anywhere",
          frameless ? "border-0" : mine ? "rounded-br-md" : "rounded-bl-md",
        )}
      >
        {text ? <MessageText {...text} /> : <SharedMedia url={trimmedBody} />}
      </BubbleContent>
    </Bubble>
  );
}
