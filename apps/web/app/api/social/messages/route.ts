import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { isUuid, parseCursor } from "@/lib/api/pagination";
import type { NextRequest } from "next/server";

export const GET = withUser(
  async ({ supabase, account }, request: NextRequest) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    if (!isUuid(actor)) return badRequest("Select a fursona first.");
    const cursor = parseCursor(request.nextUrl.searchParams, true);
    if (!cursor) return badRequest("Invalid conversation cursor.");
    const search = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    if (search.length > 100)
      return badRequest("Search must be 100 characters or fewer.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("conversation_page", {
        p_actor: actor,
        ...cursor,
        p_search: search,
        p_only: null,
      });
    if (error) return serverError(error.message);
    return okNoStore(data);
  },
);

export const POST = withUser(
  async ({ supabase, account }, request: NextRequest) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const body = (await request.json().catch(() => null)) ?? {};
    if (!isUuid(actor) || !isUuid(body.peerId))
      return badRequest("Invalid fursona.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("open_conversation", {
        p_actor: actor,
        p_peer: body.peerId,
      });
    if (error?.code === "42501") return badRequest("Recipient unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ id: data });
  },
);
