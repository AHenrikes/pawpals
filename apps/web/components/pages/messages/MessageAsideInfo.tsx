"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AtSignIcon,
  BellIcon,
  ClockArrowDownIcon,
  ClockArrowUpIcon,
  CrownIcon,
  Edit3Icon,
  LogOutIcon,
  NotebookPenIcon,
  PlusIcon,
  QrCodeIcon,
  SaveIcon,
  X,
} from "lucide-react";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader } from "@repo/ui/card";
import { toast } from "@repo/ui/sonner";
import {
  TypographyH2,
  TypographyP,
  TypographySmall,
  TypographyXSmall,
} from "@repo/ui/typography";
import {
  conversationNoteKey,
  readStorage,
  writeStorage,
} from "@/lib/helpers/safeStorage";
import { useUser } from "@/providers/UserProvider";
import { cn } from "@repo/ui/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { avatarImageSrc } from "@/lib/uploads/avatarImageSrc";
import { parseKlipyMedia } from "@/lib/uploads/klipyMedia";
import { getInitials } from "@/lib/helpers/getInitials";
import { api } from "@/lib/api/api-client";
import { Label } from "@repo/ui/label";
import { Drawer, DrawerContent, DrawerTitle } from "@repo/ui/drawer";
import { type ReactNode } from "react";
import type { Conversation, Message } from "./MessagesPage";
import ProfilePreviewCard from "./ProfilePreviewCard";

const infoTabs = ["Media", "Links", "Voices", "GIFs"] as const;
const groupInfoTabs = ["Members", "Media", "Links", "GIFs"] as const;
const urlPattern = /https?:\/\/[^\s]+/gi;

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onStoreChange) => {
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener("change", onStoreChange);
      return () => mediaQuery.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

type InfoTab = (typeof infoTabs)[number];
type GroupInfoTab = (typeof groupInfoTabs)[number];

type GroupMember = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isOwner: boolean;
  isCurrentUser?: boolean;
};

type GroupInfo = {
  name: string;
  muted: boolean;
  owner: GroupMember | null;
  members: GroupMember[];
};

function EmptyTab({ tab }: Readonly<{ tab: InfoTab }>) {
  const labels: Record<InfoTab, string> = {
    Media: "File attachments are not available yet.",
    Links: "No links shared yet.",
    Voices: "Voice messages are not available yet.",
    GIFs: "No GIFs shared yet.",
  };

  return (
    <div className="rounded-lg border border-dashed border-border/70 px-4 py-8 text-center">
      <TypographySmall className="text-text-muted">
        {labels[tab]}
      </TypographySmall>
    </div>
  );
}

function InfoTabContent({
  activeTab,
  membersContent,
  sortedLinks,
  sharedGifs,
}: Readonly<{
  activeTab: InfoTab | GroupInfoTab;
  membersContent?: ReactNode;
  sortedLinks: { url: string }[];
  sharedGifs: { id: string; url: string }[];
}>) {
  if (activeTab === "Members" && membersContent) {
    return membersContent;
  } else if (activeTab === "Links" && sortedLinks.length > 0) {
    return (
      <ul className="space-y-2" aria-label="Shared links">
        {sortedLinks.map(({ url }) => (
          <li key={url}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="block truncate rounded-lg border border-border/70 px-3 py-3 text-sm text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {url}
            </a>
          </li>
        ))}
      </ul>
    );
  } else {
    return activeTab === "GIFs" && sharedGifs.length > 0 ? (
      <ul className="space-y-2" aria-label="Shared GIFs and stickers">
        {sharedGifs.map(({ id, url }, index) => (
          <li key={id}>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center rounded-lg border border-border px-3 text-sm underline focus-visible:outline-2 focus-visible:outline-primary"
            >
              Open shared GIF or sticker {index + 1}
            </a>
          </li>
        ))}
      </ul>
    ) : (
      <EmptyTab tab={activeTab === "Members" ? "Media" : activeTab} />
    );
  }
}

