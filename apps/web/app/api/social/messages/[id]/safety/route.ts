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
    const group = id.startsWith("g_");
    const conversation = group ? id.slice(2) : id;
    if (!isUuid(actor) || !isUuid(conversation))
      return badRequest("Invalid conversation.");

    const body = (await request.json().catch(() => null)) ?? {};
    const social = supabase.schema("social");
    let error;

    if (
      body.action === "block" &&
      !group &&
      typeof body.blocked === "boolean"
    ) {
      ({ error } = await social.rpc("set_direct_message_block", {
        p_actor: actor,
        p_conversation: conversation,
        p_blocked: body.blocked,
      }));
    } else if (
      body.action === "report" &&
      typeof body.details === "string" &&
      body.details.trim() &&
      body.details.trim().length <= 500
    ) {
      ({ error } = await social.rpc("report_message_conversation", {
        p_actor: actor,
        p_id: conversation,
        p_group: group,
        p_details: body.details.trim(),
      }));
    } else {
      return badRequest("Invalid chat action.");
    }

    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error) return serverError("Could not save chat safety action.");
    return okNoStore({ ok: true });
  },
);
