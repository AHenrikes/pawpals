import { ReturnHeaderProvider } from "@/components/navigations/ReturnHeaderProvider";
import { HeaderSearchProvider } from "@/components/navigations/HeaderSearchProvider";
import { type Metadata } from "next";
import MobileBottomNav from "@/components/navigations/MobileBottomNav";

export const metadata: Metadata = { title: "Dashboard" };

export default function ReturnLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <HeaderSearchProvider>
      <ReturnHeaderProvider>{children}</ReturnHeaderProvider>
      <MobileBottomNav />
    </HeaderSearchProvider>
  );
}