function Tabs({
  messages = [],
  defaultTab,
  tabs = infoTabs,
  membersContent,
}: Readonly<{
  messages?: Message[];
  defaultTab: InfoTab | GroupInfoTab;
  tabs?: readonly (InfoTab | GroupInfoTab)[];
  membersContent?: ReactNode;
}>) {
  const [activeTab, setActiveTab] = useState<InfoTab | GroupInfoTab>(
    defaultTab,
  );
  const [newestFirst, setNewestFirst] = useState(true);

  useEffect(() => {
    setActiveTab(defaultTab);
    setNewestFirst(true);
  }, [defaultTab]);

  const links = useMemo(() => {
    const seen = new Set<string>();

    return messages.flatMap((message) =>
      (message.body.match(urlPattern) ?? [])
        .filter((url) => {
          if (seen.has(url)) return false;
          seen.add(url);
          return true;
        })
        .map((url) => ({ url, createdAt: message.created_at })),
    );
  }, [messages]);

  const sortedLinks = useMemo(
    () =>
      [...links].sort((a, b) => {
        const comparison = a.createdAt.localeCompare(b.createdAt);
        return newestFirst ? -comparison : comparison;
      }),
    [links, newestFirst],
  );

  const sharedGifs = useMemo(
    () =>
      messages
        .flatMap((message) => {
          const media = parseKlipyMedia(message.body);
          return media
            ? [
                {
                  id: message.id,
                  url: media.url,
                  createdAt: message.created_at,
                },
              ]
            : [];
        })
        .sort((a, b) =>
          newestFirst
            ? b.createdAt.localeCompare(a.createdAt)
            : a.createdAt.localeCompare(b.createdAt),
        ),
    [messages, newestFirst],
  );

  return (
    <div className="space-y-3">
      <fieldset className="grid min-w-0 grid-cols-4 gap-1 rounded-lg border-0 bg-secondary p-1">
        <legend className="sr-only">Conversation information category</legend>
        {tabs.map((tab) => (
          <Button
            key={tab}
            type="button"
            variant="ghost"
            aria-pressed={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "min-h-11 rounded-md px-1 text-xs",
              activeTab === tab && "bg-surface text-primary",
            )}
          >
            {tab}
          </Button>
        ))}
      </fieldset>

      {activeTab !== "Members" && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2 px-2">
            <TypographyP>Sorted by:</TypographyP>
            <TypographySmall className="font-bold">
              {newestFirst ? "Newest" : "Oldest"}
            </TypographySmall>
          </div>

          <Button
            type="button"
            variant="ghost"
            aria-label={`Sort ${newestFirst ? "oldest first" : "newest first"}`}
            className="min-h-11"
            onClick={() => setNewestFirst((current) => !current)}
          >
            <TypographySmall>Sort</TypographySmall>
            {newestFirst ? (
              <ClockArrowDownIcon aria-hidden="true" />
            ) : (
              <ClockArrowUpIcon aria-hidden="true" />
            )}
          </Button>
        </div>
      )}

      <InfoTabContent
        activeTab={activeTab}
        membersContent={membersContent}
        sortedLinks={sortedLinks}
        sharedGifs={sharedGifs}
      />
      {(activeTab === "Links" || activeTab === "GIFs") && (
        <p className="text-xs text-text-muted">
          From loaded messages. Load older messages to see more.
        </p>
      )}
    </div>
  );
}

function GroupMembers({ members }: Readonly<{ members: GroupMember[] }>) {
  return (
    <section
      aria-labelledby="group-members-heading"
      className="bg-secondary rounded-lg p-1"
    >
      <div className="flex justify-between items-center p-1">
        <span className="space-x-2 px-2">
          <TypographyXSmall>2 / {members.length}</TypographyXSmall>
          <TypographyXSmall className="text-text-muted">
            Online
          </TypographyXSmall>
        </span>

        <Button
          variant={"ghost"}
          aria-label="Add more members"
          title="Add member"
          // disabled={!members.isOwner}
          className="text-text-muted"
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </div>

      <ul className="m-0 list-none p-0">
        {members.map((member) => (
          <Button
            key={member.id}
            variant={"ghost"}
            className="flex min-h-14 w-full justify-between rounded-lg px-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Avatar>
                <AvatarImage
                  src={avatarImageSrc(member.avatarUrl, 96)}
                  alt=""
                />
                <AvatarFallback>
                  {getInitials(member.displayName)}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 flex-1 gap-1">
                <TypographySmall className="block truncate text-start font-medium">
                  {member.displayName}
                </TypographySmall>

                <TypographyXSmall className="block truncate text-start text-text-muted">
                  Online
                </TypographyXSmall>
              </div>
            </div>

            {member.isOwner && (
              <span className="shrink-0">
                <CrownIcon
                  aria-hidden="true"
                  className="size-4 m-2 text-primary"
                />
                <span className="sr-only">Group owner</span>
              </span>
            )}
          </Button>
        ))}
      </ul>
    </section>
  );
}

