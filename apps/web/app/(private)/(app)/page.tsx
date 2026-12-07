"use client";

import Link from "next/link";
import { useUser } from "@/providers/UserProvider";
import { Searchbar } from "@/components/modals/search/Searchbar";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { TypographyH1, TypographyH2, TypographyP } from "@repo/ui/typography";
import {
  ArrowRightIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";

export default function Dashboard() {
  const { currentFursona } = useUser();

  return (
    <main className="container flex min-h-full max-w-6xl items-center py-10 sm:py-16 md:min-h-[calc(100dvh-4rem)]">
      <Card
        variant="rounded"
        className="glass-panel relative w-full overflow-hidden rounded-4xl p-6 sm:p-10 lg:p-14"
      >
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-24 hidden size-72 rounded-full bg-primary/20 blur-3xl md:block"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-32 left-1/3 hidden size-80 rounded-full bg-fuchsia-500/10 blur-3xl md:block"
        />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.2fr_.8fr]">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
              <SparklesIcon className="size-3.5" />
              Your community, your space
            </div>
            <TypographyH1 className="max-w-2xl text-4xl sm:text-5xl lg:text-6xl">
              Welcome{currentFursona ? `, ${currentFursona.display_name}` : ""}
              <span className="text-primary">.</span>
            </TypographyH1>
            <TypographyP className="mt-5 max-w-xl text-text-muted sm:text-lg">
              Discover new fursonas, share what makes yours unique, and grow a
              circle that feels like home.
            </TypographyP>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {currentFursona && (
                <Button asChild size="lg" className="h-11 px-5">
                  <Link href={`/@${currentFursona.username}`}>
                    View my profile <ArrowRightIcon />
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="lg" className="h-11 px-5">
                <Link href="/settings">
                  <SettingsIcon /> Customize profile
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Card variant="rounded" className="glass-control rounded-2xl p-5">
              <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <SearchIcon />
              </div>
              <TypographyH2 className="font-display text-lg">
                Find your people
              </TypographyH2>
              <TypographyP className="mt-1 text-sm text-text-muted">
                Search the community by name or username.
              </TypographyP>
              <div className="mt-4">
                <Searchbar />
              </div>
            </Card>
            <Link
              href="/settings"
              className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              <Card variant="rounded" className="glass-control rounded-2xl p-5">
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <UsersIcon />
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <TypographyH2 className="font-display text-lg">
                      Make it yours
                    </TypographyH2>
                    <TypographyP className="mt-1 text-sm text-text-muted">
                      Polish your profile and preferences.
                    </TypographyP>
                  </div>
                  <ArrowRightIcon className="size-5 text-text-muted transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>
              </Card>
            </Link>
          </div>
        </div>
      </Card>
    </main>
  );
}
