"use client";

import { Button } from "@repo/ui/button";
import { ArrowLeftIcon, SearchIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { TypographyXSmall } from "@repo/ui/typography";
import { useMessagePresence } from "@/providers/MessagePresenceProvider";
import type { Conversation } from "./useMessagesPage";
import Link from "next/link";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import MessageActionsMenu from "./MessageActionsMenu";

export type MessageHeaderActions = {
  onCloseChat: () => void;
  onClearChat: () => Promise<void>;
  onOpenInfo: () => void;
  onSafetyUpdated: () => Promise<unknown>;
};

type MessageHeaderProps = MessageHeaderActions & {
  selected: Conversation;
  standalone: boolean;
  onOpenLibrary: () => void;
  onChatPreferences: (settings: {
    pinned?: boolean;
    muted?: boolean;
    marked_unread?: boolean;
  }) => Promise<void>;
};

function BackToChats() {
  return (
    <Button
      asChild
      size="icon-lg"
      variant="outline"
      className="rounded-full text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary"
    >
      <Link href="/messages" aria-label="Back to chats">
        <ArrowLeftIcon aria-hidden="true" />
      </Link>
    </Button>
  );
}

export default function MessageHeader({
  selected,
  standalone,
  onOpenInfo,
  onCloseChat,
  onClearChat,
  onSafetyUpdated,
  onOpenLibrary,
  onChatPreferences,
}: Readonly<MessageHeaderProps>) {
  const isGroup = selected.id.startsWith("g_");
  const presence = useMessagePresence(isGroup ? "" : selected.peer_id);

  const presenceStatus =
    presence === "online" ? "Online" : "Status unavailable";
  const subtitle = isGroup
    ? `${selected.member_count ?? 0} members`
    : presenceStatus;

  return (
    <header
      className={cn(
        "pointer-events-auto mx-auto flex min-h-12 max-w-3xl items-center gap-1 rounded-full bg-input px-1 py-1",
        standalone && "gap-2 px-2",
      )}
    >
      {standalone && <BackToChats />}
      <Button
        type="button"
        variant="ghost"
        onClick={onOpenInfo}
        aria-haspopup="dialog"
        className="h-auto min-h-11 flex-1 justify-start gap-2 rounded-full whitespace-normal text-start hover:bg-transparent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary motion-reduce:transition-none"
      >
        {!isGroup && (
          <span aria-hidden="true">
            <FursonaAvatar
              size="sm"
              name={selected.display_name}
              src={selected.avatar_url}
              alt=""
            />
          </span>
        )}

        <span className="flex min-w-0 flex-col">
          <span className="wrap-anywhere font-bold">
            <span className="sr-only">Open conversation details for </span>
            {selected.display_name}
          </span>

          <TypographyXSmall className="text-text-muted">
            {subtitle}
          </TypographyXSmall>
        </span>
      </Button>

      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-11 shrink-0 rounded-full"
        aria-label="Search, pins, and shared media"
        onClick={onOpenLibrary}
      >
        <SearchIcon aria-hidden="true" />
      </Button>

      <MessageActionsMenu
        conversationId={selected.id}
        username={isGroup ? undefined : selected.username}
        canBlock={selected.can_block ?? !isGroup}
        blocked={selected.blocked_by_me ?? false}
        pinned={selected.pinned_chat ?? false}
        muted={selected.muted ?? false}
        onPreferences={onChatPreferences}
        onUpdated={onSafetyUpdated}
        onClose={onCloseChat}
        onClear={onClearChat}
      />
    </header>
  );
}
