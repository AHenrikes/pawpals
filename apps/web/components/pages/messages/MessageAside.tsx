import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import { cn } from "@repo/ui/lib/utils";
import { MessageCircle, Search, X } from "lucide-react";
import { useState } from "react";

type Conversation = {
  id: string;
  peer_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  banner_url: string | null;
  last_message: string | null;
  last_message_at: string;
  unread_count: number;
};

type MessageAsideProps = {
  standalone: boolean;
  allConversations: Conversation[];
  query: string;
  setQuery: (query: string) => void
  userLoading: boolean;
  error: string;
  visible: Conversation[];
  loading: boolean;
  loadConversations: (quiet?: boolean) => Promise<void>;
  selectConversation: (id: string) => void;
  selectedId: string | null;
  listTime: (date: string) => string;
}

type FilterValue = "all" | "unread";

function ChatFilterTabs({
  filter,
  setFilter,
}: Readonly<{
  filter: FilterValue;
  setFilter: (filter: FilterValue) => void;
}>) {
  return (
    <div
      className="flex h-11 shrink-0 gap-6 border-b border-foreground/10 px-5 text-sm font-medium"
      aria-label="Chat filter"
    >
      {(["all", "unread"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={filter === value}
          onClick={() => setFilter(value)}
          className={cn(
            "border-b-2 px-1 capitalize transition-colors",
            filter === value
              ? "border-primary text-primary"
              : "border-transparent text-text-muted hover:text-text",
          )}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

function SearchField({
  query,
  setQuery,
}: Readonly<{
  query: string;
  setQuery: (query: string) => void;
}>) {
  return (
    <label className="hidden h-10 items-center gap-2 rounded-full bg-secondary/70 px-3 text-text-muted focus-within:ring-2 focus-within:ring-primary/40 md:flex">
      <Search className="size-4 shrink-0" aria-hidden="true" />

      <span className="sr-only">Search chats and recent messages</span>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search chats and messages"
        className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text-muted"
      />

      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setQuery("")}
        >
          <X className="size-4" />
        </button>
      )}
    </label>
  );
}

function EmptyState({
  query,
  filter,
}: Readonly<{
  query: string;
  filter: FilterValue;
}>) {
  let title: string;
  if (query) {
    title = "No matching chats";
  } else if (filter === "unread") {
    title = "You’re all caught up";
  } else {
    title = "No conversations yet";
  }

  let description: string;
  if (query) {
    description = "Try a different name or recent message.";
  } else if (filter === "unread") {
    description = "New messages will appear here.";
  } else {
    description = "Visit a mutual’s profile to start a conversation.";
  }

  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-text-muted">
      <MessageCircle className="size-12 text-primary/40" strokeWidth={1.5} />

      <p className="font-medium text-text">{title}</p>

      <p className="max-w-55 text-sm">{description}</p>
    </div>
  );
}

function ConversationItem({
  item,
  selectedId,
  selectConversation,
  listTime,
}: Readonly<{
  item: Conversation;
  selectedId: string | null;
  selectConversation: (id: string) => void;
  listTime: (date: string) => string;
}>) {
  return (
    <button
      type="button"
      onClick={() => selectConversation(item.id)}
      className={cn(
        "flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-primary",
        selectedId === item.id && "bg-primary/10",
      )}
    >
      <FursonaAvatar
        name={item.display_name}
        src={item.avatar_url}
        className="size-13 shrink-0"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold text-text">
            {item.display_name}
          </span>

          <span
            className={cn(
              "shrink-0 text-xs",
              item.unread_count ? "text-primary" : "text-text-muted",
            )}
          >
            {item.last_message ? listTime(item.last_message_at) : ""}
          </span>
        </span>

        <span className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-sm text-text-muted">
            {item.last_message ?? `@${item.username}`}
          </span>

          {item.unread_count > 0 && (
            <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
              {item.unread_count}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

function ConversationList({
  visible,
  selectedId,
  selectConversation,
  listTime,
}: Readonly<{
  visible: Conversation[];
  selectedId: string | null;
  selectConversation: (id: string) => void;
  listTime: (date: string) => string;
}>) {
  return (
    <ul className="m-0 list-none p-0">
      {visible.map((item) => (
        <li key={item.id}>
          <ConversationItem
            item={item}
            selectedId={selectedId}
            selectConversation={selectConversation}
            listTime={listTime}
          />
        </li>
      ))}
    </ul>
  );
}

function ChatListState({
  loading,
  userLoading,
  error,
  visible,
  query,
  filter,
  loadConversations,
  selectConversation,
  selectedId,
  listTime,
}: Readonly<{
  loading: boolean;
  userLoading: boolean;
  error: string;
  visible: Conversation[];
  query: string;
  filter: FilterValue;
  loadConversations: (quiet?: boolean) => Promise<void>;
  selectConversation: (id: string) => void;
  selectedId: string | null;
  listTime: (date: string) => string;
}>) {
  if (loading || userLoading) {
    return <p className="p-6 text-center text-sm text-text-muted">Loading chats…</p>;
  }

  if (error) {
    return (
      <div className="p-6 text-center text-sm text-destructive">
        <p>{error}</p>

        <button
          type="button"
          onClick={() => void loadConversations()}
          className="mt-2 font-medium underline"
        >
          Try again
        </button>
      </div>
    );
  }

  if (visible.length) {
    return (
      <ConversationList
        visible={visible}
        selectedId={selectedId}
        selectConversation={selectConversation}
        listTime={listTime}
      />
    );
  }

  return <EmptyState query={query} filter={filter} />;
}

export default function MessageAside({
  standalone,
  allConversations,
  query,
  setQuery,
  userLoading,
  error,
  visible,
  loading,
  loadConversations,
  selectConversation,
  selectedId,
  listTime,
}: Readonly<MessageAsideProps>) {
  const [filter, setFilter] = useState<FilterValue>("all");

  return (
    <section
      aria-label="Chats"
      className={cn(
        "min-w-0 flex-col border-r border-foreground/10 bg-background md:w-85 md:shrink-0 xl:w-97.5",
        standalone ? "hidden" : "flex w-full",
      )}
    >
      <div className="border-b border-foreground/10 px-4 pb-3 pt-4">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-[22px] font-semibold tracking-tight text-text">
            Chats
          </h1>

          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            {allConversations.length}
          </span>
        </div>

        <SearchField query={query} setQuery={setQuery} />
      </div>

      <ChatFilterTabs filter={filter} setFilter={setFilter} />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <ChatListState
          loading={loading}
          userLoading={userLoading}
          error={error}
          visible={visible}
          query={query}
          filter={filter}
          loadConversations={loadConversations}
          selectConversation={selectConversation}
          selectedId={selectedId}
          listTime={listTime}
        />
      </div>
    </section>
  );
}
