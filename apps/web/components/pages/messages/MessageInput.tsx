import {
  ArrowBigUpDashIcon,
  CheckIcon,
  CornerUpLeftIcon,
  CopyIcon,
  ForwardIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Button } from "@repo/ui/button";
import { toast } from "@repo/ui/sonner";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@repo/ui/input-group";
import { TypographyP, TypographySmall } from "@repo/ui/typography";
import { Popover, PopoverAnchor, PopoverContent } from "@repo/ui/popover";
import { KlipyMediaGrid } from "./media-picker/KlipyMediaGrid";
import {
  emojiShortcodes,
  findEmojiShortcodes,
} from "./media-picker/emojiShortcodes";
import type { Message } from "./useMessagesPage";
import MediaPicker from "./media-picker/MediaPicker";

export type MessageInputProps = {
  sendMessage: () => Promise<void>;
  sendMedia: (mediaUrl: string) => Promise<void>;
  draft: string;
  sending: boolean;
  setDraft: Dispatch<SetStateAction<string>>;
  replyTo?: Message | null;
  onCancelReply?: () => void;
  editMessage: Message | null;
  editText: string;
  setEditText: (text: string) => void;
  editBusy: boolean;
  cancelEdit: () => void;
  saveEdit: () => Promise<void>;
  selection?: {
    messages: Message[];
    onDelete: () => Promise<void>;
    onCopy: () => Promise<void>;
    onForward: () => void;
    onReply: () => void;
    onClear: () => void;
  };
};

function SelectionToolbar({
  selection,
}: Readonly<{ selection: NonNullable<MessageInputProps["selection"]> }>) {
  return (
    <div className="absolute bottom-0 w-full bg-linear-to-b from-transparent via-transparent to-background p-2">
      <fieldset className="mx-auto flex min-h-14 max-w-3xl items-center justify-center gap-2 rounded-full md:hidden">
        <legend className="sr-only">Selected message actions</legend>
        <Button
          type="button"
          variant="ghost"
          className="min-h-12 flex-1 rounded-full bg-secondary"
          disabled={selection.messages.length !== 1}
          title={
            selection.messages.length !== 1
              ? "Select one message to reply"
              : undefined
          }
          onClick={selection.onReply}
        >
          <CornerUpLeftIcon aria-hidden="true" /> Reply
        </Button>

        <Button
          type="button"
          variant="ghost"
          className="min-h-12 flex-1 rounded-full bg-secondary"
          onClick={selection.onForward}
        >
          <ForwardIcon aria-hidden="true" /> Forward
        </Button>
      </fieldset>

      <fieldset className="mx-auto hidden min-h-14 max-w-3xl grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-full bg-secondary px-2 md:grid">
        <legend className="sr-only">Selected message actions</legend>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-11 justify-self-start rounded-full"
          aria-label="Delete selected messages for me"
          title="Delete selected messages for me"
          onClick={() => void selection.onDelete()}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>

        <div className="flex min-w-0 items-center gap-1 text-sm font-medium">
          <output className="truncate">
            {selection.messages.length} message selected
          </output>
        </div>

        <div className="flex shrink-0 items-center justify-self-end gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-11 rounded-full"
            aria-label="Copy selected messages"
            title="Copy selected messages"
            onClick={() => void selection.onCopy()}
          >
            <CopyIcon aria-hidden="true" />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-11 rounded-full"
            aria-label="Forward selected messages"
            title="Forward selected messages"
            onClick={selection.onForward}
          >
            <ForwardIcon aria-hidden="true" />
          </Button>
        </div>
      </fieldset>
    </div>
  );
}