function GroupInfoAside({
  conversation,
  messages = [],
  onClose,
  onLeaveGroup,
  onGroupUpdated,
}: Readonly<{
  conversation: Conversation;
  messages?: Message[];
  onClose: () => void;
  onLeaveGroup: () => void;
  onGroupUpdated?: () => void;
}>) {
  const [group, setGroup] = useState<GroupInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [muting, setMuting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(conversation.display_name);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    setGroup(null);
    void api
      .get<GroupInfo>(
        `/api/social/messages/groups/${conversation.id.slice(2)}`,
        {
          signal: controller.signal,
        },
      )
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result) throw new Error("Group unavailable");
        setGroup(result);
        setNameDraft(result.name);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [conversation.id, attempt]);

  const groupName = group?.name ?? conversation.display_name;
  const isOwner = Boolean(group?.owner?.isCurrentUser);

  const saveGroupName = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const name = nameDraft.trim();
    if (!name || saving || !isOwner || loading) return;
    setSaving(true);
    try {
      await api.patch(
        `/api/social/messages/groups/${conversation.id.slice(2)}`,
        { name },
      );
      setGroup((current) => (current ? { ...current, name } : current));
      setEditing(false);
      onGroupUpdated?.();
      toast.success("Group name updated");
    } catch {
      toast.error("Could not update the group name.");
    } finally {
      setSaving(false);
    }
  };

  const toggleMute = async () => {
    if (!group || muting || leaving) return;
    const muted = !group.muted;
    setMuting(true);
    try {
      await api.post(
        `/api/social/messages/groups/${conversation.id.slice(2)}`,
        { muted },
      );
      setGroup((current) => (current ? { ...current, muted } : current));
      toast.success(muted ? "Group muted" : "Group notifications enabled");
    } catch {
      toast.error("Could not update group notifications.");
    } finally {
      setMuting(false);
    }
  };

  const leaveGroup = async () => {
    if (leaving || !group || muting || saving) return;
    setLeaving(true);
    try {
      await api.delete(
        `/api/social/messages/groups/${conversation.id.slice(2)}`,
      );
      toast.success("You left the group");
      onLeaveGroup();
    } catch {
      toast.error("Could not leave the group.");
      setLeaving(false);
    }
  };

  return (
    <Card className="flex min-h-full min-w-0 flex-col">
      <CardHeader className="flex min-h-16 items-center justify-between gap-2 px-2">
        <TypographyP className="font-semibold">Group info</TypographyP>

        <div className="flex items-center gap-1">
          {isOwner && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Edit group name"
              onClick={() => setEditing((current) => !current)}
              className="size-11 rounded-full"
            >
              <Edit3Icon aria-hidden="true" />
            </Button>
          )}

          <Button
            autoFocus
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Close group info"
            onClick={onClose}
            className="size-11 rounded-full"
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </CardHeader>

      {loading && (
        <output className="block p-4 text-text-muted">
          Loading group information…
        </output>
      )}

      {!loading && loadError && (
        <div className="space-y-3 p-4">
          <p role="alert">Could not load group information.</p>
          <Button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="min-h-11"
          >
            Try again
          </Button>
        </div>
      )}

      {!loading && !loadError && (
        <CardContent className="flex min-h-0 flex-1 flex-col justify-between space-y-4 p-2">
          <div className="space-y-4">
            <div className="grid place-content-center gap-2">
              <Avatar
                size="lg"
                className="mx-auto h-24 w-24 border-4 border-background shadow-lg sm:h-32 sm:w-32"
              >
                <AvatarImage
                  src={avatarImageSrc(conversation.avatar_url, 420)}
                  alt={groupName}
                />
                <AvatarFallback className="text-7xl">
                  {getInitials(groupName)}
                </AvatarFallback>
              </Avatar>

              <div className="text-center">
                <TypographyH2 className="wrap-anywhere">
                  {groupName}
                </TypographyH2>
                <TypographySmall className="text-text-muted">
                  {group?.members.length ?? conversation.member_count ?? 0}{" "}
                  members
                </TypographySmall>
              </div>
            </div>

            {editing && isOwner && (
              <form
                onSubmit={saveGroupName}
                className="flex items-center gap-2"
              >
                <label htmlFor="group-name" className="sr-only">
                  Group name
                </label>

                <input
                  id="group-name"
                  required
                  disabled={saving || leaving}
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  maxLength={80}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />

                <Button
                  type="submit"
                  size="icon"
                  className="size-11"
                  aria-label="Save group name"
                  disabled={saving || leaving || !nameDraft.trim()}
                >
                  <SaveIcon aria-hidden="true" />
                </Button>
              </form>
            )}

            <Button
              type="button"
              variant="ghost"
              disabled={!group || muting || leaving}
              aria-busy={muting}
              aria-pressed={group?.muted ?? false}
              onClick={() => void toggleMute()}
              className="flex min-h-14 h-auto w-full items-center justify-between gap-2 bg-secondary whitespace-normal rounded-lg px-4"
            >
              <span className="flex min-w-0 items-center gap-2">
                <BellIcon aria-hidden="true" />
                <span>
                  {group?.muted ? "Unmute notifications" : "Mute notifications"}
                </span>
              </span>

              <TypographyXSmall className="text-text-muted">
                {group?.muted ? "Muted" : "On"}
              </TypographyXSmall>
            </Button>

            <Tabs
              messages={messages}
              defaultTab="Members"
              tabs={groupInfoTabs}
              membersContent={<GroupMembers members={group?.members ?? []} />}
            />
          </div>

          {confirmLeave ? (
            <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5">
              <TypographySmall>
                Leave this group? You will need to be invited again.
              </TypographySmall>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmLeave(false)}
                >
                  Cancel
                </Button>

                <Button
                  type="button"
                  variant="destructive"
                  disabled={leaving}
                  onClick={() => void leaveGroup()}
                >
                  {leaving ? "Leaving…" : "Leave group"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              disabled={!group || saving || muting}
              onClick={() => setConfirmLeave(true)}
              className="min-h-14 w-full justify-start gap-2 p-3 rounded-lg text-destructive hover:bg-destructive/20"
            >
              <LogOutIcon aria-hidden="true" /> Leave group
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
}

export default function MessageAsideInfo({
  selected,
  messages = [],
  open,
  onClose,
  onLeaveGroup,
  onGroupUpdated,
  container,
}: Readonly<{
  selected?: Conversation;
  messages?: Message[];
  open: boolean;
  onClose: () => void;
  onLeaveGroup?: () => void;
  onGroupUpdated?: () => void;
  container?: HTMLElement | null;
}>) {
  const { account, currentFursona } = useUser();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const isLarge = useMediaQuery("(min-width: 1400px)");
  const reducedMotion = useReducedMotion();
  const visible = Boolean(open && selected && account && currentFursona);
  const content =
    visible &&
    selected &&
    account &&
    currentFursona &&
    (selected.id.startsWith("g_") ? (
      <GroupInfoAside
        key={`${account.id}:${currentFursona.id}:${selected.id}`}
        conversation={selected}
        messages={messages}
        onGroupUpdated={onGroupUpdated}
        onClose={onClose}
        onLeaveGroup={() => {
          onClose();
          (onLeaveGroup ?? onClose)();
        }}
      />
    ) : (
      <DirectInfo
        key={`${account.id}:${currentFursona.id}:${selected.id}`}
        selected={selected}
        messages={messages}
        noteKey={conversationNoteKey(
          account.id,
          currentFursona.id,
          selected.id,
        )}
        onClose={onClose}
      />
    ));

  if (isLarge) {
    return (
      <AnimatePresence initial={false} mode="popLayout">
        {visible && (
          <motion.aside
            key="conversation-info"
            layout="size"
            aria-label="Conversation information"
            initial={reducedMotion ? false : { opacity: 0, x: "100%" }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: "100%" }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: [0.32, 0.72, 0, 1] }
            }
            className="flex flex-col shrink-0 m-2 w-88 h-[calc(100%-1rem)] bg-secondary-dim text-text border border-border rounded-lg overflow-y-scroll scrollbar-hide"
          >
            {content}
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return (
    <Drawer
      container={container}
      direction={isMobile ? "bottom" : "right"}
      noBodyStyles
      open={visible}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DrawerContent
        overlayClassName="absolute"
        showHandle={false}
        className="absolute h-auto w-full max-w-full min-w-86 md:m-3 border-border bg-secondary-dim text-foreground overflow-y-auto overscroll-contain scrollbar-hide md:right-4  md:w-96 md:rounded-xl md:border"
      >
        <DrawerTitle className="sr-only">Conversation information</DrawerTitle>
        {content}
      </DrawerContent>
    </Drawer>
  );
}

function DirectInfo({
  selected,
  messages,
  noteKey,
  onClose,
}: Readonly<{
  selected: Conversation;
  messages: Message[];
  noteKey: string;
  onClose: () => void;
}>) {
  const [note, setNote] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [editingNote, setEditingNote] = useState(false);

  useEffect(() => {
    setEditingNote(false);

    writeStorage(`pawpals:conversation-note:${selected.id}`, null);
    const savedNote = readStorage(noteKey) ?? "";
    setNote(savedNote);
    setNoteDraft(savedNote);
  }, [noteKey, selected.id]);

  const copyProfileLink = async () => {
    const profileLink = `${window.location.origin}/profile/${selected.username}`;

    try {
      await navigator.clipboard.writeText(profileLink);
      toast.success("Profile link copied");
    } catch {
      toast.error("Could not copy the profile link.");
    }
  };

  const saveNote = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const nextNote = noteDraft.trim();
    if (!writeStorage(noteKey, nextNote || null)) {
      toast.error(
        "Could not save your note on this browser. Your draft is still here.",
      );
      return;
    }
    setNote(nextNote);
    setEditingNote(false);
    toast.success(nextNote ? "Note saved" : "Note removed");
  };

  return (
    <div className="min-w-0 space-y-4">
      <ProfilePreviewCard selected={selected} onClose={onClose} />

      <div className="space-y-4 px-2 pb-8">
        <div className="space-y-1 rounded-lg bg-secondary p-1">
          <Button
            type="button"
            variant={"ghost"}
            aria-label="Copy profile link"
            onClick={() => void copyProfileLink()}
            className="flex min-h-16 w-full justify-between rounded-md"
          >
            <span className="flex min-w-0 items-center gap-2">
              <AtSignIcon aria-hidden="true" />
              <span className="truncate text-lg font-bold">
                {selected.username}
              </span>
            </span>

            <QrCodeIcon aria-hidden="true" className="size-5 shrink-0" />
          </Button>

          {editingNote ? (
            <form onSubmit={saveNote} className="space-y-2 rounded-md p-2">
              <div className="flex flex-col">
                <Label
                  htmlFor="conversation-note"
                  className="text-xs text-text-muted"
                >
                  Private note
                </Label>

                <TypographyXSmall className="text-text-muted">
                  Stored on this browser. Cleared when you sign out.
                </TypographyXSmall>
              </div>

              <div className="flex gap-2">
                <input
                  id="conversation-note"
                  value={noteDraft}
                  maxLength={2000}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  placeholder="Add a note"
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
                <Button type="submit" className="min-h-11">
                  Save
                </Button>
              </div>
            </form>
          ) : (
            <Button
              type="button"
              variant={"ghost"}
              aria-label="Edit private note"
              onClick={() => setEditingNote(true)}
              className="flex min-h-16 w-full flex-col items-start gap-2 rounded-md"
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <NotebookPenIcon
                    size={18}
                    className="text-text-muted"
                    aria-hidden="true"
                  />

                  <TypographyXSmall className="text-text-muted">
                    Notes
                  </TypographyXSmall>
                </span>

                <TypographyXSmall className="text-text-muted">
                  On this browser
                </TypographyXSmall>
              </span>

              <span
                className={cn(
                  "text-base wrap-anywhere",
                  !note && "text-text-muted",
                )}
              >
                {note || "No notes"}
              </span>
            </Button>
          )}
        </div>

        <Tabs messages={messages} defaultTab="GIFs" />
      </div>
    </div>
  );
}
