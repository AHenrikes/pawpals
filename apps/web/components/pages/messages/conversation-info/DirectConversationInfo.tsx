import { useEffect, useState } from "react";
import { AtSignIcon, NotebookPenIcon, QrCodeIcon } from "lucide-react";
import { Button } from "@repo/ui/button";
import { Label } from "@repo/ui/label";
import { cn } from "@repo/ui/lib/utils";
import { toast } from "@repo/ui/sonner";
import { TypographyXSmall } from "@repo/ui/typography";
import { readStorage, writeStorage } from "@/lib/helpers/safeStorage";
import type { Conversation, Message } from "@/types/messages";
import ConversationInfoTabs from "./ConversationInfoTabs";
import ProfilePreviewCard from "./ProfilePreviewCard";

export default function DirectConversationInfo({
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

        <ConversationInfoTabs messages={messages} defaultTab="GIFs" />
      </div>
    </div>
  );
}
