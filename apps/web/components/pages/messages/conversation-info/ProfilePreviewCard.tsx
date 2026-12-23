"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "@/lib/api/api-client";
import { Card, CardContent, CardFooter, CardHeader } from "@repo/ui/card";
import { TypographySmall } from "@repo/ui/typography";
import { mediaImageLoader } from "@/lib/uploads/mediaImageLoader";
import { Button } from "@repo/ui/button";
import { type FursonaProfile } from "@/types/fursona";
import { type Conversation } from "@/types/messages";
import FursonaAvatar from "@/components/avatar-icons/FursonaAvatar";
import useAchievement from "@/hooks/useAchievement";

type PreviewProfile = FursonaProfile & { status: "active" | "deactivated" };

const socialLabels: Record<string, string> = {
  website: "Website",
  bluesky: "Bluesky",
  discord: "Discord",
  instagram: "Instagram",
  telegram: "Telegram",
  tiktok: "TikTok",
  twitch: "Twitch",
  x: "X",
  youtube: "YouTube",
};

export default function ProfilePreviewCard({
  selected,
  onClose,
}: Readonly<{ selected?: Conversation; onClose?: () => void }>) {
  if (!selected || selected.id.startsWith("g_")) return null;

  return (
    <DirectProfilePreview
      key={selected.peer_id}
      selected={selected}
      onClose={onClose}
    />
  );
}

function DirectProfilePreview({
  selected,
  onClose,
}: Readonly<{ selected: Conversation; onClose?: () => void }>) {
  const achievements = useAchievement();
  const [profile, setProfile] = useState<PreviewProfile | null>();
  const [announceLoading, setAnnounceLoading] = useState(false);
  const loading = profile === undefined;
  const peerId = selected.peer_id;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const announcement = setTimeout(() => setAnnounceLoading(true), 150);
    void api
      .get<PreviewProfile>(`/api/core/fursonas/${peerId}`, { signal })
      .then((result) => {
        if (!signal.aborted) setProfile(result);
      })
      .catch(() => {
        if (!signal.aborted) setProfile(null);
      })
      .finally(() => {
        clearTimeout(announcement);
      });

    return () => {
      clearTimeout(announcement);
      controller.abort();
    };
  }, [peerId]);

  const viewedProfile = profile ?? selected;
  const featuredAchievements = profile?.featured_achievements ?? [];
  const socialLinks = profile?.social_links ?? [];
  const theme =
    profile?.profile_theme === "light"
      ? "profile-theme-light"
      : "profile-theme-dark";

  return (
    <Card
      className={`relative flex flex-col overflow-hidden rounded-md ${loading ? "" : theme}`}
    >
      <Button
        type="button"
        size="icon"
        variant="none"
        aria-label="Close profile info"
        onClick={onClose}
        className="absolute right-2 top-2 z-20 size-11 shrink-0 rounded-full"
      >
        <X aria-hidden="true" />
      </Button>
      <span role="status" className="sr-only">
        {loading && announceLoading ? "Loading profile preview" : ""}
      </span>

      <div
        data-skeleton-region
        aria-busy={loading}
        aria-hidden={loading || undefined}
        inert={loading}
      >
        <CardHeader
          data-skeleton="block"
          className="relative h-52 bg-primary/15"
        >
          {!loading && viewedProfile.banner_url ? (
            <Image
              src={viewedProfile.banner_url}
              loader={
                viewedProfile.banner_url.startsWith("/api/media/")
                  ? mediaImageLoader
                  : undefined
              }
              alt=""
              fill
              sizes="420px"
              className="object-cover"
            />
          ) : null}

          <div className="absolute inset-0 bg-linear-to-b from-transparent via-transparent to-background pointer-events-none" />
        </CardHeader>

        <div className="relative space-y-4 p-2 pt-0 -mt-10 bg-background">
          <CardContent className="flex gap-2 p-0 bg-background">
            <FursonaAvatar
              name={viewedProfile.display_name}
              src={loading ? null : viewedProfile.avatar_url}
              data-skeleton="block"
              className="size-20 border-4 border-background shadow-2xl"
            />

            <div className="flex min-w-0 flex-col justify-center items-start z-10">
              <div>
                <h2
                  data-skeleton="text"
                  className="text-lg font-semibold wrap-anywhere"
                >
                  {viewedProfile.display_name}
                </h2>
              </div>

              {featuredAchievements.length > 0 ? (
                <section
                  aria-label="Featured achievements"
                  className="flex flex-wrap gap-2"
                >
                  {featuredAchievements.map((id) => {
                    const achievement = achievements.find(
                      (item) => item.id === id,
                    );
                    if (!achievement) return null;

                    return (
                      <span
                        key={id}
                        title={achievement.description}
                        className="grid size-6 shrink-0 place-items-center rounded-full cursor-pointer"
                      >
                        <span aria-hidden="true">{achievement.symbol}</span>
                      </span>
                    );
                  })}
                </section>
              ) : null}
            </div>
          </CardContent>

          {socialLinks.length > 0 ? (
            <section
              aria-label="Social accounts"
              className="flex flex-wrap gap-2"
            >
              {socialLinks.slice(0, 4).map((social) => (
                <a
                  key={`${social.platform}-${social.url}`}
                  href={social.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-text-muted transition-colors hover:border-primary hover:text-primary"
                >
                  {socialLabels[social.platform] ?? social.platform}
                </a>
              ))}
            </section>
          ) : null}

          <CardFooter className="grid grid-cols-2 gap-4 p-0">
            <Button
              asChild
              variant={"primary"}
              className="min-h-11 h-auto whitespace-normal rounded-xl px-4 py-3"
            >
              <Link
                href={`/profile/${viewedProfile.username}`}
                data-skeleton="block"
                prefetch={loading ? false : undefined}
              >
                <TypographySmall className="text-inherit">
                  View full profile
                </TypographySmall>
              </Link>
            </Button>

            <Button
              data-skeleton="block"
              disabled
              title="Direct-chat muting is not available yet"
              variant={"outline"}
              className="min-h-11 h-auto whitespace-normal rounded-xl px-4 py-3 text-text"
            >
              Mute
            </Button>
          </CardFooter>
        </div>
      </div>
    </Card>
  );
}
