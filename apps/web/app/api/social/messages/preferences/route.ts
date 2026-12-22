import { withUser } from "@/lib/auth/withUser";
import {
  badRequest,
  forbidden,
  okNoStore,
  serverError,
} from "@/lib/api/responses";
import { isUuid } from "@/lib/api/pagination";

export const GET = withUser(async ({ supabase, account }, request: Request) => {
  const actor =
    request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
  if (!isUuid(actor)) return badRequest("Choose a fursona first.");
  const { data, error } = await supabase
    .schema("social")
    .rpc("message_preferences", { p_actor: actor });
  if (error?.code === "42501") return forbidden();
  return error ? serverError(error.message) : okNoStore(data);
});

export const PATCH = withUser(
  async ({ supabase, account }, request: Request) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const body = await request.json().catch(() => null);
    if (
      !isUuid(actor) ||
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    )
      return badRequest("Invalid preferences.");
    const {
      direct_messages,
      group_invitations,
      alerts,
      enter_to_send,
      show_previews,
    } = body;
    if (
      (direct_messages !== undefined &&
        !["requests", "mutuals", "off"].includes(direct_messages)) ||
      (alerts !== undefined && !["all", "requests", "off"].includes(alerts)) ||
      [group_invitations, enter_to_send, show_previews].some(
        (value) => value !== undefined && typeof value !== "boolean",
      )
    )
      return badRequest("Invalid preferences.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("message_preferences", {
        p_actor: actor,
        p_changes: {
          direct_messages,
          group_invitations,
          alerts,
          enter_to_send,
          show_previews,
        },
      });
    if (error?.code === "42501") return forbidden();
    return error ? serverError(error.message) : okNoStore(data);
  },
);
