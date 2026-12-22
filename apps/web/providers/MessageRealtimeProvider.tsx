"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSupabaseClient } from "@/hooks/useSupabaseClient";
import { useUser } from "@/providers/UserProvider";

type Refresh = { chat?: string; reconcile: boolean };
type Listener = (refresh: Refresh) => void;
const MessageRealtimeContext = createContext<{
  connected: boolean;
  subscribe: (listener: Listener) => () => void;
}>({
  connected: false,
  subscribe: () => () => {},
});

export function MessageRealtimeProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { currentFursona } = useUser();
  const actor = currentFursona?.id;
  const supabase = useSupabaseClient();
  const [connectedActor, setConnectedActor] = useState<string>();
  const listeners = useRef(new Set<Listener>());
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!actor) return;
    let active = true;
    const channel = supabase
      .channel(`pawpals-messages:${actor}`, { config: { private: true } })
      .on("broadcast", { event: "refresh" }, ({ payload }) => {
        if (!active || document.hidden) return;
        const refresh = {
          chat: typeof payload?.chat === "string" ? payload.chat : undefined,
          reconcile: payload?.reconcile === true,
        };
        listeners.current.forEach((listener) => listener(refresh));
      })
      .subscribe((status) => {
        if (active)
          setConnectedActor(status === "SUBSCRIBED" ? actor : undefined);
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [actor, supabase]);

  const contextValue = useMemo(
    () => ({
      connected: Boolean(actor && actor === connectedActor),
      subscribe,
    }),
    [actor, connectedActor, subscribe],
  );

  return (
    <MessageRealtimeContext.Provider value={contextValue}>
      {children}
    </MessageRealtimeContext.Provider>
  );
}

export function useMessageRealtime() {
  return useContext(MessageRealtimeContext);
}
