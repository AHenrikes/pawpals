import { isUuid } from "./pagination";

export function messageConversation(key: string) {
  const group = key.startsWith("g_");
  const id = group ? key.slice(2) : key;
  return isUuid(id) ? { p_id: id, p_group: group } : null;
}

export const messageReactions = ["👍", "❤️", "😂", "😮", "😢", "🎉"] as const;
export const inboxViews = ["all", "unread", "requests", "alerts"] as const;
