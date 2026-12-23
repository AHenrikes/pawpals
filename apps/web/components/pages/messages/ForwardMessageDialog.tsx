import { useId, useRef, useState } from "react";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { useConversationInbox } from "@/hooks/social/messages/useConversationInbox";
import type { Message } from "@/types/messages";

export default function ForwardMessageDialog({
  actor,
  sourceId,
  messages,
  onForward,
  onClose,
  onSuccess,
  restoreFocus,
}: Readonly<{
  actor: string;
  sourceId: string;
  messages: Message[];
  onForward: (destination: string, message: Message) => Promise<void>;
  onClose: () => void;
  onSuccess: () => void;
  restoreFocus: () => void;
}>) {
  const searchId = useId();
  const destinationId = useId();
  const [query, setQuery] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const progress = useRef(new Map<string, number>());
  const inbox = useConversationInbox({
    actor,
    query,
    enabled: true,
    visible: true,
    poll: false,
  });
  const hasError = Boolean(inbox.error);
  const destinations = inbox.conversations.filter(
    (item) =>
      item.id !== sourceId &&
      item.can_message !== false &&
      item.request_state !== "received" &&
      !(
        item.request_state === "sent" &&
        (item.request_has_message ?? Boolean(item.last_message))
      ),
  );
  const canForward =
    !inbox.loading && destinations.some((item) => item.id === destination);

  const forward = async () => {
    if (!canForward || busy) return;
    setBusy(true);
    setError("");
    let sent = progress.current.get(destination) ?? 0;
    try {
      for (const message of messages.slice(sent)) {
        await onForward(destination, message);
        progress.current.set(destination, ++sent);
      }
      onSuccess();
    } catch (cause) {
      const description = getErrorMessage(cause);
      setError(
        sent
          ? `${sent} of ${messages.length} forwarded. ${description}`
          : description,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <DialogTitle>
          {messages.length === 1
            ? "Forward message"
            : `Forward ${messages.length} messages`}
        </DialogTitle>
        <DialogDescription>
          Choose a conversation to forward to.
        </DialogDescription>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void forward();
          }}
        >
          <label htmlFor={searchId} className="sr-only">
            Find a conversation
          </label>
          <Input
            id={searchId}
            type="search"
            placeholder="Find a conversation"
            value={query}
            maxLength={100}
            disabled={busy}
            onChange={(event) => {
              setQuery(event.target.value);
              setDestination("");
            }}
          />
          <label htmlFor={destinationId} className="block">
            Conversation
          </label>
          <select
            id={destinationId}
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            disabled={busy || inbox.loading || destinations.length === 0}
            className="min-h-11 w-full rounded-lg border border-border bg-background px-3"
          >
            <option value="">Choose a conversation</option>
            {destinations.map((item) => (
              <option key={item.id} value={item.id}>
                {item.display_name}
              </option>
            ))}
          </select>
          {inbox.loading && <p role="status">Loading conversations…</p>}
          {hasError && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void inbox.loadConversations()}
            >
              Could not load conversations. Retry
            </Button>
          )}
          {!inbox.loading && !hasError && !destinations.length && (
            <p role="status">No matching conversations.</p>
          )}
          {inbox.hasOlderChats && (
            <Button
              type="button"
              variant="outline"
              disabled={busy || inbox.olderChatsLoading}
              onClick={() => void inbox.loadOlderChats()}
            >
              {inbox.olderChatsLoading
                ? "Loading more…"
                : "Load more conversations"}
            </Button>
          )}
          {error && (
            <p role="alert" className="text-text">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!canForward || busy}
            >
              {busy ? "Forwarding…" : "Forward"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
