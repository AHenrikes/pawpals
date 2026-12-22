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
import { api } from "@/lib/api/api-client";
import { Textarea } from "@repo/ui/textarea";

type Action = "clear" | "block" | "unblock" | "report";

const actionCopy = {
  clear: {
    title: "Clear chat history?",
    description:
      "This hides existing messages for your current persona on all devices. Other participants keep their copies.",
    confirm: "Clear for me",
    success: "Chat history cleared",
  },
  block: {
    title: "Block direct messages?",
    description:
      "This account and its other personas will be unable to message you directly. Your existing conversation history stays available.",
    confirm: "Block account",
    success: "Direct messages blocked",
  },
  unblock: {
    title: "Unblock direct messages?",
    description:
      "This account will be able to contact you again when your chat settings allow it.",
    confirm: "Unblock account",
    success: "Direct messages unblocked",
  },
  report: {
    title: "Report conversation",
    description: "Tell the moderation team what happened.",
    confirm: "Submit report",
    success: "Report submitted",
  },
} satisfies Record<
  Action,
  { title: string; description: string; confirm: string; success: string }
>;

export default function MessageActionsMenu({
  conversationId,
  username,
  canBlock,
  blocked,
  pinned,
  muted,
  onPreferences,
  onClose,
  onClear,
  onUpdated,
}: Readonly<{
  conversationId: string;
  username?: string;
  canBlock: boolean;
  blocked: boolean;
  pinned: boolean;
  muted: boolean;
  onPreferences: (settings: {
    pinned?: boolean;
    muted?: boolean;
    marked_unread?: boolean;
  }) => Promise<void>;
  onClose: () => void;
  onClear: () => Promise<void>;
  onUpdated: () => Promise<unknown>;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const reportId = useId();
  const [action, setAction] = useState<Action>("clear");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = actionCopy[action];

  const open = (nextAction: Action) => {
    setAction(nextAction);
    setDetails("");
    setError("");
    requestAnimationFrame(() => dialogRef.current?.showModal());
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (action === "clear") {
        await onClear();
      } else {
        const payload =
          action === "report"
            ? { action, details: details.trim() }
            : { action: "block", blocked: action === "block" };
        await api.post(
          `/api/social/messages/${conversationId}/safety`,
          payload,
        );
        if (action !== "report") await onUpdated();
      }
      dialogRef.current?.close();
      toast.success(copy.success);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const setPreference = (settings: Parameters<typeof onPreferences>[0]) => {
    void onPreferences(settings).catch((cause) =>
      toast.error(getErrorMessage(cause)),
    );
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

            <DropdownMenuItem
              onSelect={() => setPreference({ pinned: !pinned })}
              className="min-h-11"
            >
              {pinned ? "Unpin chat" : "Pin chat"}
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => setPreference({ muted: !muted })}
              className="min-h-11"
            >
              {muted ? "Unmute chat" : "Mute chat"}
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => setPreference({ marked_unread: true })}
              className="min-h-11"
            >
              Mark as unread
            </DropdownMenuItem>

            <DropdownMenuItem onSelect={onClose} className="min-h-11">
              <X aria-hidden="true" />
              Close chat
            </DropdownMenuItem>

            <DropdownMenuItem
              onSelect={() => open("clear")}
              className="min-h-11 text-destructive"
            >
              <Trash2 aria-hidden="true" /> Clear chat for me
            </DropdownMenuItem>
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          <DropdownMenuGroup>
            {canBlock && (
              <DropdownMenuItem
                onSelect={() => open(blocked ? "unblock" : "block")}
                className="min-h-11"
              >
                <Ban aria-hidden="true" />{" "}
                {blocked ? "Unblock direct messages" : "Block direct messages"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => open("report")}
              className="min-h-11"
            >
              <CircleAlert aria-hidden="true" /> Report conversation
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <dialog
        ref={dialogRef}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        className="clear-chat-dialog m-auto w-[calc(100%-2rem)] max-w-sm max-h-[calc(100dvh-2rem)] space-y-4 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background p-5 text-foreground"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <h2 id={headingId} className="text-lg font-semibold">
            {copy.title}
          </h2>
          <p id={descriptionId} className="text-sm text-text-muted">
            {copy.description}
          </p>
          {action === "report" && (
            <div className="space-y-2">
              <label htmlFor={reportId} className="block text-sm font-medium">
                What happened?
              </label>
              <Textarea
                id={reportId}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={500}
                required
                disabled={busy}
                autoFocus
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              autoFocus={action !== "report"}
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => dialogRef.current?.close()}
              className="min-h-11"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant={action === "report" ? "primary" : "destructive"}
              disabled={action === "report" && !details.trim()}
              pending={busy}
              pendingLabel="Saving…"
              className="min-h-11"
            >
              {copy.confirm}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
