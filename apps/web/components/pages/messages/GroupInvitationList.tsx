import { useState } from "react";
import { Button } from "@repo/ui/button";
import { getErrorMessage } from "@/lib/helpers/error-utils";
import { type GroupInvitation } from "./useConversationInbox";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/avatar";
import { avatarImageSrc } from "@/lib/uploads/avatarImageSrc";
import { getInitials } from "@/lib/helpers/getInitials";
import { TypographyXSmall } from "@repo/ui/typography";

export default function GroupInvitationList({
  invitations,
  answer,
}: Readonly<{
  invitations: GroupInvitation[];
  answer: (groupId: string, accept: boolean) => Promise<void>;
}>) {
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  if (!invitations.length) return null;
  return (
    <section
      aria-label="Group invitations"
      className="space-y-2 border-b border-border p-3"
    >
      <h3 className="text-sm font-semibold">Group chat invitations</h3>

      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}

      <ul className="space-y-2">
        {invitations.map((invite) => (
          <li
            key={invite.group_id}
            className="flex justify-between items-center p-2 gap-4 rounded-lg bg-surface"
          >
            <div className="flex items-center gap-2">
              <Avatar
                className="h-16 w-16 border-4 border-background shadow-lg sm:h-32 sm:w-32"
              >
                <AvatarImage
                  // src={avatarImageSrc(invite.avatar_url, 420)}
                  alt={invite.name}
                />
                <AvatarFallback className="text-xl" >
                  {getInitials(invite.name)}
                </AvatarFallback>
              </Avatar>

              <div>
                <p className="font-medium wrap-anywhere leading-2">{invite.name}</p>

                <TypographyXSmall className="text-text-muted wrap-anywhere">
                  Invited by {invite.inviter_name}
                </TypographyXSmall>
              </div>
            </div>


            <div className="flex gap-2">
              {[true, false].map((accept) => (
                <Button
                  key={String(accept)}
                  type="button"
                  variant={accept ? "primary" : "outline"}
                  className="min-h-11"
                  disabled={Boolean(busy)}
                  onClick={async () => {
                    setBusy(invite.group_id);
                    setError("");
                    try {
                      await answer(invite.group_id, accept);
                    } catch (cause) {
                      setError(getErrorMessage(cause));
                    } finally {
                      setBusy(undefined);
                    }
                  }}
                >
                  {accept ? "Join" : "Decline"}
                </Button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
