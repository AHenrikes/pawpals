import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ClockArrowDownIcon, ClockArrowUpIcon } from "lucide-react";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { TypographyP, TypographySmall } from "@repo/ui/typography";
import { parseKlipyMedia } from "@/lib/uploads/klipyMedia";
import type { Message } from "@/types/messages";

const infoTabs = ["Links", "GIFs"] as const;
const urlPattern = /https?:\/\/[^\s]+/gi;

type InfoTab = (typeof infoTabs)[number];
type ConversationInfoTab = InfoTab | "Members";

function EmptyTab({ tab }: Readonly<{ tab: InfoTab }>) {
  const labels: Record<InfoTab, string> = {
    Links: "No links shared yet.",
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
  activeTab: ConversationInfoTab;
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
      <EmptyTab tab={activeTab === "Members" ? "Links" : activeTab} />
    );
  }
}

export default function ConversationInfoTabs({
  messages = [],
  defaultTab,
  tabs = infoTabs,
  membersContent,
}: Readonly<{
  messages?: Message[];
  defaultTab: ConversationInfoTab;
  tabs?: readonly ConversationInfoTab[];
  membersContent?: ReactNode;
}>) {
  const [activeTab, setActiveTab] = useState<ConversationInfoTab>(defaultTab);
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
      <fieldset
        className={cn(
          "grid min-w-0 gap-1 rounded-lg border-0 bg-secondary p-1",
          tabs.length === 2 ? "grid-cols-2" : "grid-cols-3",
        )}
      >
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
