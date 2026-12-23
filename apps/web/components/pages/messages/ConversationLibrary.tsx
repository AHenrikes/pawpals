import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { Button } from "@repo/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@repo/ui/dialog";
import { Input } from "@repo/ui/input";
import { api } from "@/lib/api/api-client";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { type Message } from "@/types/messages";
import MessageAttachment from "./MessageAttachment";

const sections = {
  search: "Search",
  pins: "Pins",
  image: "Photos",
  voice: "Voice notes",
  video: "Videos",
} as const;
type Section = keyof typeof sections;
type Page = { messages: Message[]; hasMore: boolean };

export default function ConversationLibrary({
  chatId,
  actor,
  close,
  jump,
}: Readonly<{
  chatId: string;
  actor: string;
  close: () => void;
  jump: (messageId: string) => Promise<void>;
}>) {
  const [mode, setMode] = useState<Section>("search");
  const [input, setInput] = useState("");
  const [query] = useDebounce(input.trim(), 250);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const search = useInfiniteQuery<Page>({
    queryKey: ["message-library", actor, chatId, mode, query],
    enabled: mode !== "search" || query.length >= 2,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ mode, q: query });
      if (pageParam) {
        params.set("beforeAt", pageParam.created_at);
        params.set("beforeId", pageParam.id);
      }
      return api.get(`/api/social/messages/${chatId}/details?${params}`, {
        signal,
      });
    },
    getNextPageParam: (page) =>
      page.hasMore ? page.messages.at(-1) : undefined,
  });
  const messages = search.data?.pages.flatMap((page) => page.messages) ?? [];

  let searchStatus = null;
  if (mode === "search" && input.trim().length < 2) {
    searchStatus = (
      <p className="text-text-muted">Enter at least two characters.</p>
    );
  } else if (
    search.isLoading ||
    (mode === "search" && query !== input.trim())
  ) {
    searchStatus = <output>Loading messages…</output>;
  } else if (!messages.length && !search.isError) {
    searchStatus = <output>No matching messages.</output>;
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="sm:max-w-lg"
        onEscapeKeyDown={(event) => {
          if (!(event.target instanceof Element)) return;
          const photoViewer =
            event.target.closest<HTMLDialogElement>("dialog[open]");
          if (!photoViewer) return;
          // Radix handles Escape before the browser can dismiss the nested photo viewer.
          event.preventDefault();
          photoViewer.close();
        }}
      >
        <DialogTitle>Conversation history</DialogTitle>
        <DialogDescription>
          Find a message, saved pin, or attachment in this conversation.
        </DialogDescription>
        <fieldset
          aria-label="History filters"
          className="grid grid-cols-2 gap-1 sm:grid-cols-5"
        >
          {(Object.keys(sections) as Section[]).map((section) => (
            <Button
              key={section}
              type="button"
              variant={mode === section ? "secondary" : "ghost"}
              aria-pressed={mode === section}
              className="min-h-11"
              onClick={() => {
                setError("");
                setMode(section);
              }}
            >
              {sections[section]}
            </Button>
          ))}
        </fieldset>

        {mode === "search" && (
          <Input
            type="search"
            aria-label="Search messages"
            placeholder="Find words in this chat"
            maxLength={100}
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
        )}
        {error && <p role="alert">{error}</p>}

        {search.isError && (
          <Button variant="outline" onClick={() => void search.refetch()}>
            Could not load messages. Retry
          </Button>
        )}

        {searchStatus}

        <ul className="divide-y divide-border">
          {messages.map((message) => (
            <li key={message.id} className="space-y-2 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate font-medium">
                  {message.sender_name ?? "Member"}
                </span>

                <time
                  className="shrink-0 text-xs text-text-muted"
                  dateTime={message.created_at}
                >
                  {new Date(message.created_at).toLocaleDateString()}
                </time>
              </div>

              {message.attachment_kind && (
                <MessageAttachment
                  chatId={chatId}
                  messageId={message.id}
                  actor={actor}
                  kind={message.attachment_kind}
                  senderName={message.sender_name ?? "Member"}
                  senderAvatarUrl={message.sender_avatar_url}
                  createdAt={message.created_at}
                />
              )}

              <p className="line-clamp-3 wrap-anywhere">{message.body}</p>

              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await jump(message.id);
                    close();
                  } catch (cause) {
                    setError(getErrorMessage(cause));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Jump to message
              </Button>
            </li>
          ))}
        </ul>

        {search.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            disabled={search.isFetchingNextPage}
            onClick={() => void search.fetchNextPage()}
          >
            Load more
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
