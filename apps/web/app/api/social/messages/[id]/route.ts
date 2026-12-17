import { withUser } from "@/lib/auth/withUser";
import { badRequest, okNoStore, serverError } from "@/lib/api/responses";
import { NextResponse } from "next/server";
import { isUuid, parseCursor } from "@/lib/api/pagination";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ id: string }> };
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
    const search = request.nextUrl.searchParams;
    const cursor = parseCursor(search);
    const after = parseCursor(search, false, "after");
    if (!cursor || !after || (cursor.p_before_id && after.p_before_id))
      return badRequest("Invalid message cursor.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("message_thread_page", {
        p_actor: actor,
        p_id: groupId ?? id,
        p_group: Boolean(groupId),
        ...cursor,
        p_after_at: after.p_before_at,
        p_after_id: after.p_before_id,
      });
    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error) return serverError(error.message);
    if (!data?.conversation) return badRequest("Conversation unavailable.");
    if (groupId && Array.isArray(data.messages)) {
      const { data: groupInfo, error: groupInfoError } = await supabase
        .schema("social")
        .rpc("message_group_info", {
          p_actor: actor,
          p_group: groupId,
        });
      if (!groupInfoError && groupInfo) {
        const avatars = new Map(
          (groupInfo.members ?? []).map(
            (member: { id: string; avatarUrl?: string | null }) => [
              member.id,
              member.avatarUrl ?? null,
            ],
          ),
        );
        data.messages = data.messages.map(
          (message: { sender_fursona_id: string }) => ({
            ...message,
            sender_avatar_url: avatars.get(message.sender_fursona_id) ?? null,
          }),
        );
      }
    }
    return okNoStore(data);
  },
);

export const POST = withUser(
  async ({ supabase, account }, request: NextRequest, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) ?? {};
    const groupId = id.startsWith("g_") ? id.slice(2) : null;
    if (
      !isUuid(actor) ||
      !(isUuid(id) || isUuid(groupId)) ||
      (body.clientId !== undefined && !isUuid(body.clientId)) ||
      (body.replyTo !== undefined && !isUuid(body.replyTo)) ||
      typeof body.body !== "string" ||
      !body.body.trim() ||
      body.body.trim().length > 4000
    )
      return badRequest("Message must be 1 to 4000 characters.");
    if (body.replyTo) {
      const { error: targetError } = await supabase
        .schema("social")
        .rpc("message_action", {
          p_actor: actor,
          p_id: groupId ?? id,
          p_group: Boolean(groupId),
          p_message: body.replyTo,
          p_action: "validate_reply",
          p_body: null,
          p_reply: null,
        });
      if (targetError?.code === "42501")
        return badRequest(
          "Reply unavailable or cannot reply to your own message.",
        );
      if (targetError) return serverError(targetError.message);
    }
    const { data, error } = await supabase.schema("social").rpc(
      groupId ? "send_message_group_message" : "send_direct_message",
      groupId
        ? {
            p_actor: actor,
            p_group: groupId,
            p_body: body.body,
            p_client_message_id: body.clientId ?? null,
          }
        : {
            p_actor: actor,
            p_conversation: id,
            p_body: body.body,
            p_client_message_id: body.clientId ?? null,
          },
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
    if (body.replyTo) {
      const { error: replyError } = await supabase
        .schema("social")
        .rpc("message_action", {
          p_actor: actor,
          p_id: groupId ?? id,
          p_group: Boolean(groupId),
          p_message: data.id,
          p_action: "reply",
          p_body: null,
          p_reply: body.replyTo,
        });
      if (replyError)
        return serverError("Message sent, but reply could not be linked.");
    }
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
    const body = (await request.json().catch(() => null)) ?? {};
    if (!isUuid(body.messageId))
      return badRequest("Invalid message to mark read.");
    const { error } = await supabase
      .schema("social")
      .rpc("acknowledge_message", {
        p_actor: actor,
        p_id: groupId ?? id,
        p_group: Boolean(groupId),
        p_message: body.messageId,
      });
    if (error?.code === "42501") return badRequest("Conversation unavailable.");
    if (error) return serverError(error.message);
    return okNoStore({ ok: true });
  },
);
