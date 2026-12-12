import { isUuid } from "@/lib/api/pagination";
import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ id: string }> };
const groupIdFromParam = (value: string) => {
  const groupId = value.startsWith("g_") ? value.slice(2) : value;
  return isUuid(groupId) ? groupId : null;
};

export const GET = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const groupId = groupIdFromParam((await context.params).id);
    if (!isUuid(actor) || !groupId) return badRequest("Invalid group.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("message_group_info", {
        p_actor: actor,
        p_group: groupId,
      });
    if (error?.code === "42501") return badRequest("Group unavailable.");
    if (error) return serverError(error.message);
    return okNoStore(data);
  },
);

export const PATCH = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const groupId = groupIdFromParam((await context.params).id);
    const body = (await request.json().catch(() => null)) ?? {};
    if (
      !isUuid(actor) ||
      !groupId ||
      typeof body.name !== "string" ||
      !body.name.trim() ||
      body.name.trim().length > 80
    ) {
      return badRequest("Group name must be 1 to 80 characters.");
    }
    const { error } = await supabase
      .schema("social")
      .rpc("update_message_group", {
        p_actor: actor,
        p_group: groupId,
        p_name: body.name,
      });
    if (error?.code === "42501")
      return badRequest("Only the group owner can edit this group.");
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);

export const POST = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const groupId = groupIdFromParam((await context.params).id);
    const body = (await request.json().catch(() => null)) ?? {};
    if (!isUuid(actor) || !groupId || typeof body.muted !== "boolean")
      return badRequest("Invalid notification setting.");
    const { error } = await supabase
      .schema("social")
      .rpc("set_message_group_muted", {
        p_actor: actor,
        p_group: groupId,
        p_muted: body.muted,
      });
    if (error?.code === "42501") return badRequest("Group unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ muted: body.muted });
  },
);

export const DELETE = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const groupId = groupIdFromParam((await context.params).id);
    if (!isUuid(actor) || !groupId) return badRequest("Invalid group.");
    const { error } = await supabase
      .schema("social")
      .rpc("leave_message_group", {
        p_actor: actor,
        p_group: groupId,
      });
    if (error?.code === "42501") return badRequest("Group unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);
