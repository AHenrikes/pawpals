import { Download, ImageIcon } from "lucide-react";
import { useState } from "react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";

export default function MessageAttachment({
  chatId,
  messageId,
  actor,
  kind,
}: Readonly<{
  chatId: string;
  messageId: string;
  actor: string;
  kind: "image" | "voice";
}>) {
  const [failed, setFailed] = useState(false);
  const url = `/api/social/messages/${chatId}/attachment/${messageId}?as=${encodeURIComponent(actor)}`;
  return (
    <Bubble
      variant={kind === "voice" ? "muted" : "ghost"}
      className="max-w-full"
    >
      {kind === "voice" ? (
        <BubbleContent className="w-60 max-w-full space-y-1 rounded-xl p-2">
          <audio
            controls
            preload="none"
            src={url}
            aria-label="Voice note"
            className="w-full"
          >
            <track kind="captions" />
          </audio>

          <a
            href={`${url}&download=1`}
            className="inline-flex min-h-11 items-center gap-2 text-sm underline"
          >
            <Download aria-hidden="true" className="size-4" /> Download voice
            note
          </a>
        </BubbleContent>
      ) : (
        <BubbleContent
          asChild
          className="grid aspect-[4/3] w-60 max-w-full place-items-center rounded-lg bg-secondary"
        >
          <a
            href={url}
            target="_blank"
            rel="noopener"
            aria-label="Open attached image in a new tab"
          >
            {failed ? (
              <span className="flex items-center gap-2 p-3 text-sm">
                <ImageIcon aria-hidden="true" className="size-4" /> Image
                unavailable
              </span>
            ) : (
              <img
                src={url}
                alt="Attachments"
                loading="lazy"
                decoding="async"
                onError={() => setFailed(true)}
                className="size-full object-contain"
              />
            )}
          </a>
        </BubbleContent>
      )}
    </Bubble>
  );
}
