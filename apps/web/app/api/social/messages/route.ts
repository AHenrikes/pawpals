import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { isUuid, parseCursor } from "@/lib/api/pagination";
import { inboxViews } from "@/lib/api/messageRoute";
import type { NextRequest } from "next/server";

export const GET = withUser(
  async ({ supabase, account }, request: NextRequest) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    if (!isUuid(actor)) return badRequest("Select a fursona first.");
    const cursor = parseCursor(request.nextUrl.searchParams, true);
    if (!cursor) return badRequest("Invalid conversation cursor.");
    const params = request.nextUrl.searchParams;
    const view = inboxViews.find(
      (item) => item === (params.get("view") ?? "all"),
    );
    const beforePinned = params.get("beforePinned");
    if (!view || (beforePinned !== null && !["0", "1"].includes(beforePinned)))
      return badRequest("Invalid inbox filter.");
    const search = params.get("q")?.trim() ?? "";
    if (search.length > 100)
      return badRequest("Search must be 100 characters or fewer.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("conversation_page", {
        p_actor: actor,
        ...cursor,
        p_search: search,
        p_only: null,
        p_view: view,
        p_before_pinned: beforePinned === "1",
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
