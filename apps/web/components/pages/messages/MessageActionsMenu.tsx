"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import {
  Ban,
  CircleAlert,
  EllipsisVerticalIcon,
  ExternalLink,
  X,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/dropdown-menu";
import { Button } from "@repo/ui/button";
import { toast } from "@repo/ui/sonner";
import { getErrorMessage } from "@/lib/helpers/error-utils";

export default function MessageActionsMenu({
  username,
  onClose,
  onClear,
}: Readonly<{
  username?: string;
  onClose: () => void;
  onClear?: () => Promise<void>;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const [busy, setBusy] = useState(false);
  const clear = async () => {
    if (!onClear || busy) return;
    setBusy(true);
    try {
      await onClear();
      dialogRef.current?.close();
      toast.success("Chat history cleared for your current persona");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Chat actions"
            title="Chat actions"
            className="size-11 rounded-full text-text-muted hover:text-text"
          >
            <EllipsisVerticalIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="min-w-52 p-1">
          <DropdownMenuLabel>Chat actions</DropdownMenuLabel>

          <DropdownMenuGroup>
            {username && (
              <DropdownMenuItem asChild className="min-h-11">
                <Link href={`/@${username}`}>
                  <ExternalLink aria-hidden="true" />
                  View profile
                </Link>
              </DropdownMenuItem>
            )}

            <DropdownMenuItem onSelect={onClose} className="min-h-11">
              <X aria-hidden="true" />
              Close chat
            </DropdownMenuItem>
            {onClear && (
              <DropdownMenuItem
                onSelect={() =>
                  requestAnimationFrame(() => dialogRef.current?.showModal())
                }
                className="min-h-11 text-destructive"
              >
                <Trash2 aria-hidden="true" /> Clear chat for me
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            <DropdownMenuItem disabled className="min-h-11">
              <Ban aria-hidden="true" />
              Block
              <span className="ml-auto text-xs text-text-muted">Soon</span>
            </DropdownMenuItem>

            <DropdownMenuItem disabled className="min-h-11">
              <CircleAlert aria-hidden="true" />
              Report
              <span className="ml-auto text-xs text-text-muted">Soon</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <dialog
        ref={dialogRef}
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        className="clear-chat-dialog m-auto w-[calc(100%-2rem)] max-w-sm max-h-[calc(100dvh-2rem)] space-y-4 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background p-5 text-foreground"
      >
        <h1 id={headingId} className="text-lg font-semibold">
          Clear chat history?
        </h1>
        <p id={descriptionId} className="text-sm text-text-muted">
          This hides existing messages for your current persona on all devices.
          Other participants keep their copies. New messages will still appear.
          This cannot be undone.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            autoFocus
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => dialogRef.current?.close()}
            className="min-h-11"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            aria-busy={busy}
            onClick={() => void clear()}
            className="min-h-11"
          >
            {busy ? "Clearing…" : "Clear for me"}
          </Button>
        </div>
      </dialog>
    </>
  );
}
