"use client";

import { useAppPreferences } from "@/providers/AppPreferencesProvider";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { SidebarTrigger } from "@/providers/SidebarProvider";
import { AUTH_ROUTES } from "@/lib/constants/auth";
import { TypographyH1 } from "@repo/ui/typography";
import { Searchbar } from "@/components/modals/search/Searchbar";
import { cn } from "@repo/ui/lib/utils";
import { motion } from "framer-motion";
import { NotificationBell } from "./NotificationBell";
import { MaximizeIcon, MinimizeIcon } from "lucide-react";
import { toast } from "@repo/ui/sonner";
import { useCurrentPath } from "@/hooks/usePath";
import { useHeaderSearch } from "./HeaderSearchProvider";
import AvatarIcon from "../avatar-icons/AvatarIcon";
import HeaderSearchInput from "./HeaderSearchInput";
import { Button } from "@repo/ui/button";

function subscribeToFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

function isAppFullscreen() {
  return document.fullscreenElement === document.documentElement;
}

function getFullscreenState() {
  if (isAppFullscreen()) return "fullscreen";
  if (
    document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === "function"
  )
    return "available";
  return "unavailable";
}

export default function Header() {
  const pathname = useCurrentPath();
  const { query, setQuery } = useHeaderSearch();
  const [searchOpen, setSearchOpen] = useState(false);
  const { reduceMotion } = useAppPreferences();
  const fullscreenState = useSyncExternalStore(
    subscribeToFullscreen,
    getFullscreenState,
    () => "unavailable",
  );
  const fullscreen = fullscreenState === "fullscreen";
  const [fullscreenPending, setFullscreenPending] = useState(false);
  const fullscreenLabel = fullscreen ? "Exit fullscreen" : "Enter fullscreen";
  const FullscreenIcon = fullscreen ? MinimizeIcon : MaximizeIcon;

  async function toggleFullscreen() {
    if (fullscreenPending || getFullscreenState() === "unavailable") return;

    setFullscreenPending(true);
    try {
      if (isAppFullscreen()) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen({
          navigationUI: "hide",
        });
      }
    } catch {
      toast.error("Could not change fullscreen mode.");
    } finally {
      setFullscreenPending(false);
    }
  }

  return (
    <div className="sticky top-0 z-50 h-[calc(4rem+env(safe-area-inset-top,0px))] w-full shrink-0">
      <header
        className={cn(
          "absolute inset-0 w-full bg-background pt-[env(safe-area-inset-top,0px)] transition-colors",
          !searchOpen && "md:bg-background/65 md:backdrop-blur-2xl",
        )}
      >
        <div className="flex h-16 items-center justify-between gap-3 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] md:pl-[max(1rem,env(safe-area-inset-left,0px))] md:pr-[max(1rem,env(safe-area-inset-right,0px))]">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-1 items-center"
          >
            <SidebarTrigger className="hidden border-none md:inline-flex" />

            {fullscreenState !== "unavailable" && (
              <Button
                type="button"
                variant={"ghost"}
                size={"icon-sm"}
                onClick={toggleFullscreen}
                aria-label={fullscreenLabel}
                aria-disabled={fullscreenPending}
                title={fullscreenLabel}
                className={cn(
                  "size-11 shrink-0 rounded-full",
                  !fullscreen && "md:hidden",
                )}
              >
                <FullscreenIcon aria-hidden="true" className="size-5" />
              </Button>
            )}

            <Link href={AUTH_ROUTES.HOME} className="hidden md:block">
              <TypographyH1 className="text-lg md:text-2xl">
                PAWPALS
              </TypographyH1>
            </Link>
          </motion.div>

          <div className="flex items-center gap-2">
            {pathname === "/messages" ? (
              <>
                <div className="hidden md:block">
                  <Searchbar onOpenChange={setSearchOpen} />
                </div>

                <HeaderSearchInput
                  value={query}
                  onChange={(value) => setQuery(value.slice(0, 100))}
                  placeholder="Find chats"
                />
              </>
            ) : (
              <Searchbar onOpenChange={setSearchOpen} />
            )}

            <NotificationBell />

            <div className="rounded-full ring-2 ring-white/10 transition hover:ring-primary/50">
              <AvatarIcon />
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}
