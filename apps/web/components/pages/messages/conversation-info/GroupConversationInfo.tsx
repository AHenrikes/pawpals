import { useEffect, useState } from "react";
import { BellIcon, Edit3Icon, LogOutIcon, SaveIcon, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardHeader } from "@repo/ui/card";
import { toast } from "@repo/ui/sonner";
import {
  TypographyH2,
  TypographyP,
  TypographySmall,
  TypographyXSmall,
} from "@repo/ui/typography";
import { api } from "@/lib/api/api-client";
import { getInitials } from "@/lib/helpers/getInitials";
import { avatarImageSrc } from "@/lib/uploads/avatarImageSrc";
import type { Conversation, Message } from "@/types/messages";
import ConversationInfoTabs from "./ConversationInfoTabs";
import GroupMemberControls, { type GroupMember } from "./GroupMemberControls";

const groupInfoTabs = ["Members", "Links", "GIFs"] as const;


type GroupInfo = {
  name: string;
  muted: boolean;
  owner: GroupMember | null;
  members: GroupMember[];
  invitations?: { id: string; displayName: string }[];
};

export default function GroupConversationInfo({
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
      onGroupUpdated?.();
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

            <ConversationInfoTabs
              messages={messages}
              defaultTab="Members"
              tabs={groupInfoTabs}
              membersContent={
                <GroupMemberControls
                  id={conversation.id}
                  members={group?.members ?? []}
                  pending={group?.invitations ?? []}
                  isOwner={isOwner}
                  updated={() => {
                    setAttempt((value) => value + 1);
                    onGroupUpdated?.();
                  }}
                />
              }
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
