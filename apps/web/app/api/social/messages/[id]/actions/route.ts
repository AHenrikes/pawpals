import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { isUuid } from "@/lib/api/pagination";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ id: string }> };
export const POST = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    const body = await request.json().catch(() => null);
    if (
      !isUuid(actor) ||
      !(isUuid(id) || isUuid(groupId)) ||
      !isUuid(body?.messageId) ||
      !["edit", "delete", "pin", "unpin"].includes(body?.action) ||
      (body.action === "edit" &&
        (typeof body.body !== "string" ||
          !body.body.trim() ||
          body.body.trim().length > 4000))
    )
      return badRequest("Invalid message action.");
    const { error } = await supabase.schema("social").rpc("message_action", {
      p_actor: actor,
      p_id: groupId ?? id,
      p_group: Boolean(groupId),
      p_message: body.messageId,
      p_action: body.action,
      p_body: body.action === "edit" ? body.body : null,
      p_reply: null,
    });
    if (error?.code === "42501") return badRequest(error.message);
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);
