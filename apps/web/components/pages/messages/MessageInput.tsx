import { ArrowBigUpDashIcon, PlusIcon } from "lucide-react";
import { useId, useRef, type Dispatch, type SetStateAction } from "react";
import { Button } from "@repo/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupTextarea,
} from "@repo/ui/input-group";
import { TypographyP } from "@repo/ui/typography";
import MediaPicker from "./media-picker/MediaPicker";

export type MessageInputProps = {
  sendMessage: () => Promise<void>;
  sendMedia: (mediaUrl: string) => Promise<void>;
  draft: string;
  sending: boolean;
  setDraft: Dispatch<SetStateAction<string>>;
};

export default function MessageInput({
  sendMessage,
  sendMedia,
  draft,
  setDraft,
  sending,
}: Readonly<MessageInputProps>) {
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useId();
  const shortcutHintId = `${draftId}-shortcuts`;

  return (
    <div className="absolute bottom-0 shrink-0 w-full p-2 bg-linear-to-b from-transparent via-transparent to-background">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
        className="flex max-w-3xl gap-2 mx-auto"
      >
        <label htmlFor={draftId} className="sr-only">
          Message
        </label>

        <InputGroup className="flex min-w-0 gap-2 px-1 border-none rounded-full has-[[data-slot=input-group-control]:focus-visible]:ring-0">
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

          <InputGroupTextarea
            id={draftId}
            name="message"
            ref={draftRef}
            value={draft}
            aria-describedby={shortcutHintId}
            enterKeyHint="send"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              const isImeComposing =
                event.nativeEvent.isComposing ||
                Reflect.get(event.nativeEvent, ["key", "Code"].join("")) ===
                  229;
              if (event.key === "Enter" && !event.shiftKey && !isImeComposing) {
                event.preventDefault();
                void sendMessage();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Message"
            className="max-h-36 min-h-9"
          />

          <div className="flex gap-2">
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

            <InputGroupAddon align={"inline-end"}>
              <Button
                type="submit"
                disabled={sending || !draft.trim()}
                size={"icon"}
                variant={"primary"}
                aria-label="Send message"
                className="size-11 shrink-0 rounded-full"
              >
                <ArrowBigUpDashIcon />
              </Button>
            </InputGroupAddon>
          </div>
        </InputGroup>
      </form>

      <TypographyP id={shortcutHintId} className="sr-only">
        Press Enter to send, Shift+Enter for a new line.
      </TypographyP>
    </div>
  );
}
