import { Download, ImageIcon, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { Button } from "@repo/ui/button";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import {
  messageAttachmentLabels,
  type MessageAttachmentKind,
} from "@/lib/uploads/messageAttachments";
import MessageVoicePlayer from "./MessageVoicePlayer";

const sentDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function MessagePhoto({
  url,
  senderName,
  senderAvatarUrl,
  createdAt,
}: Readonly<{
  url: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  createdAt: string;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<
    "loading" | "loaded" | "failed"
  >("loading");

  return (
    <>
      <Bubble variant="ghost" className="max-w-full">
        <BubbleContent
          asChild
          className="grid aspect-4/3 w-60 max-w-full place-items-center overflow-hidden rounded-lg bg-secondary"
        >
          <button
            type="button"
            aria-label={`View photo from ${senderName}`}
            aria-haspopup="dialog"
            onClick={() => {
              setPhotoStatus("loading");
              dialog.current?.showModal();
              setOpen(true);
            }}
          >
            {thumbnailFailed ? (
              <span className="flex items-center gap-2 p-3 text-sm">
                <ImageIcon aria-hidden="true" className="size-4" /> Photo
                preview unavailable
              </span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- The private attachment route requires the viewer's session.
              <img
                src={url}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setThumbnailFailed(true)}
                className="size-full object-contain"
              />
            )}
          </button>
        </BubbleContent>
      </Bubble>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onContextMenu={(event) => event.stopPropagation()}
        className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none flex-col overflow-y-auto overscroll-contain bg-background text-text open:flex backdrop:overflow-hidden backdrop:overscroll-contain"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-border bg-surface pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))]">
          <form method="dialog">
            <Button
              type="submit"
              size="icon-lg"
              variant="ghost"
              className="rounded-full"
              aria-label="Close photo viewer"
            >
              <X aria-hidden="true" />
            </Button>
          </form>
          <span className="shrink-0">
            <FursonaAvatar
              size="sm"
              name={senderName}
              src={senderAvatarUrl}
              alt=""
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 id={titleId} className="wrap-anywhere text-sm font-semibold">
              <span className="sr-only">Photo from </span>
              {senderName}
            </h1>
            <time
              dateTime={createdAt}
              className="block text-xs text-text-muted"
            >
              {sentDate.format(new Date(createdAt))}
            </time>
          </div>
          <Button
            asChild
            size="icon-lg"
            variant="ghost"
            className="rounded-full"
          >
            <a href={`${url}&download=1`} aria-label="Download photo">
              <Download aria-hidden="true" />
            </a>
          </Button>
        </header>

        {open && (
          <div className="relative mr-[env(safe-area-inset-right)] mb-[env(safe-area-inset-bottom)] ml-[env(safe-area-inset-left)] grid min-h-0 flex-1 place-items-center">
            {photoStatus !== "failed" && (
              // eslint-disable-next-line @next/next/no-img-element -- The private attachment route requires the viewer's session.
              <img
                src={url}
                alt={`Photo from ${senderName}`}
                className="absolute inset-0 size-full object-contain"
                style={{
                  visibility: photoStatus === "loaded" ? "visible" : "hidden",
                }}
                onLoad={() => setPhotoStatus("loaded")}
                onError={() => setPhotoStatus("failed")}
              />
            )}
            {photoStatus !== "loaded" && (
              <output className="p-4 text-sm text-text-muted">
                {photoStatus === "loading"
                  ? "Loading photo…"
                  : "Photo unavailable"}
              </output>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

export default function MessageAttachment({
  chatId,
  messageId,
  actor,
  kind,
  senderName,
  senderAvatarUrl,
  createdAt,
}: Readonly<{
  chatId: string;
  messageId: string;
  actor: string;
  kind: MessageAttachmentKind;
  senderName: string;
  senderAvatarUrl?: string | null;
  createdAt: string;
}>) {
  const url = `/api/social/messages/${chatId}/attachment/${messageId}?as=${encodeURIComponent(actor)}`;
  if (kind === "image") {
    return (
      <MessagePhoto
        key={url}
        {...{ url, senderName, senderAvatarUrl, createdAt }}
      />
    );
  }
  return (
    <Bubble variant="muted" className="max-w-full">
      <BubbleContent className="w-64 max-w-full space-y-1 rounded-xl p-2">
        {kind === "voice" ? (
          <MessageVoicePlayer key={url} url={url} />
        ) : (
          <>
            <video
              controls
              playsInline
              preload="none"
              width={256}
              height={144}
              src={url}
              aria-label="Video message"
              className="aspect-video h-auto w-full rounded-lg bg-black"
            >
              <track kind="captions" />
            </video>
            <a
              href={`${url}&download=1`}
              className="inline-flex min-h-11 items-center gap-2 text-sm underline"
            >
              <Download aria-hidden="true" className="size-4" />
              Download {messageAttachmentLabels.video.toLowerCase()}
            </a>
          </>
        )}
      </BubbleContent>
    </Bubble>
  );
}
