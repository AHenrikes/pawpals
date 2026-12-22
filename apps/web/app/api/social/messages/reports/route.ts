import { withUser } from "@/lib/auth/withUser";
import {
  badRequest,
  forbidden,
  okNoStore,
  serverError,
} from "@/lib/api/responses";
import { isUuid } from "@/lib/api/pagination";

export const GET = withUser(async ({ supabase, account }) => {
  if (account.platform_role !== "admin") return forbidden();
  const { data, error } = await supabase
    .schema("social")
    .rpc("review_message_reports");
  if (error?.code === "42501") return forbidden();
  return error ? serverError(error.message) : okNoStore({ reports: data });
});

export const PATCH = withUser(
  async ({ supabase, account }, request: Request) => {
    if (account.platform_role !== "admin") return forbidden();
    const body = await request.json().catch(() => null);
    if (!isUuid(body?.id)) return badRequest("Invalid report.");
    const { data, error } = await supabase
      .schema("social")
      .rpc("review_message_reports", { p_resolve: body.id });
    if (error?.code === "42501") return forbidden();
    return error ? serverError(error.message) : okNoStore({ reports: data });
  },
);
