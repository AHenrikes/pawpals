import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  CornerUpLeft,
  Forward,
  Pencil,
  Pin,
  SquareCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@repo/ui/context-menu";
import { toast } from "@repo/ui/sonner";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { cn } from "@repo/ui/lib/utils";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@repo/ui/message";
import { getMessageBodyInfo } from "./media-picker/EmojiProvider";
import type { Conversation, Message as ChatMessage } from "./useMessagesPage";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import MessageBubble from "./MessageBubble";

export default function MessageRow({
  message,
  mine,
  senderName,
  senderAvatarUrl,
  showSenderName,
  showAvatar,
  timestamp,
  animateOnEntry = false,
  showTimestamp,
  onAction,
  onForward,
  forwardDestinations,
  onReply,
  onEdit,
  selected,
  selectionMode,
  onToggleSelection,
  replyPreview,
  replySenderName,
}: Readonly<{
  message: ChatMessage;
  mine: boolean;
  senderName: string;
  senderAvatarUrl?: string | null;
  showSenderName: boolean;
  showAvatar: boolean;
  timestamp: string;
  animateOnEntry?: boolean;
  showTimestamp: boolean;
  onAction: (
    id: string,
    action: "edit" | "delete" | "pin" | "unpin",
    body?: string,
  ) => Promise<void>;
  onForward: (destination: string, body: string) => Promise<void>;
  forwardDestinations: Conversation[];
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelection: (id: string) => void;
  replyPreview?: string;
  replySenderName?: string;
}>) {
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const forwardDialog = useRef<HTMLDialogElement>(null);
  const editDeadline = new Date(message.created_at).getTime() + 60_000;
  const canEdit = mine && now < editDeadline;

  useEffect(() => {
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, editDeadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [editDeadline]);

  const run = async (action: "delete" | "pin" | "unpin") => {
    setBusy(true);
    try {
      await onAction(message.id, action);
      const success = {
        delete: "Message deleted for you",
        pin: "Message pinned",
        unpin: "Message unpinned",
      }[action];
      toast.success(success);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const isMedia = /^https:\/\/static\d*\.klipy\.com\//i.test(
    message.body.trim(),
  );
  const isEmojiOnly = !isMedia && getMessageBodyInfo(message.body).emojiOnly;
  const openMenu = (target: HTMLElement, x: number, y: number) => {
    target.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
      }),
    );
  };
  const submitForward = async () => {
    if (!destination || busy) return;
    setBusy(true);
    try {
      await onForward(destination, message.body);
      forwardDialog.current?.close();
      toast.success("Message forwarded");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <Message
            align={mine ? "end" : "start"}
            className={cn(selectionMode && "pl-11")}
            onClick={(event) => {
              if (
                (event.target as HTMLElement).closest(
                  "button, a, label, textarea, input, select",
                )
              )
                return;
              if (selectionMode) onToggleSelection(message.id);
              else if (window.matchMedia("(max-width: 767px)").matches)
                openMenu(event.currentTarget, event.clientX, event.clientY);
            }}
          >
            {selectionMode && (
              <label className="absolute left-0 top-1/2 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={`Select message: ${message.body.slice(0, 40)}`}
                  checked={selected}
                  onChange={() => onToggleSelection(message.id)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex size-6 items-center justify-center rounded-full border-2 border-primary bg-background text-transparent peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
                >
                  <Check className="size-4" />
                </span>
              </label>
            )}
            <MessageAvatar
              aria-hidden="true"
              className={cn(
                "size-8 group-has-data-[slot=message-footer]/message:-translate-y-5",
                !showAvatar && "hidden",
                mine && "hidden",
              )}
            >
              <FursonaAvatar
                size="sm"
                name={senderName}
                alt=""
                src={senderAvatarUrl}
              />
            </MessageAvatar>

            <MessageContent className="max-w-[85%] gap-1 sm:max-w-[75%]">
              <MessageHeader
                className={
                  showSenderName ? "wrap-anywhere text-text-muted" : "sr-only"
                }
              >
                {mine ? "You" : senderName}
              </MessageHeader>

              {message.reply_to && (
                <div
                  className={cn(
                    "w-fit max-w-full rounded-md border-l-2 border-primary bg-secondary/60 px-2 py-1 text-xs text-text-muted",
                    mine && "self-end",
                  )}
                >
                  {replySenderName && (
                    <span className="block font-medium">{replySenderName}</span>
                  )}
                  <span className="block truncate">
                    {replyPreview ?? "Original message"}
                  </span>
                </div>
              )}
              <MessageBubble
                body={message.body}
                mine={mine}
                timestamp={timestamp}
                timestampDate={message.created_at}
                animateOnEntry={animateOnEntry}
                showTimestamp={showTimestamp}
              />

              <div className="flex items-center gap-1 px-1.5">
                {message.pinned && (
                  <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                    <Pin className="size-3" /> Pinned
                  </span>
                )}
                {message.edited_at && (
                  <span className="text-xs text-text-muted">Edited</span>
                )}
              </div>

              {!isMedia && !isEmojiOnly && showTimestamp && (
                <MessageFooter className="gap-1 text-text-muted px-1.5">
                  <time dateTime={message.created_at}>{timestamp}</time>
                </MessageFooter>
              )}
            </MessageContent>
            <button
              type="button"
              className="sr-only focus:not-sr-only focus:absolute focus:bottom-0 focus:right-0 focus:z-10 focus:rounded-lg focus:bg-background focus:p-2"
              aria-label={`Actions for message: ${message.body.slice(0, 40)}`}
              onClick={(event) => {
                event.stopPropagation();
                const rect = event.currentTarget.getBoundingClientRect();
                openMenu(
                  event.currentTarget.parentElement!,
                  rect.left,
                  rect.bottom,
                );
              }}
            >
              Message actions
            </button>
          </Message>
        </ContextMenuTrigger>

        <ContextMenuContent className="min-w-48">
          {!mine && (
            <ContextMenuItem
              className="min-h-11"
              onSelect={() => onReply(message)}
            >
              <CornerUpLeft /> Reply
            </ContextMenuItem>
          )}
          <ContextMenuItem
            className="min-h-11"
            onSelect={() =>
              void navigator.clipboard.writeText(message.body).then(
                () => toast.success("Copied"),
                () => toast.error("Could not copy text"),
              )
            }
          >
            <Copy /> Copy text
          </ContextMenuItem>
          <ContextMenuItem
            className="min-h-11"
            onSelect={() => void run(message.pinned ? "unpin" : "pin")}
          >
            <Pin /> {message.pinned ? "Unpin" : "Pin"}
          </ContextMenuItem>
          <ContextMenuItem
            className="min-h-11"
            onSelect={() => {
              setDestination("");
              requestAnimationFrame(() => forwardDialog.current?.showModal());
            }}
          >
            <Forward /> Forward
          </ContextMenuItem>
          <ContextMenuItem
            className="min-h-11"
            onSelect={() => onToggleSelection(message.id)}
          >
            <SquareCheck /> {selected ? "Deselect" : "Select"}
          </ContextMenuItem>
          {mine && canEdit && (
            <ContextMenuItem
              className="min-h-11"
              disabled={!canEdit || isMedia}
              onSelect={() => onEdit(message)}
            >
              <Pencil /> Edit
            </ContextMenuItem>
          )}
          <ContextMenuItem
            className="min-h-11"
            variant="destructive"
            onSelect={() => {
              if (window.confirm("Delete this message for you?"))
                void run("delete");
            }}
          >
            <Trash2 /> Delete for me
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <dialog
        ref={forwardDialog}
        aria-labelledby={`forward-title-${message.id}`}
        className="m-auto w-[min(90vw,24rem)] rounded-xl border bg-background p-5 text-text shadow-xl backdrop:bg-black/50"
        onClose={() => setDestination("")}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitForward();
          }}
        >
          <h2
            id={`forward-title-${message.id}`}
            className="mb-3 text-lg font-semibold"
          >
            Forward message
          </h2>
          <label htmlFor={`forward-${message.id}`} className="mb-2 block">
            Conversation
          </label>
          <select
            id={`forward-${message.id}`}
            required
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            className="mb-4 min-h-11 w-full rounded-lg border bg-background px-3"
          >
            <option value="">Choose a conversation</option>
            {forwardDestinations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.display_name}
              </option>
            ))}
          </select>
          {forwardDestinations.length === 0 && (
            <p className="mb-3 text-sm text-text-muted">
              No other conversations available.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => forwardDialog.current?.close()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !destination}>
              Forward
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
