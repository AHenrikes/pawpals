"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { X } from "lucide-react";
import { api } from "@/lib/api/api-client";
import { Card, CardContent, CardFooter, CardHeader } from "@repo/ui/card";
import { TypographySmall } from "@repo/ui/typography";
import { mediaImageLoader } from "@/lib/uploads/mediaImageLoader";
import { Button } from "@repo/ui/button";
import { type FursonaProfile } from "@/types/fursona";
import { type Conversation } from "./MessagesPage";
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

function ProfilePreviewSkeleton({
  onClose,
}: Readonly<{ onClose?: () => void }>) {
  return (
    <div className="relative w-full min-w-0 bg-background">
      <Button
        type="button"
        size="icon-lg"
        variant="ghost"
        onClick={onClose}
        aria-label="Close profile info"
        className="absolute right-2 top-2 z-10"
      >
        <X aria-hidden="true" />
      </Button>
      <Card
        aria-label="Loading profile preview"
        className="w-full overflow-hidden rounded-2xl border-border/70 bg-card p-0 shadow-sm"
      >
        <div className="h-28 animate-pulse bg-primary/10" />
        <div className="space-y-4 p-5 pt-0">
          <div className="-mt-10 size-20 animate-pulse rounded-full border-4 border-card bg-muted" />
          <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
          <div className="h-16 animate-pulse rounded-xl bg-muted" />
        </div>
      </Card>
    </div>
  );
}

export default function ProfilePreviewCard({
  selected,
  onClose,
}: Readonly<{ selected?: Conversation; onClose?: () => void }>) {
  const { resolvedTheme } = useTheme();
  const achievements = useAchievement();
  const [profile, setProfile] = useState<PreviewProfile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selected || selected.id.startsWith("g_")) {
      setProfile(null);
      return;
    }

    let active = true;
    setLoading(true);
    void api
      .get<PreviewProfile>(`/api/core/fursonas/${selected.peer_id}`)
      .then((result) => {
        if (active) setProfile(result);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selected]);

  if (!selected || selected.id.startsWith("g_")) return null;
  if (loading && !profile) return <ProfilePreviewSkeleton onClose={onClose} />;

  const viewedProfile =
    profile ??
    ({
      id: selected.peer_id,
      display_name: selected.display_name,
      username: selected.username,
      bio: null,
      species: null,
      pronouns: null,
      avatar_url: selected.avatar_url,
      banner_url: selected.banner_url,
      profile_theme: "app" as const,
      featured_achievements: [],
      social_links: [],
      status: "active" as const,
      created_at: new Date(),
      updated_at: null,
    } satisfies PreviewProfile);

  const theme =
    viewedProfile.profile_theme === "light" ||
    (viewedProfile.profile_theme === "app" && resolvedTheme === "light")
      ? "profile-theme-light"
      : "profile-theme-dark";

  return (
    <Card className={`${theme} flex flex-col rounded-md overflow-hidden`}>
      <CardHeader className="relative h-48 bg-primary/15">
        <div className="absolute right-2 top-2 z-20">
          <Button
            type="button"
            size="icon"
            variant="none"
            aria-label="Close profile info"
            onClick={onClose}
            className="size-11 shrink-0 rounded-full"
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        {viewedProfile.banner_url ? (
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
            src={viewedProfile.avatar_url}
            className="size-20 border-4 border-background shadow-2xl"
          />

          <div className="flex min-w-0 flex-col justify-center items-start z-10">
            <div>
              <h2 className="text-lg font-semibold wrap-anywhere">
                {viewedProfile.display_name}
              </h2>
              {/* <TypographyXSmall className="text-text-muted">@{viewedProfile.username}</TypographyXSmall> */}
            </div>

            {viewedProfile.featured_achievements?.length ? (
              <section
                aria-label="Featured achievements"
                className="flex flex-wrap gap-2"
              >
                {viewedProfile.featured_achievements.map((id) => {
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

        {viewedProfile.social_links?.length ? (
          <section
            aria-label="Social accounts"
            className="flex flex-wrap gap-2"
          >
            {viewedProfile.social_links.slice(0, 4).map((social) => (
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
            <Link href={`/profile/${viewedProfile.username}`}>
              <TypographySmall className="text-inherit">
                View full profile
              </TypographySmall>
            </Link>
          </Button>

          <Button
            disabled
            title="Direct-chat muting is not available yet"
            variant={"outline"}
            className="min-h-11 h-auto whitespace-normal rounded-xl px-4 py-3 text-text"
          >
            Mute
          </Button>
        </CardFooter>
      </div>
    </Card>
  );
}
