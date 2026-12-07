"use client";

import { useCallback, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppPreferences } from "@/providers/AppPreferencesProvider";

type NavigateOptions = {
  replace?: boolean;
  scroll?: boolean;
  transition?: boolean;
};

// Keep navigation native: no click interception, synthetic history, masks, or
// animation delays. The destination can paint and receive focus immediately.
export function PageTransitionProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const { reduceMotion } = useAppPreferences();
  useEffect(() => {
    if (reduceMotion) return;
    const main = document.querySelector("main");
    const animation = main?.animate?.([{ opacity: 0.85 }, { opacity: 1 }], {
      duration: 120,
      easing: "ease-out",
    });
    return () => animation?.cancel();
  }, [pathname, reduceMotion]);
  return children;
}

export function usePageTransition() {
  const router = useRouter();

  const navigate = useCallback(
    (href: string, options?: NavigateOptions) => {
      const url = new URL(href, window.location.href);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      if (url.origin !== window.location.origin) {
        window.location.assign(url.href);
        return;
      }
      const target = url.pathname + url.search + url.hash;
      if (options?.replace) router.replace(target, { scroll: options.scroll });
      else router.push(target, { scroll: options?.scroll });
    },
    [router],
  );

  const back = useCallback(() => router.back(), [router]);
  return { navigate, back };
}
