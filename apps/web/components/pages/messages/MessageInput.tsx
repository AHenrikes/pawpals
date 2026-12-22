import {
  CheckIcon,
  CornerUpLeftIcon,
  CopyIcon,
  ForwardIcon,
  XIcon,
  Trash2Icon,
} from "lucide-react";
import { RiSendPlaneFill } from "react-icons/ri";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/lib/utils";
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
import type {
  AttachmentDraft,
  Message,
  useMessagesPage,
} from "./useMessagesPage";
import { useMessageRecording } from "./useMessageRecording";
import { messageAttachmentLabels } from "@/lib/uploads/messageAttachments";
import MessageAttachmentPicker from "./MessageAttachmentPicker";
import MessageRecordButton from "./MessageRecordButton";
import MediaPicker from "./media-picker/MediaPicker";

function subscribeToConnection(change: () => void) {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}
export type MessageInputProps = {
  sendMessage: () => Promise<void>;
  sendMedia: (mediaUrl: string) => Promise<void>;
  draft: string;
  sending: boolean;
  personaName?: string;
  enterToSend?: boolean;
  attachment?: AttachmentDraft;
  selectAttachment: (file: File, kind: AttachmentDraft["kind"]) => void;
  clearAttachment: () => void;
  sendStatus: ReturnType<typeof useMessagesPage>["sendStatus"];
  retrySend: () => Promise<void>;
  dismissSendStatus: () => void;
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
    <div className="relative w-full shrink-0 border-t border-border bg-background p-2">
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

const dockedPickerQuery = "(width < 48rem), (pointer: coarse)";

function subscribeToPickerLayout(change: () => void) {
  const query = window.matchMedia(dockedPickerQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

export default function MessageInput({
  sendMessage,
  sendMedia,
  draft,
  setDraft,
  sending,
  enterToSend = true,
  attachment,
  selectAttachment,
  clearAttachment,
  sendStatus,
  retrySend,
  dismissSendStatus,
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
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!attachment) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(attachment.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment]);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useId();
  const shortcutHintId = `${draftId}-shortcuts`;
  const dockedPicker = useSyncExternalStore(
    subscribeToPickerLayout,
    () => window.matchMedia(dockedPickerQuery).matches,
    () => false,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const dockOpen = dockedPicker && pickerOpen;
  const [attachmentError, setAttachmentError] = useState("");
  const hasSelection = Boolean(selection?.messages.length);
  const showSend = Boolean(editMessage || draft.trim() || attachment);
  const recording = useMessageRecording(
    showSend || hasSelection || !online || sending,
    selectAttachment,
    () => setAttachmentError(""),
  );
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
  const canSubmit = online && !sending && !recording.state.busy &&
    (editMessage ? Boolean(editText.trim()) && !editBusy && !editExpired : showSend);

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
    if (!canSubmit) return;
    if (editMessage) {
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

  const selectEmoji = (emoji: string, name: string, keepPickerOpen = false) => {
    const textarea = draftRef.current;
    const value = editMessage ? editText : draft;
    const start = shortcode?.start ?? textarea?.selectionStart ?? value.length;
    const end = shortcode?.end ?? textarea?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    if (next.length > 4000) return;
    if (editMessage) setEditText(next);
    else setDraft(next);
    setShortcode(null);
    setStickerSuggestion(
      !keepPickerOpen && !editMessage && name && next.trim() === emoji
        ? { emoji, search: name }
        : null,
    );
    requestAnimationFrame(() => {
      if (!keepPickerOpen) textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const contextOpen = Boolean(
    replyTo || editMessage || (!dockOpen && (shortcode || stickerSearch)),
  );

  if (selection?.messages.length)
    return <SelectionToolbar selection={selection} />;

  return (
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
        <div
          className={cn(
            "relative w-full shrink-0 p-2",
            dockOpen
              ? "bg-background pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]"
              : "bg-linear-to-b from-transparent via-transparent to-background",
          )}
        >
          <div className="mx-auto max-w-3xl space-y-1 px-2 pb-1 text-xs text-text-muted">
            {!online && <output>Offline. Your draft stays here.</output>}
            {sendStatus?.state === "sending" && <output>Sending…</output>}
            {sendStatus?.state === "sent" && online && <output>Sent</output>}
            {sendStatus?.state === "failed" && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert">Could not send. {sendStatus.error}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!online || sending}
                  onClick={() => void retrySend()}
                >
                  Retry
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={dismissSendStatus}
                >
                  Dismiss
                </Button>
              </div>
            )}

            {!editMessage && (
              <>
                <p
                  role="status"
                  className={attachmentError || recording.state.message ? "text-sm" : "sr-only"}
                >
                  {attachmentError || recording.state.message}
                </p>
                {recording.state.camera && (
                  <video
                    ref={(element) => {
                      if (element) element.srcObject = recording.state.camera ?? null;
                    }}
                    autoPlay
                    muted
                    playsInline
                    aria-label="Live camera preview"
                    className="ml-auto max-h-32 max-w-full rounded-lg bg-black"
                  >
                    <track kind="captions" />
                  </video>
                )}

                {attachment && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary px-2 py-1">
                    {preview && attachment.kind === "image" && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={preview} alt="Attachment preview" className="size-12 rounded object-contain" />
                    )}

                    {preview && attachment.kind === "voice" && (
                      <audio src={preview} controls preload="metadata" aria-label="Preview voice note" className="w-48 max-w-full">
                        <track kind="captions" />
                      </audio>
                    )}

                    {preview && attachment.kind === "video" && (
                      <video src={preview} controls playsInline preload="metadata" aria-label="Preview video" className="max-h-32 max-w-full rounded-lg bg-black">
                        <track kind="captions" />
                      </video>
                    )}

                    <p className="min-w-20 flex-1 truncate">
                      {messageAttachmentLabels[attachment.kind]} ready to send
                    </p>

                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={sending}
                      aria-label="Remove attachment"
                      className="size-11"
                      onClick={() => {
                        setAttachmentError("");
                        clearAttachment();
                      }}
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          <MediaPicker
            docked={dockedPicker}
            open={pickerOpen}
            emojiOnly={Boolean(editMessage)}
            disabled={sending || recording.state.busy}
            onOpenChange={(open) => {
              if (open && dockedPicker) draftRef.current?.blur();
              setPickerOpen(open);
            }}
            onShowKeyboard={() => draftRef.current?.focus({ preventScroll: true })}
            onSelect={(selection) => {
              if (selection.kind === "emoji") {
                const name = emojiShortcodes.find(
                  (item) => item.emoji === selection.value,
                )?.name ?? "";
                selectEmoji(selection.value, name, dockedPicker);
                return;
              }

              if (online) void sendMedia(selection.value);
            }}
          >
            {(trigger) => (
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

                <InputGroup className="flex min-w-0 gap-2 px-1 pl-2 rounded-full border-none">
                  <InputGroupAddon align="inline-start" className="p-0">
                    {trigger}
                  </InputGroupAddon>

                  <InputGroupTextarea
                    id={draftId}
                    name="message"
                    ref={draftRef}
                    value={editMessage ? editText : draft}
                    readOnly={recording.state.busy}
                    aria-describedby={shortcutHintId}
                    enterKeyHint="send"
                    onFocus={() => {
                      if (dockedPicker) setPickerOpen(false);
                    }}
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
                        enterToSend &&
                        !isImeComposing
                      ) {
                        event.preventDefault();
                        submit();
                      }
                    }}
                    rows={1}
                    maxLength={4000}
                    placeholder={editMessage ? "Edit message" : "Message"}
                    className="max-h-36 min-h-9 min-w-0 px-0"
                  />

                  <div className="flex gap-2">
                    {!editMessage && (
                      <InputGroupAddon align="inline-end" className="p-0.5">
                        <MessageAttachmentPicker
                          disabled={sending || Boolean(recording.state.busy)}
                          select={selectAttachment}
                          onError={setAttachmentError}
                        />
                      </InputGroupAddon>
                    )}

                    <InputGroupAddon align="inline-end" className="p-0.5">
                      {showSend ? (
                        <Button
                          type="submit"
                          disabled={!canSubmit}
                          size="icon"
                          variant="primary"
                          aria-label={
                            editMessage ? "Save edited message" : "Send message"
                          }
                          className="shrink-0 rounded-full"
                        >
                          {editMessage ? <CheckIcon aria-hidden="true" /> : <RiSendPlaneFill aria-hidden="true" />}
                        </Button>
                      ) : (
                        <MessageRecordButton disabled={sending || !online} recording={recording} />
                      )}
                    </InputGroupAddon>
                  </div>
                </InputGroup>
              </form>
            )}
          </MediaPicker>
          <TypographyP id={shortcutHintId} className="sr-only">
            {enterToSend
              ? `Press Enter to ${editMessage ? "save" : "send"}, Shift+Enter for a new line.`
              : "Press Enter for a new line."}
          </TypographyP>
        </div>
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
  );
}
