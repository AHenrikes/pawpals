import { api } from "@/lib/api/api-client";
import { readStorage, writeStorage } from "./safeStorage";

const worker = "/message-push.js";
const preference = "pawpals:push-fursona";

export function supportsMessagePush() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function activePushFursona() {
  if (!supportsMessagePush() || Notification.permission !== "granted")
    return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? readStorage(preference) : null;
}

export async function prepareBrowserMessagePush() {
  if (supportsMessagePush()) await navigator.serviceWorker.register(worker);
}

export async function enableBrowserMessagePush(
  actor: string,
  publicKey: string,
) {
  if (Notification.permission === "denied")
    throw new Error("Allow notifications in your browser to use this setting.");
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    }));
  const active = api.getActingFursona();
  if (active && active !== actor)
    throw new Error(
      "Your active fursona changed. Try again from Messages settings.",
    );
  await api.post("/api/social/messages/push", subscription.toJSON());
  writeStorage(preference, actor);
}

export async function disableBrowserMessagePush({ locally = false } = {}) {
  if (!supportsMessagePush()) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (subscription) {
    if (!locally)
      await api.post("/api/social/messages/push", {
        endpoint: subscription.endpoint,
        remove: true,
      });
    await subscription.unsubscribe();
  }
  writeStorage(preference, null);
}
