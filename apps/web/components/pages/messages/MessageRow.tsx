import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  CircleCheckIcon,
  CopyIcon,
  CornerUpLeft,
  Ellipsis,
  ForwardIcon,
  Pencil,
  Pin,
  PinIcon,
  Trash2,
} from "lucide-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@repo/ui/context-menu";
import { toast } from "@repo/ui/sonner";
import { Button } from "@repo/ui/button";
import { Bubble, BubbleContent } from "@repo/ui/bubble";
import { messageReactions } from "@/lib/api/messageRoute";
import { messageAttachmentLabels } from "@/lib/uploads/messageAttachments";
import MessageAttachment from "./MessageAttachment";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { cn } from "@repo/ui/lib/utils";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@repo/ui/message";
import type { Message as ChatMessage } from "@/types/messages";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import MessageBubble, { getMessageContent } from "./MessageBubble";
import { TypographySmall } from "@repo/ui/typography";

export default function MessageRow({
  message,
  chatId,
  actor,
  onReaction,
  onReport,
  onJump,
  mine,
  senderName,
  senderAvatarUrl,
  showSenderName,
  showAvatar,
  timestamp,
  showTimestamp,
  onAction,
  onForward,
  onReply,
  onEdit,
  selected,
  selectionMode,
  onToggleSelection,
  replyPreview,
  replySenderName,
}: Readonly<{
  message: ChatMessage;
  chatId: string;
  actor?: string;
  onReaction: (
    messageId: string,
    emoji: string,
    active: boolean,
  ) => Promise<void>;
  onReport: (messageId: string) => void;
  onJump: (messageId: string) => void;
  mine: boolean;
  senderName: string;
  senderAvatarUrl?: string | null;
  showSenderName: boolean;
  showAvatar: boolean;
  timestamp: string;
  showTimestamp: boolean;
  onAction: (
    id: string,
    action: "edit" | "delete" | "pin" | "unpin",
    body?: string,
  ) => Promise<void>;
  onForward: (message: ChatMessage) => void;
  onReply: (message: ChatMessage) => void;
  onEdit: (message: ChatMessage) => void;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelection: (id: string) => void;
  replyPreview?: string;
  replySenderName?: string;
}>) {
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [actionsOpen, setActionsOpen] = useState(false);
  const sentTimeId = useId();
  const backdropRef = useRef<HTMLButtonElement>(null);
  const editDeadline = new Date(message.created_at).getTime() + 60_000;
  const canEdit = mine && now < editDeadline && !message.attachment_kind;

  useEffect(() => {
    if (!canEdit) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      editDeadline - Date.now(),
    );
    return () => window.clearTimeout(timer);
  }, [canEdit, editDeadline]);

  const run = async (action: "delete" | "pin" | "unpin") => {
    if (busy) return;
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
  const content = useMemo(
    () => getMessageContent(message.body, Boolean(message.attachment_kind)),
    [message.body, message.attachment_kind],
  );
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
  const toggleReaction = (emoji: string) => {
    if (busy) return;
    setBusy(true);
    void onReaction(
      message.id,
      emoji,
      !message.reactions?.find((reaction) => reaction.emoji === emoji)?.mine,
    )
      .catch((cause) => toast.error(getErrorMessage(cause)))
      .finally(() => setBusy(false));
  };

  const contextMenuItem = [
    {
      label: "Copy text",
      icon: CopyIcon,
      onSelect: () =>
        void navigator.clipboard.writeText(message.body).then(
          () => toast.success("Copied"),
          () => toast.error("Could not copy text"),
        ),
    },

    {
      label: message.pinned ? "Unpin" : "Pin",
      icon: PinIcon,
      onSelect: () => void run(message.pinned ? "unpin" : "pin"),
    },

    {
      label: selected ? "Deselect" : "Select",
      icon: CircleCheckIcon,
      onSelect: () => onToggleSelection(message.id),
    },
  ];

  const showBubble =
    !message.attachment_kind ||
    message.body !== messageAttachmentLabels[message.attachment_kind];

  return (
    <>
      {actionsOpen &&
        createPortal(
          <button
            ref={backdropRef}
            type="button"
            aria-label="Close message actions"
            className="fixed inset-0 z-40 touch-manipulation bg-black/25 md:hidden"
            onClick={() => setActionsOpen(false)}
          />,
          document.body,
        )}
      <ContextMenu
        open={actionsOpen}
        modal={false}
        onOpenChange={setActionsOpen}
      >
        <ContextMenuTrigger asChild>
          <Message
            align={mine ? "end" : "start"}
            data-message-id={message.id}
            tabIndex={-1}
            className={cn(
              selectionMode && "pl-11",
              actionsOpen && "rounded-xl bg-surface/50",
            )}
            onClick={(event) => {
              if (
                (event.target as HTMLElement).closest(
                  "button, a, label, textarea, input, select, dialog",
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

            <MessageContent className="max-w-[min(90%,calc(100%-2.75rem))] gap-1">
              <MessageHeader
                className={
                  showSenderName ? "wrap-anywhere text-text-muted" : "sr-only"
                }
              >
                {mine ? "You" : senderName}
              </MessageHeader>

              {message.reply_to && (
                <Bubble
                  variant="muted"
                  align={mine ? "end" : "start"}
                  className="max-w-full"
                >
                  <BubbleContent
                    asChild
                    className="min-h-11 rounded-md border-l-2 border-l-primary px-2 py-1 text-xs text-text-muted motion-reduce:transition-none"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        message.reply_to && onJump(message.reply_to)
                      }
                    >
                      {replySenderName && (
                        <span className="block font-medium">
                          {replySenderName}
                        </span>
                      )}
                      <span className="block truncate">
                        {replyPreview ?? "Jump to original message"}
                      </span>
                    </button>
                  </BubbleContent>
                </Bubble>
              )}

              {message.attachment_kind && actor && (
                <MessageAttachment
                  chatId={chatId}
                  messageId={message.id}
                  actor={actor}
                  kind={message.attachment_kind}
                  senderName={senderName}
                  senderAvatarUrl={senderAvatarUrl}
                  createdAt={message.created_at}
                />
              )}

              {showBubble && (
                <MessageBubble
                  content={content}
                  mine={mine}
                  timestamp={timestamp}
                  timestampDate={message.created_at}
                  showTimestamp={showTimestamp}
                />
              )}

              {Boolean(message.reactions?.length) && (
                <fieldset
                  className="flex flex-wrap gap-1"
                  aria-label="Reactions"
                >
                  {message.reactions?.map((reaction) => (
                    <Button
                      type="button"
                      key={reaction.emoji}
                      size="sm"
                      variant={reaction.mine ? "secondary" : "outline"}
                      aria-pressed={reaction.mine}
                      aria-label={`${reaction.emoji} reaction, ${reaction.count}`}
                      className="min-h-11 rounded-full"
                      disabled={busy}
                      onClick={() => toggleReaction(reaction.emoji)}
                    >
                      {reaction.emoji} {reaction.count}
                    </Button>
                  ))}
                </fieldset>
              )}

              {(message.pinned || message.edited_at) && (
                <div
                  className={cn(
                    "flex items-center gap-1 px-1.5 text-xs text-text-muted",
                    mine && "self-end",
                  )}
                >
                  {message.pinned && (
                    <span className="inline-flex items-center gap-1">
                      <Pin aria-hidden="true" className="size-3" /> Pinned
                    </span>
                  )}
                  {message.edited_at && <span>Edited</span>}
                </div>
              )}

              {showTimestamp &&
                (!showBubble || (content.text && !content.text.emojis)) && (
                  <MessageFooter className="gap-1 text-text-muted px-1.5">
                    <time dateTime={message.created_at}>{timestamp}</time>
                  </MessageFooter>
                )}
            </MessageContent>

            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              className={cn(
                "sr-only absolute top-0 rounded-full opacity-0 group-hover/message:opacity-100",
                mine ? "inset-s-0" : "inset-e-0",
              )}
              aria-label={`Actions for message: ${message.body.slice(0, 40)}`}
              aria-haspopup="menu"
              aria-expanded={actionsOpen}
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
              <Ellipsis aria-hidden="true" />
            </Button>
          </Message>
        </ContextMenuTrigger>

        <ContextMenuContent
          aria-describedby={sentTimeId}
          onInteractOutside={(event) => {
            if (event.target === backdropRef.current) event.preventDefault();
          }}
        >
          {!mine && (
            <ContextMenuItem
              className="min-h-11 gap-3"
              onSelect={() => onReply(message)}
            >
              <CornerUpLeft className="size-4.5" /> Reply
            </ContextMenuItem>
          )}

          {contextMenuItem.map(({ label, icon: Icon, onSelect }) => (
            <ContextMenuItem
              key={label}
              onSelect={onSelect}
              className="min-h-11 gap-3"
            >
              <Icon className="size-4.5" />{" "}
              <TypographySmall>{label}</TypographySmall>
            </ContextMenuItem>
          ))}

          <ContextMenuItem
            className="min-h-11 gap-3"
            onSelect={() => onForward(message)}
          >
            <ForwardIcon className="size-4.5" /> Forward
          </ContextMenuItem>

          <fieldset
            className="grid grid-cols-6 gap-1 py-1"
            aria-label="Quick reactions"
          >
            {messageReactions.map((emoji) => (
              <ContextMenuItem
                key={emoji}
                aria-label={`React with ${emoji}`}
                className="min-h-11 justify-center px-1"
                onSelect={() => toggleReaction(emoji)}
              >
                {emoji}
              </ContextMenuItem>
            ))}
          </fieldset>

          {!mine && (
            <ContextMenuItem
              className="min-h-11"
              onSelect={() => onReport(message.id)}
            >
              Report message
            </ContextMenuItem>
          )}

          {mine && canEdit && (
            <ContextMenuItem
              className="min-h-11 gap-3"
              disabled={Boolean(content.media)}
              onSelect={() => onEdit(message)}
            >
              <Pencil className="size-4.5" /> Edit
            </ContextMenuItem>
          )}

          <ContextMenuItem
            className="min-h-11 gap-3"
            variant="destructive"
            onSelect={() => {
              if (window.confirm("Delete this message for you?"))
                void run("delete");
            }}
          >
            <Trash2 className="size-4.5" /> Delete for me
          </ContextMenuItem>

          <div
            id={sentTimeId}
            className="border-t border-border px-2 py-2 text-xs text-text-muted"
          >
            Sent at <time dateTime={message.created_at}>{timestamp}</time>
          </div>
        </ContextMenuContent>
      </ContextMenu>
    </>
  );
}
