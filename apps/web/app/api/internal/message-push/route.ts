import { timingSafeEqual } from "node:crypto";
import { processMessagePush } from "@/lib/api/messagePush";
import { createAdmin } from "@repo/supabase/admin";
import { okNoStore, serverError, unauthorized } from "@/lib/api/responses";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return unauthorized();
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return unauthorized();
  const admin = createAdmin();
  if (!admin)
    return serverError(
      "Message maintenance is missing its Storage credentials",
    );

  const [push, orphaned] = await Promise.allSettled([
    processMessagePush(),
    admin.schema("social").rpc("orphaned_conversation_media"),
  ]);
  if (orphaned.status === "rejected" || orphaned.value.error)
    return serverError("Could not find expired conversation media");

  const paths = orphaned.value.data;
  if (Array.isArray(paths) && paths.length) {
    const { error } = await admin.storage
      .from("conversation-media")
      .remove(paths);
    if (error)
      return serverError("Could not remove expired conversation media");
  }

  if (push.status === "rejected" || !push.value.ok)
    return serverError("Could not process message notification batch");
  return okNoStore({
    ok: true,
    push: push.value,
    mediaRemoved: paths?.length ?? 0,
  });
}
