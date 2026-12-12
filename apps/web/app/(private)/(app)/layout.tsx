import { SidebarInset, SidebarProvider } from "@/providers/SidebarProvider";
import { HeaderSearchProvider } from "@/components/navigations/HeaderSearchProvider";
import { type Metadata, type Viewport } from "next";
import Header from "@/components/navigations/Header";
import MainNav from "@/components/navigations/Aside";
import MobileBottomNav from "@/components/navigations/MobileBottomNav";

export const metadata: Metadata = { title: "Dashboard" };
export const viewport: Viewport = { viewportFit: "cover" };

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <HeaderSearchProvider>
      <SidebarProvider
        id="AppLayout"
        className="h-screen min-h-0 flex-col max-md:supports-[height:100dvh]:h-dvh md:h-auto"
      >
        <Header />

        <SidebarInset className="min-h-0 min-w-0 pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] max-md:items-start max-md:overflow-y-auto">
          <MainNav />
          {children}
        </SidebarInset>

        <MobileBottomNav />
      </SidebarProvider>
    </HeaderSearchProvider>
  );
}
