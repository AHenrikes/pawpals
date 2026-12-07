"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useSupabaseClient } from "@/hooks/useSupabaseClient";
import { useUser } from "@/providers/UserProvider";

type Presence = {
  actor: string | null;
  connected: boolean;
  onlineIds: ReadonlySet<string>;
};
const PresenceContext = createContext<Presence>({
  actor: null,
  connected: false,
  onlineIds: new Set(),
});

export function MessagePresenceProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { currentFursona } = useUser();
  const supabase = useSupabaseClient();
  const actor = currentFursona?.id ?? null;
  const [presence, setPresence] = useState<Presence>({
    actor: null,
    connected: false,
    onlineIds: new Set(),
  });

  useEffect(() => {
    if (!actor) return;
    let active = true;
    let pending = false;
    let generation = 0;

    const sync = async () => {
      if (pending && !document.hidden) return;
      const request = ++generation;
      pending = true;
      const online = !document.hidden;

      try {
        const { data, error } = await supabase
          .schema("social")
          .rpc("sync_member_presence", {
            p_actor: actor,
            p_online: online,
          });
        if (active && request === generation)
          setPresence({
            actor,
            connected: !error && online,
            onlineIds: new Set(!error && Array.isArray(data) ? data : []),
          });
      } catch {
        if (active && request === generation)
          setPresence({ actor, connected: false, onlineIds: new Set() });
      } finally {
        pending = false;
      }
    };

    const onVisibility = () => {
      void sync();
    };
    void sync();

    const timer = window.setInterval(() => {
      if (!document.hidden) void sync();
    }, 60000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      // Best effort; the server expires an abandoned heartbeat after 150 seconds.
      void supabase
        .schema("social")
        .rpc("sync_member_presence", { p_actor: actor, p_online: false })
        .then(() => {});
    };
  }, [actor, supabase]);

  return (
    <PresenceContext.Provider
      value={
        presence.actor === actor
          ? presence
          : {
              actor,
              connected: false,
              onlineIds: new Set(),
            }
      }
    >
      {children}
    </PresenceContext.Provider>
  );
}

export function useMessagePresence(
  peerId: string,
): "online" | "offline" | "unknown" {
  const { currentFursona } = useUser();
  const { actor, connected, onlineIds } = useContext(PresenceContext);
  // Only mutual followers have presence visibility; absence is not proof of offline.
  if (!connected || actor !== currentFursona?.id || !peerId) return "unknown";
  return onlineIds.has(peerId) ? "online" : "unknown";
}