export default function MessageInput({
  sendMessage,
  sendMedia,
  draft,
  setDraft,
  sending,
  replyTo,
  onCancelReply,
  editMessage,
  editText,
  setEditText,
  editBusy,
  cancelEdit,
  saveEdit,
  selection,
}: Readonly<MessageInputProps>) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useId();
  const shortcutHintId = `${draftId}-shortcuts`;
  const [now, setNow] = useState(() => Date.now());
  const [shortcode, setShortcode] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [stickerSuggestion, setStickerSuggestion] = useState<{
    emoji: string;
    search: string;
  } | null>(null);
  const stickerSearch =
    !editMessage && draft.trim() === stickerSuggestion?.emoji
      ? stickerSuggestion.search
      : null;
  const matches = shortcode ? findEmojiShortcodes(shortcode.query) : [];
  const editDeadline = editMessage
    ? new Date(editMessage.created_at).getTime() + 60_000
    : null;
  const editExpired = editDeadline !== null && now >= editDeadline;

  useEffect(() => {
    if (replyTo || editMessage) draftRef.current?.focus();
  }, [replyTo, editMessage]);

  useEffect(() => {
    if (editDeadline === null) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, editDeadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [editDeadline]);

  const submit = () => {
    if (editMessage) {
      if (editExpired || editBusy) return;
      void saveEdit().catch((error: unknown) =>
        toast.error(getErrorMessage(error)),
      );
    } else {
      void sendMessage();
    }
  };

  const trackShortcode = (value: string, cursor: number) => {
    setStickerSuggestion(null);
    const before = value.slice(0, cursor);
    const match = /(?:^|[\s(])(:[a-z0-9_+-]{0,32})$/i.exec(before);
    const token = match?.[1];
    setShortcode(
      token
        ? {
            start: cursor - token.length,
            end: cursor,
            query: token.slice(1),
          }
        : null,
    );
  };

  const selectEmoji = (emoji: string, name: string) => {
    const textarea = draftRef.current;
    const value = editMessage ? editText : draft;
    const start = shortcode?.start ?? textarea?.selectionStart ?? value.length;
    const end = shortcode?.end ?? textarea?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    if (editMessage) setEditText(next);
    else setDraft(next);
    setShortcode(null);
    setStickerSuggestion(
      !editMessage && next.trim() === emoji ? { emoji, search: name } : null,
    );
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const contextOpen = Boolean(
    replyTo || editMessage || shortcode || stickerSearch,
  );

  if (selection?.messages.length)
    return <SelectionToolbar selection={selection} />;

  return (
    <div className="absolute bottom-0 shrink-0 w-full p-2 bg-linear-to-b from-transparent via-transparent to-background">
      <Popover
        open={contextOpen}
        onOpenChange={(open) => {
          if (!open) {
            setShortcode(null);
            setStickerSuggestion(null);
          }
        }}
      >
        <PopoverAnchor asChild>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="flex max-w-3xl gap-2 mx-auto"
          >
            <label htmlFor={draftId} className="sr-only">
              {editMessage ? "Edit message" : "Message"}
            </label>

            <InputGroup className="flex min-w-0 gap-2 px-1 border-none rounded-full has-[[data-slot=input-group-control]:focus-visible]:ring-0">
              {!editMessage && (
                <InputGroupAddon>
                  <Button
                    type="button"
                    size={"icon"}
                    variant={"ghost"}
                    aria-label="Add files/content"
                    disabled
                    title="File attachments are not available yet"
                    className="size-9 shrink-0 rounded-full"
                  >
                    <PlusIcon />
                  </Button>
                </InputGroupAddon>
              )}

              <InputGroupTextarea
                id={draftId}
                name="message"
                ref={draftRef}
                value={editMessage ? editText : draft}
                aria-describedby={shortcutHintId}
                enterKeyHint="send"
                onChange={(event) => {
                  if (editMessage) setEditText(event.target.value);
                  else setDraft(event.target.value);
                  trackShortcode(
                    event.target.value,
                    event.target.selectionStart,
                  );
                }}
                onKeyDown={(event) => {
                  const isImeComposing =
                    event.nativeEvent.isComposing ||
                    Reflect.get(event.nativeEvent, ["key", "Code"].join("")) ===
                      229;
                  if (event.key === "Escape" && (shortcode || stickerSearch)) {
                    setShortcode(null);
                    setStickerSuggestion(null);
                  } else if (
                    event.key === "Enter" &&
                    shortcode &&
                    matches[0] &&
                    !isImeComposing
                  ) {
                    event.preventDefault();
                    selectEmoji(matches[0].emoji, matches[0].name);
                  } else if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !isImeComposing
                  ) {
                    event.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                maxLength={4000}
                placeholder={editMessage ? "Edit message" : "Message"}
                className="max-h-36 min-h-9"
              />

              <div className="flex gap-2">
                {!editMessage && (
                  <InputGroupAddon align={"inline-end"}>
                    <MediaPicker
                      onSelect={(selection) => {
                        if (selection.kind === "emoji") {
                          setDraft((text) => text + selection.value);
                          const name = emojiShortcodes.find(
                            (item) => item.emoji === selection.value,
                          )?.name;
                          setStickerSuggestion(
                            name && !draft.trim()
                              ? { emoji: selection.value, search: name }
                              : null,
                          );
                          draftRef.current?.focus();
                          return;
                        }

                        void sendMedia(selection.value);
                      }}
                    />
                  </InputGroupAddon>
                )}

                <InputGroupAddon align={"inline-end"}>
                  <Button
                    type="submit"
                    disabled={
                      sending ||
                      editBusy ||
                      !(editMessage ? editText : draft).trim() ||
                      editExpired
                    }
                    size={"icon"}
                    variant={"primary"}
                    aria-label={
                      editMessage ? "Save edited message" : "Send message"
                    }
                    className="size-11 shrink-0 rounded-full"
                  >
                    {editMessage ? <CheckIcon /> : <ArrowBigUpDashIcon />}
                  </Button>
                </InputGroupAddon>
              </div>
            </InputGroup>
          </form>
        </PopoverAnchor>

        <PopoverContent
          side="top"
          align="center"
          collisionPadding={8}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (replyTo || editMessage) event.preventDefault();
          }}
          className="max-h-[min(22rem,var(--radix-popover-content-available-height))] w-[min(46rem,calc(100vw-1rem))] text-text-muted min-w-0 max-w-[calc(100vw-1rem)] bg-secondary/80 backdrop-blur-3xl overflow-hidden p-2"
        >
          {replyTo && (
            <div className="flex min-w-0 items-center justify-between gap-2 px-1">
              <TypographySmall>Replying to: {replyTo.body}</TypographySmall>
              <Button type="button" variant="ghost" onClick={onCancelReply}>
                Cancel
              </Button>
            </div>
          )}

          {editMessage && (
            <div className="flex min-w-0 items-center justify-between gap-2 px-1">
              <TypographySmall>
                {editExpired
                  ? "Edit time expired"
                  : `Editing: ${editMessage.body}`}
              </TypographySmall>

              <Button type="button" variant="ghost" onClick={cancelEdit}>
                Cancel
              </Button>
            </div>
          )}

          {shortcode && (
            <div
              className="min-w-0 overflow-x-auto overscroll-x-contain scrollbar-hide"
              aria-label="Emoji suggestions"
            >
              {matches.length ? (
                <div className="flex w-max min-w-full gap-1">
                  {matches.map(({ emoji, name }) => (
                    <Button
                      key={`${emoji}-${name}`}
                      type="button"
                      variant="ghost"
                      className="size-16 shrink-0 rounded-lg p-2 text-4xl sm:size-18 sm:text-5xl"
                      aria-label={`Insert ${name} emoji`}
                      title={`:${name.replaceAll(" ", "_")}:`}
                      onClick={() => selectEmoji(emoji, name)}
                    >
                      <span aria-hidden="true">{emoji}</span>
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="p-2 text-sm text-text-muted">No matching emoji</p>
              )}
            </div>
          )}

          {stickerSearch && !shortcode && (
            <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
              <div className="h-56 min-h-0 overflow-hidden">
                <KlipyMediaGrid
                  kind="stickers"
                  search={stickerSearch}
                  onSelect={(selection) => {
                    setStickerSuggestion(null);
                    setDraft((current) =>
                      current.trim() === stickerSuggestion?.emoji
                        ? ""
                        : current,
                    );
                    void sendMedia(selection.value);
                  }}
                />
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>

      <TypographyP id={shortcutHintId} className="sr-only">
        {editMessage
          ? "Press Enter to save, Shift+Enter for a new line."
          : "Press Enter to send, Shift+Enter for a new line."}
      </TypographyP>
    </div>
  );
}
