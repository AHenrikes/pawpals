import { UserProvider } from "@/providers/UserProvider";
import { requireUser } from "@/lib/auth/requireUser";
import { AUTH_ROUTES } from "@/lib/constants/auth";
import { redirect } from "next/navigation";
import { QueryProvider } from "@/providers/QueryProvider";
import { AppPreferencesProvider } from "@/providers/AppPreferencesProvider";
import { PageTransitionProvider } from "@/components/transitions/PageTransitionProvider";
import { MessageDraftProvider } from "@/providers/MessageDraftProvider";
import { MessagePresenceProvider } from "@/providers/MessagePresenceProvider";
import { MessageRealtimeProvider } from "@/providers/MessageRealtimeProvider";
import { type Metadata } from "next";
import ThemeSyncController from "@/providers/ThemeSyncController";

export const metadata: Metadata = { title: "Dashboard" };

export default async function PrivateLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { account } = await requireUser();
  if (!account) redirect(AUTH_ROUTES.SIGN_IN);

  return (
    <AppPreferencesProvider>
      <PageTransitionProvider>
        <QueryProvider>
          <UserProvider>
            <ThemeSyncController />

            <MessageDraftProvider key={account.id}>
              <MessagePresenceProvider>
                <MessageRealtimeProvider>{children}</MessageRealtimeProvider>
              </MessagePresenceProvider>
            </MessageDraftProvider>
          </UserProvider>
        </QueryProvider>
      </PageTransitionProvider>
    </AppPreferencesProvider>
  );
}
