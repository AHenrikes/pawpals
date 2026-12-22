import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/api-client";

export type MessagePreferences = {
  direct_messages: "requests" | "mutuals" | "off";
  group_invitations: boolean;
  alerts: "all" | "requests" | "off";
  enter_to_send: boolean;
  show_previews: boolean;
};

export function useMessagePreferences(actor?: string) {
  return useQuery({
    queryKey: ["message-preferences", actor],
    enabled: Boolean(actor),
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      api.get<MessagePreferences>("/api/social/messages/preferences", {
        signal,
      }),
  });
}
