import { ArrowBigUpDashIcon, CheckIcon, PlusIcon } from "lucide-react";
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
import { TypographyP } from "@repo/ui/typography";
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
};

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
}: Readonly<MessageInputProps>) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useId();
  const shortcutHintId = `${draftId}-shortcuts`;
  const [now, setNow] = useState(() => Date.now());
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

  return (
    <div className="absolute bottom-0 shrink-0 w-full p-2 bg-linear-to-b from-transparent via-transparent to-background">
      {replyTo && (
        <div className="mx-auto mb-2 flex max-w-3xl items-center justify-between rounded-lg bg-secondary px-3 py-2 text-sm">
          <span className="truncate">Replying to: {replyTo.body}</span>
          <Button type="button" variant="ghost" onClick={onCancelReply}>
            Cancel
          </Button>
        </div>
      )}
      {editMessage && (
        <div className="mx-auto mb-2 flex max-w-3xl items-center justify-between rounded-lg bg-secondary px-3 py-2 text-sm">
          <span className="truncate">
            {editExpired ? "Edit time expired" : `Editing: ${editMessage.body}`}
          </span>
          <Button type="button" variant="ghost" onClick={cancelEdit}>
            Cancel
          </Button>
        </div>
      )}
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
            onChange={(event) =>
              editMessage
                ? setEditText(event.target.value)
                : setDraft(event.target.value)
            }
            onKeyDown={(event) => {
              const isImeComposing =
                event.nativeEvent.isComposing ||
                Reflect.get(event.nativeEvent, ["key", "Code"].join("")) ===
                  229;
              if (event.key === "Enter" && !event.shiftKey && !isImeComposing) {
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

      <TypographyP id={shortcutHintId} className="sr-only">
        {editMessage
          ? "Press Enter to save, Shift+Enter for a new line."
          : "Press Enter to send, Shift+Enter for a new line."}
      </TypographyP>
    </div>
  );
}
