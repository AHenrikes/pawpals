import { UserProvider } from "@/providers/UserProvider";
import { requireUser } from "@/lib/auth/requireUser";
import { AUTH_ROUTES } from "@/lib/constants/auth";
import { redirect } from "next/navigation";
import { QueryProvider } from "@/providers/QueryProvider";
import { AppPreferencesProvider } from "@/providers/AppPreferencesProvider";
import { PageTransitionProvider } from "@/components/transitions/PageTransitionProvider";
import { MessagePresenceProvider } from "@/providers/MessagePresenceProvider";
import { type Metadata } from "next";
import MobileBottomNav from "@/components/navigations/MobileBottomNav";
import ThemeSyncController from "@/providers/ThemeSyncController";

export const metadata: Metadata = { title: "Dashboard" };

export default async function PrivateLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { account } = await requireUser();
  if (!account) redirect(AUTH_ROUTES.SIGN_IN);

  return (
    <AppPreferencesProvider>
      {/* <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-100 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:text-foreground"
      >
        Skip to content
      </a> */}

      <PageTransitionProvider>
        <QueryProvider>
          <UserProvider>
            <ThemeSyncController />

            <MessagePresenceProvider>
              {/* <div className="flex h-dvh min-h-0 flex-col md:h-auto md:min-h-dvh"> */}
                {/* <div className="min-h-0 flex-1 overflow-y-auto md:overflow-visible"> */}
                  {children}
                {/* </div> */}
                <MobileBottomNav />
              {/* </div> */}
            </MessagePresenceProvider>
          </UserProvider>
        </QueryProvider>
      </PageTransitionProvider>
    </AppPreferencesProvider>
  );
}
