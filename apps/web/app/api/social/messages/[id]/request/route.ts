import { isUuid } from "@/lib/api/pagination";
import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ id: string }> };
export const POST = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) ?? {};
    if (!isUuid(actor) || !isUuid(id) || typeof body.accept !== "boolean")
      return badRequest("Invalid request.");
    const { error } = await supabase
      .schema("social")
      .rpc("respond_message_request", {
        p_actor: actor,
        p_conversation: id,
        p_accept: body.accept,
      });
    if (error?.code === "42501") return badRequest("Request unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);
