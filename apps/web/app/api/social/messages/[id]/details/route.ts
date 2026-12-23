import { withUser } from "@/lib/auth/withUser";
import {
  badRequest,
  forbidden,
  okNoStore,
  serverError,
} from "@/lib/api/responses";
import { isUuid, parseCursor } from "@/lib/api/pagination";
import { messageConversation, messageReactions } from "@/lib/api/messageRoute";

import { after } from "next/server";
import { dispatchMessagePush } from "@/lib/api/messagePush";

type Context = { params: Promise<{ id: string }> };

export const GET = withUser(
  async ({ supabase, account }, request: Request, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const chat = messageConversation((await context.params).id);
    const params = new URL(request.url).searchParams;
    const mode = params.get("mode");
    const query = params.get("q")?.trim();
    const message = params.get("message");
    const cursor = parseCursor(params);
    if (
      !isUuid(actor) ||
      !chat ||
      !mode ||
      !["pins", "search", "image", "voice", "video", "context"].includes(
        mode,
      ) ||
      !cursor ||
      (mode === "search" &&
        (!query || query.length < 2 || query.length > 100)) ||
      (mode === "context" && !isUuid(message))
    )
      return badRequest("Invalid message search.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("find_conversation_messages", {
        p_actor: actor,
        ...chat,
        ...cursor,
        p_mode: mode,
        p_query: query ?? null,
        p_message: message,
      });
    if (error?.code === "42501")
      return forbidden("Message or conversation unavailable.");
    return error ? serverError(error.message) : okNoStore(data);
  },
);

export const POST = withUser(
  async ({ supabase, account }, request: Request, context: Context) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const chat = messageConversation((await context.params).id);
    const body = await request.json().catch(() => null);
    if (!isUuid(actor) || !chat || !body)
      return badRequest("Invalid chat action.");
    const db = supabase.schema("social");
    const scope = { p_actor: actor, ...chat };
    let result;
    switch (body.action) {
      case "settings": {
        const { muted, pinned, marked_unread } = body;
        if (
          [muted, pinned, marked_unread].some(
            (value) => value !== undefined && typeof value !== "boolean",
          )
        )
          return badRequest("Invalid chat settings.");
        result = await db.rpc("set_message_chat_preferences", {
          ...scope,
          p_changes: { muted, pinned, marked_unread },
        });
        break;
      }
      case "reaction":
        if (
          !isUuid(body.messageId) ||
          !messageReactions.includes(body.emoji) ||
          typeof body.active !== "boolean"
        )
          return badRequest("Invalid reaction.");
        result = await db.rpc("set_message_reaction", {
          ...scope,
          p_message: body.messageId,
          p_emoji: body.emoji,
          p_active: body.active,
        });
        break;
      case "report":
        if (
          !isUuid(body.messageId) ||
          typeof body.details !== "string" ||
          !body.details.trim() ||
          body.details.length > 500
        )
          return badRequest(
            "Describe what happened in 500 characters or fewer.",
          );
        result = await db.rpc("report_specific_message", {
          ...scope,
          p_message: body.messageId,
          p_details: body.details,
        });
        break;
      case "invite":
      case "remove":
        if (!chat.p_group || !isUuid(body.peerId))
          return badRequest("Invalid group member.");
        result = await db.rpc("manage_message_group_member", {
          p_actor: actor,
          p_group: chat.p_id,
          p_peer: body.peerId,
          p_remove: body.action === "remove",
        });
        break;
      case "cancel-invite":
        if (!chat.p_group || !isUuid(body.peerId))
          return badRequest("Invalid invitation.");
        result = await db.rpc("cancel_message_group_invitation", {
          p_actor: actor,
          p_group: chat.p_id,
          p_peer: body.peerId,
        });
        break;
      case "answer":
        if (!chat.p_group || typeof body.accept !== "boolean")
          return badRequest("Invalid invitation.");
        result = await db.rpc("respond_message_group_invitation", {
          p_actor: actor,
          p_group: chat.p_id,
          p_accept: body.accept,
        });
        break;
      default:
        return badRequest("Unknown chat action.");
    }
    if (result.error?.code === "42501")
      return forbidden("This action is unavailable.");
    if (result.error?.code === "22023") return badRequest(result.error.message);
    if (result.error) return serverError(result.error.message);
    if (body.action === "invite") after(dispatchMessagePush);
    return okNoStore({ result: result.data });
  },
);
