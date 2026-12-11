import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { NextResponse } from "next/server";
import { parseCursor } from "@/lib/api/pagination";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ id: string }> };
const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const DELETE = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    if (!isUuid(actor) || !(isUuid(id) || isUuid(groupId)))
      return badRequest("Invalid conversation.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("clear_message_history", {
        p_actor: actor,
        p_id: groupId ?? id,
        p_group: Boolean(groupId),
      });
    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error?.code === "PGRST202" || error?.code === "42883")
      return NextResponse.json(
        {
          error:
            "Clear chat requires the latest database update. Your messages have not been changed.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    if (error) return serverError("Could not clear conversation history.");
    return okNoStore(data);
  },
);

export const GET = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    if (!isUuid(actor) || !(isUuid(id) || isUuid(groupId)))
      return badRequest("Invalid conversation.");
    const cursor = parseCursor(request.nextUrl.searchParams);
    if (!cursor) return badRequest("Invalid message cursor.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("message_history_page", {
        p_actor: actor,
        p_id: groupId ?? id,
        p_group: Boolean(groupId),
        ...cursor,
      });
    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error) return serverError(error.message);
    return okNoStore(data);
  },
);

export const POST = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    if (
      !isUuid(actor) ||
      !(isUuid(id) || isUuid(groupId)) ||
      typeof body.body !== "string" ||
      !body.body.trim() ||
      body.body.trim().length > 4000
    )
      return badRequest("Message must be 1 to 4000 characters.");
    const { data, error } = await supabase
      .schema("social")
      .rpc(
        groupId ? "send_message_group_message" : "send_direct_message",
        groupId
          ? { p_actor: actor, p_group: groupId, p_body: body.body }
          : { p_actor: actor, p_conversation: id, p_body: body.body },
      );
    if (error?.code === "42501")
      return badRequest("Conversation unavailable or request pending.");
    if (error?.code === "PT429")
      return NextResponse.json(
        { error: "Too many messages. Try again in a minute." },
        {
          status: 429,
          headers: { "Retry-After": "60", "Cache-Control": "no-store" },
        },
      );
    if (error) return serverError(error.message);
    return okNoStore({ message: data });
  },
);

export const PATCH = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    if (!isUuid(actor) || !(isUuid(id) || isUuid(groupId)))
      return badRequest("Invalid conversation.");
    const { error } = await supabase
      .schema("social")
      .rpc(
        groupId ? "mark_message_group_read" : "mark_conversation_read",
        groupId
          ? { p_actor: actor, p_group: groupId }
          : { p_actor: actor, p_conversation: id },
      );
    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);
