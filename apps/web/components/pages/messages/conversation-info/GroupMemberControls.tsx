import { useState } from "react";
import { useProfileSearch } from "@/hooks/core/fursonas/useProfileSearch";
import { api } from "@/lib/api/api-client";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { isValidProfileSearchTerm } from "@/lib/search/profileSearchLimits";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import { TypographySmall } from "@repo/ui/typography";
import { CrownIcon, PlusIcon, XIcon } from "lucide-react";
import { GiBootKick } from "react-icons/gi";
import Link from "next/link";

export type GroupMember = {
  id: string;
  displayName: string;
  username: string;
  avatarUrl?: string | null;
  isOwner: boolean;
  isCurrentUser?: boolean;
};

export default function GroupMemberControls({
  id,
  members,
  pending,
  isOwner,
  updated,
}: Readonly<{
  id: string;
  members: GroupMember[];
  pending: { id: string; displayName: string }[];
  isOwner: boolean;
  updated: () => void;
}>) {
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string>();

  const term = query.trim().replace(/^@/, "");
  const search = useProfileSearch(adding ? term : "");
  const candidates = search.results.flatMap((profile) => {
    const id = profile.id;
    return id &&
      !members.some((member) => member.id === id) &&
      !pending.some((invite) => invite.id === id)
      ? [{ ...profile, id }]
      : [];
  });

  const getMemberRoleLabel = (member: GroupMember) => {
    if (member.isCurrentUser) {
      return " · You";
    }
    return "";
  };

  const change = async (
    action: "invite" | "remove" | "cancel-invite",
    peerId: string,
  ) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await api.post(`/api/social/messages/${id}/details`, { action, peerId });
      setConfirm(undefined);
      let statusMessage = "Member removed.";
      if (action === "invite") {
        statusMessage = "Invitation sent.";
      } else if (action === "cancel-invite") {
        statusMessage = "Invitation canceled.";
      }
      setStatus(statusMessage);
      updated();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Group members"
      className="space-y-2 rounded-lg bg-secondary p-2"
    >
      <div className="flex items-center justify-between gap-2">
        <TypographySmall className="p-2">
          {/* count max members and current online members */}
          {members.length} / 3
        </TypographySmall>

        {isOwner && (
          <Button
            type="button"
            variant="outline"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            {adding ? <XIcon /> : <PlusIcon />}
          </Button>
        )}
      </div>

      {status && (
        <output className="text-sm">
          {status}
        </output>
      )}

      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}

      {isOwner && adding && (
        <div className="space-y-2">
          <Input
            aria-label="Find a mutual to invite"
            placeholder="@username"
            value={query}
            maxLength={50}
            onChange={(event) => setQuery(event.target.value)}
            className="h-9"
          />

          {search.loading && (
            <output className="text-sm">
              Searching…
            </output>
          )}

          {search.error && (
            <p role="alert" className="text-sm">
              Could not search fursonas.
            </p>
          )}

          {!search.loading &&
            !search.error &&
            isValidProfileSearchTerm(term) &&
            !candidates.length && (
              <p className="text-sm">
                No matching fursonas available to invite.
              </p>
            )
          }

          <ul className="space-y-1">
            {candidates.map((profile) => (
              <li
                key={profile.id}
                className="flex items-center justify-between gap-2"
              >
                <span className="min-w-0 truncate">@{profile.username}</span>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void change("invite", profile.id)}
                >
                  Invite
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isOwner && pending.length > 0 && (
        <div className="space-y-2 border-t border-border pt-2">
          <h4 className="px-2 text-sm font-medium">Pending invitations</h4>

          <ul className="space-y-1">
            {pending.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-2 px-2"
              >
                <span className="min-w-0 wrap-anywhere">
                  {invite.displayName}
                </span>

                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void change("cancel-invite", invite.id)}
                >
                  Cancel invite
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="divide-y divide-border">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-2 py-1"
          >
            <Link
              className="min-w-0 wrap-anywhere hover:underline"
              href={`/@${member.username}`}
            >
              {member.displayName}
              {getMemberRoleLabel(member)}
            </Link>

            {isOwner && !member.isOwner && (
              <div className="flex gap-1">
                {confirm === member.id ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setConfirm(undefined)}
                    >
                      Cancel
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void change("remove", member.id)}
                    >
                      Confirm removal
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    aria-label={`Remove ${member.displayName}`}
                    onClick={() => setConfirm(member.id)}
                  >
                    <GiBootKick />
                  </Button>
                )}
              </div>
            )}

            {isOwner && member.isOwner && (
              <Button
                type="button"
                variant="none"
                disabled={busy}
                aria-label={`Remove ${member.displayName}`}
                onClick={() => setConfirm(member.id)}
              >
                <CrownIcon />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
