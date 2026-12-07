import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { isUuid } from "@/lib/api/pagination";
import type { NextRequest } from "next/server";

export const GET = withUser(
  async (
    { supabase, account },
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    const { id } = await params;
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const after = request.nextUrl.searchParams.get("after");

    if (!isUuid(actor) || !isUuid(id) || (after !== null && !isUuid(after)))
      return badRequest("Invalid mutual friends query");

    const { data, error } = await supabase
      .schema("social")
      .rpc("mutual_friends_page", {
        p_actor: actor,
        p_peer: id,
        p_after: after,
      });

    if (error) return serverError("Unable to load mutual friends");
    return okNoStore(data);
  },
);
