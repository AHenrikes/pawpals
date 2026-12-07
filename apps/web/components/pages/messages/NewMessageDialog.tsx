"use client";

import { useState } from "react";
import { UsersRound } from "lucide-react";
import { useProfileSearch } from "@/hooks/core/fursonas/useProfileSearch";
import { isValidProfileSearchTerm } from "@/lib/search/profileSearchLimits";
import { api } from "@/lib/api/api-client";
import { useUser } from "@/providers/UserProvider";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import { Button } from "@repo/ui/button";
import { Input } from "@repo/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/dialog";

type Recipient = {
  id: string;
  display_name: string;
  username: string;
  avatar_url?: string;
};

export default function NewMessageDialog({
  open,
  onOpenChange,
  onDirect,
  onGroup,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDirect: (id: string) => Promise<void>;
  onGroup: (id: string) => void;
}>) {
  const { currentFursona } = useUser();
  const [group, setGroup] = useState(false);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState<Recipient[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const term = query.replace(/^@/, "").trim();
  const {
    results,
    loading,
    error: searchError,
  } = useProfileSearch(open ? term : "");

  const reset = () => {
    setQuery("");
    setName("");
    setMembers([]);
    setGroup(false);
    setError("");
  };
  const choose = async (person: Recipient) => {
    if (group) {
      setMembers((items) =>
        items.some((item) => item.id === person.id)
          ? items.filter((item) => item.id !== person.id)
          : items.length < 20
            ? [...items, person]
            : items,
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onDirect(person.id);
      onOpenChange(false);
      reset();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not start the message.",
      );
    } finally {
      setBusy(false);
    }
  };
  const createGroup = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api.post<{ id: string }>(
        "/api/social/messages/groups",
        {
          name: name.trim(),
          peerIds: members.map((person) => person.id),
        },
      );
      onGroup(result.id);
      onOpenChange(false);
      reset();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create the group.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent
        className="motion-reduce:animate-none sm:max-w-lg"
        overlayClassName="motion-reduce:animate-none"
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (group) void createGroup();
          }}
        >
          <DialogHeader>
            <DialogTitle>{group ? "New group" : "New message"}</DialogTitle>
            <DialogDescription>
              {group
                ? "Choose at least two mutuals to start a group."
                : "Mutuals can chat immediately. Others receive a message request when you send your first message."}
            </DialogDescription>
          </DialogHeader>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setGroup(!group);
              setMembers([]);
              setError("");
            }}
            className="min-h-11 justify-start"
            disabled={busy}
          >
            <UsersRound aria-hidden="true" />{" "}
            {group ? "Message one person" : "Start a group"}
          </Button>
          {group && (
            <>
              <label htmlFor="group-name" className="text-sm font-medium">
                Group name
              </label>
              <Input
                id="group-name"
                name="group-name"
                value={name}
                maxLength={80}
                required
                onChange={(event) => setName(event.target.value)}
                placeholder="Group name"
              />
              {members.length > 0 && (
                <div
                  className="flex flex-wrap gap-2"
                  aria-label="Selected members"
                >
                  {members.map((person) => (
                    <Button
                      type="button"
                      variant="outline"
                      key={person.id}
                      onClick={() => void choose(person)}
                      className="min-h-11 rounded-full"
                      aria-label={`Remove ${person.display_name}`}
                    >
                      {person.display_name} ×
                    </Button>
                  ))}
                </div>
              )}
            </>
          )}
          <label htmlFor="recipient-search" className="text-sm font-medium">
            Search people
          </label>
          <Input
            id="recipient-search"
            name="recipient-search"
            type="search"
            value={query}
            maxLength={51}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or @username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <div className="max-h-60 overflow-y-auto" aria-live="polite">
            {loading && (
              <p className="p-3 text-sm text-text-muted">Searching…</p>
            )}
            {searchError && (
              <p role="alert" className="p-3 text-sm text-destructive">
                Could not search people.
              </p>
            )}
            {!loading &&
              !searchError &&
              term &&
              !isValidProfileSearchTerm(term) && (
                <p className="p-3 text-sm text-text-muted">
                  Enter at least 3 characters.
                </p>
              )}
            {!loading &&
              !searchError &&
              isValidProfileSearchTerm(term) &&
              results.length === 0 && (
                <p className="p-3 text-sm text-text-muted">No people found.</p>
              )}
            {!loading &&
              !searchError &&
              results
                .filter(
                  (person): person is typeof person & { id: string } =>
                    Boolean(person.id) && person.id !== currentFursona?.id,
                )
                .map((person) => {
                  const selected = members.some(
                    (item) => item.id === person.id,
                  );
                  const content = (
                    <>
                      <FursonaAvatar
                        name={person.display_name}
                        src={person.avatar_url ?? null}
                        className="size-10"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {person.display_name}
                        </span>
                        <span className="block truncate text-xs text-text-muted">
                          @{person.username}
                        </span>
                      </span>
                    </>
                  );
                  return group ? (
                    <label
                      key={person.id}
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-secondary focus-within:outline-2 focus-within:outline-primary"
                    >
                      <input
                        type="checkbox"
                        name="member"
                        value={person.id}
                        checked={selected}
                        disabled={busy || (!selected && members.length >= 20)}
                        onChange={() => void choose(person)}
                        className="size-5 accent-primary"
                      />
                      {content}
                    </label>
                  ) : (
                    <button
                      key={person.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void choose(person)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-secondary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                    >
                      {content}
                    </button>
                  );
                })}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {group && (
            <Button
              type="submit"
              disabled={busy || !name.trim() || members.length < 2}
              className="min-h-11"
            >
              {busy ? "Creating…" : "Create group"}
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
