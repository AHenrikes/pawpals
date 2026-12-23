import {
  CornerUpLeftIcon,
  CopyIcon,
  ForwardIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import type { Message } from "@/types/messages";

export type MessageSelection = {
  messages: Message[];
  onDelete: () => Promise<void>;
  onCopy: () => Promise<void>;
  onForward: () => void;
  onReply: () => void;
  onClear: () => void;
};

export default function MessageSelectionToolbar({
  selection,
}: Readonly<{ selection: MessageSelection }>) {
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
