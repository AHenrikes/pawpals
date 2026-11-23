"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useSupabaseClient } from "@/hooks/useSupabaseClient";
import { useUser } from "@/providers/UserProvider";

type PresenceContextValue = {
  connected: boolean;
  onlineIds: ReadonlySet<string>;
};

const PresenceContext = createContext<PresenceContextValue>({
  connected: false,
  onlineIds: new Set(),
});

export function MessagePresenceProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { currentFursona } = useUser();
  const supabase = useSupabaseClient();
  const fursonaId = currentFursona?.id;
  const [presence, setPresence] = useState<PresenceContextValue>({
    connected: false,
    onlineIds: new Set(),
  });

  useEffect(() => {
    if (!fursonaId) return;

    let active = true;
    const channel = supabase.channel("presence:online", {
      config: { private: true, presence: { key: fursonaId } },
    });

    const sync = () => {
      if (!active) return;
      setPresence({
        connected: true,
        onlineIds: new Set(Object.keys(channel.presenceState())),
      });
    };

    const syncVisibility = () => {
      if (document.hidden) {
        void channel.untrack();
      } else {
        void channel.track({ fursona_id: fursonaId });
      }
    };

    channel
      .on("presence", { event: "sync" }, sync)
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          syncVisibility();
        } else {
          setPresence({ connected: false, onlineIds: new Set() });
        }
      });

    document.addEventListener("visibilitychange", syncVisibility);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", syncVisibility);
      void supabase.removeChannel(channel);
      setPresence({ connected: false, onlineIds: new Set() });
    };
  }, [fursonaId, supabase]);

  const value = useMemo(() => presence, [presence]);
  return (
    <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
  );
}

export function useMessagePresence(peerId: string): "online" | "offline" | "unknown" {
  const { connected, onlineIds } = useContext(PresenceContext);
  if (!connected) return "unknown";
  return onlineIds.has(peerId) ? "online" : "offline";
}
