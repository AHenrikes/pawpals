import type { Metadata } from "next";
import SettingsPage from "@/components/pages/settings/SettingsPage";
import ReturnHeader from "@/components/navigations/ReturnHeader";

export const metadata: Metadata = { title: "Settings · Pawpals" };

export default function Settings() {
  return (
    <>
      <ReturnHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex h-full flex-col overflow-hidden bg-background pt-16 md:h-dvh md:flex-row"
      >
        <SettingsPage mobileNavigation />
      </main>
    </>
  );
}
