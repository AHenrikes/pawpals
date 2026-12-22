import { MessageCircle, Search, SquarePen, UsersRound } from "lucide-react";
import { useMessagePresence } from "@/providers/MessagePresenceProvider";
import { cn } from "@repo/ui/lib/utils";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/input-group";
import { Button } from "@repo/ui/button";
import {
  TypographyLead,
  TypographyP,
  TypographySmall,
  TypographyXSmall,
} from "@repo/ui/typography";
import { type Conversation } from "./MessagesPage";
import type { GroupInvitation, InboxView } from "./useConversationInbox";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import GroupInvitationList from "./GroupInvitationList";


type MessageAsideProps = {
  standalone: boolean;
  view: InboxView;
  setView: (view: InboxView) => void;
  invitations: GroupInvitation[];
  answerInvitation: (id: string, accept: boolean) => Promise<void>;
  query: string;
  setQuery: (query: string) => void;
  userLoading: boolean;
  error: string;
  visible: Conversation[];
  loading: boolean;
  loadConversations: (quiet?: boolean) => Promise<unknown>;
  selectConversation: (id: string) => void;
  selectedId: string | null;
  listTime: (date: string) => string;
  onNewMessage: () => void;
  hasOlderChats: boolean;
  olderChatsLoading: boolean;
  loadOlderChats: () => Promise<unknown>;
};

function SearchField({
  query,
  setQuery,
}: Readonly<{
  query: string;
  setQuery: (query: string) => void;
}>) {
  return (
    <InputGroup className="hidden h-10 border-none rounded-base overflow-hidden md:flex">
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>

      <InputGroupInput
        value={query}
        maxLength={100}
        aria-label="Find chats by name or latest message"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find chats by name or latest message"
        className="h-full"
      />
    </InputGroup>
  );
}

function EmptyState({
  query,
}: Readonly<{
  query: string;
}>) {
  let title: string;
  if (query) {
    title = "No matching chats";
  } else {
    title = "No conversations yet";
  }

  let description: string;
  if (query) {
    description = "Try a different name or recent message.";
  } else {
    description = "Start a message to someone or create a group.";
  }

  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center text-text-muted">
      <MessageCircle className="size-12 text-primary/40" strokeWidth={1.5} />

      <TypographyLead className="text-text">{title}</TypographyLead>

      <TypographySmall className="max-w-55">{description}</TypographySmall>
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
  const group = item.id.startsWith("g_");
  const presence = useMessagePresence(item.peer_id);

  const presenceStatus =
    presence === "online" ? "Online" : "Status unavailable";

  let requestPrefix = null;
  if (item.request_state === "received") {
    requestPrefix = "Message request · ";
  } else if (item.request_state === "sent") {
    requestPrefix = "Request sent · ";
  }

  return (
    <Button
      variant="ghost"
      aria-current={selectedId === item.id ? "true" : undefined}
      onClick={() => selectConversation(item.id)}
      className={cn(
        "min-h-17 w-full gap-3 rounded-md px-4 py-3 text-left active:not-aria-[haspopup]:translate-y-0",
        selectedId === item.id && "bg-secondary-dim hover:bg-secondary-dim",
      )}
    >
      <div className="relative shrink-0">
        {group ? (
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <UsersRound aria-hidden="true" />
          </span>
        ) : (
          <FursonaAvatar
            size={"lg"}
            name={item.display_name}
            src={item.avatar_url}
          />
        )}

        {!group && presence === "online" && (
          <span
            className="absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-background bg-green-500"
            aria-hidden="true"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <TypographyP>{item.display_name}</TypographyP>

          {!group && <span className="sr-only">{presenceStatus}</span>}

          <TypographyXSmall className="text-text-muted">
            {item.last_message ? listTime(item.last_message_at) : null}
          </TypographyXSmall>
        </div>

        <div className="flex items-center justify-between gap-2">
          <TypographySmall className="truncate">
            {requestPrefix}

            {item.last_message ??
              (group
                ? `${item.member_count ?? 0} members`
                : `@${item.username}`)}
          </TypographySmall>

          {(item.unread_count > 0 || item.marked_unread) && (
            <span className="flex min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
              {item.unread_count || "*"}
            </span>
          )}
        </div>
      </div>
    </Button>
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
    <ul className="m-0 list-none p-2">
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
  loadConversations: (quiet?: boolean) => Promise<unknown>;
  selectConversation: (id: string) => void;
  selectedId: string | null;
  listTime: (date: string) => string;
}>) {
  if (loading || userLoading) {
    return (
      <div className="grid place-content-center py-4">
        <TypographySmall className="text-text-muted">
          Loading chats…
        </TypographySmall>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 text-center text-sm text-destructive">
        <TypographyP>{error}</TypographyP>

        <Button
          variant="none"
          onClick={() => void loadConversations()}
          className="h-fit p-0 mt-2 font-medium underline"
        >
          Try again
        </Button>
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

  return <EmptyState query={query} />;
}

export default function MessageAside({
  standalone,
  view,
  setView,
  invitations,
  answerInvitation,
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
  onNewMessage,
  hasOlderChats,
  olderChatsLoading,
  loadOlderChats,
}: Readonly<MessageAsideProps>) {
  return (
    <section
      aria-label="Chats"
      className={cn(
        "min-w-0 flex-col border-r border-border/40 bg-background md:w-85 md:shrink-0 xl:w-97.5",
        standalone ? "hidden" : "flex w-full",
      )}
    >
      <div className="hidden md:flex items-center h-14 p-1.5 gap-2 border-b border-border/60">
        <SearchField query={query} setQuery={setQuery} />
      </div>

      <fieldset
        aria-label="Inbox filters"
        className="grid shrink-0 grid-cols-3 gap-1 border-b border-border p-2"
      >
        {(
          [
            ["all", "All"],
            ["unread", "Unread"],
            ["requests", "Requests"],
          ] as const
        ).map(([item, label]) => (
          <Button
            key={item}
            type="button"
            variant={view === item ? "secondary" : "ghost"}
            aria-pressed={view === item}
            className="min-h-11"
            onClick={() => setView(item)}
          >
            {label}
          </Button>
        ))}
      </fieldset>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {view === "requests" && (
          <GroupInvitationList
            invitations={invitations}
            answer={answerInvitation}
          />
        )}

        {/* mobile chat button */}
        <Button
          size="icon"
          variant="primary"
          onClick={onNewMessage}
          aria-label="New message"
          title="New message"
          className="absolute bottom-20 right-4 p-6 rounded-full md:hidden"
        >
          <SquarePen aria-hidden="true" />
        </Button>

        {view === "all" || visible.length > 0 || loading || error ? (
          <ChatListState
            loading={loading}
            userLoading={userLoading}
            error={error}
            visible={visible}
            query={query}
            loadConversations={loadConversations}
            selectConversation={selectConversation}
            selectedId={selectedId}
            listTime={listTime}
          />
        ) : (
          !invitations.length && (
            <p className="p-6 text-center text-sm text-text-muted">
              {view === "unread" ? "You're caught up." : "No pending requests."}
            </p>
          )
        )}

        {hasOlderChats && !loading && (
          <div className="shrink-0 p-3">
            <Button
              className="w-full"
              variant="outline"
              disabled={olderChatsLoading}
              onClick={() => void loadOlderChats()}
            >
              {olderChatsLoading ? "Loading older chats…" : "Load older chats"}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
