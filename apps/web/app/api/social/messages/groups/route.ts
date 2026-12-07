import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import type { NextRequest } from "next/server";

const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const POST = withUser(
  async ({ supabase, account }, request: NextRequest) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const body = await request.json().catch(() => ({}));
    if (
      !isUuid(actor) ||
      typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.trim().length > 80 ||
      !Array.isArray(body.peerIds) ||
      body.peerIds.length < 2 ||
      body.peerIds.length > 20 ||
      !body.peerIds.every(isUuid) ||
      new Set(body.peerIds).size !== body.peerIds.length
    )
      return badRequest(
        "Choose a group name and at least two distinct members.",
      );
    const { data, error } = await supabase
      .schema("social")
      .rpc("create_message_group", {
        p_actor: actor,
        p_name: body.name,
        p_peers: body.peerIds,
      });
    if (error?.code === "42501")
      return badRequest("Group members must be mutuals.");
    if (error) return serverError(error.message);
    return okNoStore({ id: `g_${data}` });
  },
);
