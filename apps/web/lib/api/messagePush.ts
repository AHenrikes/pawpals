import { createAdmin } from "@repo/supabase/admin";
import { sendNotification } from "web-push";

export function pushEndpoint(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      (url.hostname === "fcm.googleapis.com" ||
        url.hostname === "updates.push.services.mozilla.com" ||
        url.hostname === "web.push.apple.com" ||
        url.hostname.endsWith(".notify.windows.com"))
    )
      return url.href;
  } catch {
    /* Invalid subscription endpoint. */
  }
  return null;
}

export function pushConfiguration() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;
  if (
    !publicKey ||
    !privateKey ||
    !subject ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  )
    return null;
  return { publicKey, privateKey, subject };
}

type Job = {
  id: number;
  endpoint: string;
  p256dh: string;
  auth_key: string;
  actor: string;
  chat: string;
  kind: "invite" | "request" | "message";
};

export async function processMessagePush() {
  const vapidDetails = pushConfiguration();
  const db = vapidDetails && createAdmin()?.schema("social");
  if (!db || !vapidDetails) return { ok: true, enabled: false };
  const { data, error } = await db.rpc("claim_message_push_batch");
  if (error || !Array.isArray(data?.jobs)) {
    console.error("Could not claim message notifications", error?.code);
    return { ok: false, enabled: true };
  }
  const jobs: Job[] = data.jobs;
  const outcomes = await Promise.all(
    jobs.map(async (job) => {
      const endpoint = pushEndpoint(job.endpoint);
      let expired = !endpoint;
      if (endpoint) {
        const destination = new URLSearchParams({ as: job.actor });
        if (job.kind === "invite") destination.set("view", "requests");
        else destination.set("conversation", job.chat);
        try {
          await sendNotification(
            { endpoint, keys: { p256dh: job.p256dh, auth: job.auth_key } },
            JSON.stringify({
              body:
                job.kind === "invite"
                  ? "You have a group invitation."
                  : job.kind === "request"
                    ? "You have a message request."
                    : "You have a new message.",
              url: `/messages?${destination}`,
              tag: `message-${job.chat}`,
            }),
            { vapidDetails, TTL: 300, timeout: 5000 },
          );
        } catch (cause) {
          const status = (cause as { statusCode?: number }).statusCode;
          expired = status === 404 || status === 410;
          if (!expired) return "retry";
        }
      }
      const { error: completionError } = await db.rpc("complete_message_push", {
        p_id: job.id,
        p_remove_endpoint: expired,
      });
      if (completionError) {
        console.error(
          "Could not complete message notification",
          completionError.code,
        );
        return "error";
      }
      return expired ? "expired" : "delivered";
    }),
  );
  const result = {
    ok: !outcomes.includes("error"),
    enabled: true,
    delivered: outcomes.filter((outcome) => outcome === "delivered").length,
    expired: outcomes.filter((outcome) => outcome === "expired").length,
    retrying: outcomes.filter((outcome) => outcome === "retry").length,
    exhausted: Number(data.exhausted),
    oldestSeconds: Number(data.oldest_seconds),
  };
  if (result.exhausted || result.retrying || result.oldestSeconds > 300)
    console.warn("Message notifications need attention", result);
  return result;
}

export async function dispatchMessagePush() {
  await processMessagePush();
}
