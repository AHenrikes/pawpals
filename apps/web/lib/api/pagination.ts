export const isUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function parseCursor(
  params: URLSearchParams,
  groups = false,
  direction: "before" | "after" = "before",
) {
  const at = params.get(`${direction}At`);
  const id = params.get(`${direction}Id`);

  if (at === null && id === null)
    return { p_before_at: null, p_before_id: null };
  if (!at || !id || at.length > 40 || !Number.isFinite(Date.parse(at)))
    return null;

  const identifier = groups && id.startsWith("g_") ? id.slice(2) : id;

  if (!isUuid(identifier)) return null;

  return { p_before_at: at, p_before_id: id };
}
