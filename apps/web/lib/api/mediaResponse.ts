export function mediaResponse(
  data: Blob,
  headers: Headers,
  range: string | null,
) {
  headers.set("Accept-Ranges", "bytes");
  if (!range || range.includes(",")) return new Response(data, { headers });

  const [, from, to] = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(range) ?? [];
  if (from || to) {
    const start = from ? Number(from) : Math.max(0, data.size - Number(to));
    const end =
      from && to ? Math.min(Number(to), data.size - 1) : data.size - 1;
    if (
      Number.isSafeInteger(start) &&
      Number.isSafeInteger(end) &&
      start <= end
    ) {
      headers.set("Content-Range", `bytes ${start}-${end}/${data.size}`);
      headers.set("Content-Length", String(end - start + 1));
      return new Response(data.slice(start, end + 1), { status: 206, headers });
    }
  }
  headers.set("Content-Range", `bytes */${data.size}`);
  return new Response(null, { status: 416, headers });
}
