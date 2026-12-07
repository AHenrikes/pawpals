import { SidebarInset, SidebarProvider } from "@/providers/SidebarProvider";
import { HeaderSearchProvider } from "@/components/navigations/HeaderSearchProvider";
import { type Metadata } from "next";
import Header from "@/components/navigations/Header";
import MainNav from "@/components/navigations/Aside";

export const metadata: Metadata = { title: "Dashboard" };

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <HeaderSearchProvider>
      <SidebarProvider id="AppLayout" className="flex h-[calc(100svh-4rem)] min-h-0 flex-col md:h-auto">
        <Header />

        <SidebarInset className="min-h-0 min-w-0">
          <MainNav />
          {children}
        </SidebarInset>
      </SidebarProvider>
    </HeaderSearchProvider>
  );
}
