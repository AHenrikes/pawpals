import { withUser } from "@/lib/auth/withUser";
import {
  badRequest,
  forbidden,
  okNoStore,
  serverError,
} from "@/lib/api/responses";
import { isUuid } from "@/lib/api/pagination";
import { pushConfiguration, pushEndpoint } from "@/lib/api/messagePush";

export const GET = withUser(async () =>
  okNoStore({ publicKey: pushConfiguration()?.publicKey ?? null }),
);

export const POST = withUser(
  async ({ supabase, account }, request: Request) => {
    const actor =
      request.headers.get("x-acting-fursona-id") ?? account.default_fursona_id;
    const body = await request.json().catch(() => null);
    const endpoint = pushEndpoint(body?.endpoint);
    const remove = body?.remove === true;
    const p256dh = body?.keys?.p256dh;
    const auth = body?.keys?.auth;
    if (
      !isUuid(actor) ||
      !endpoint ||
      (!remove &&
        (!pushConfiguration() ||
          typeof p256dh !== "string" ||
          !/^[\w-]{87}$/.test(p256dh) ||
          typeof auth !== "string" ||
          !/^[\w-]{22}$/.test(auth)))
    )
      return badRequest("Invalid or unavailable browser notifications.");
    const { error } = await supabase
      .schema("social")
      .rpc("save_message_push_device", {
        p_actor: actor,
        p_endpoint: endpoint,
        p_p256dh: remove ? null : p256dh,
        p_auth_key: remove ? null : auth,
      });
    if (error?.code === "42501") return forbidden();
    return error ? serverError(error.message) : okNoStore({ ok: true });
  },
);
