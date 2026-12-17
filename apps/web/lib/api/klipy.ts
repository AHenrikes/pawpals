import { withUser } from "@/lib/auth/withUser";
import { badRequest, okPrivateRead, serverError } from "@/lib/api/responses";
import { NextResponse, type NextRequest } from "next/server";
import { allowMediaSearch } from "./mediaSearchLimit";

type MediaFile = { url?: string };
type KlipyItem = {
  id?: number | string;
  slug?: string;
  title?: string;
  file?: Partial<
    Record<
      "hd" | "md" | "sm",
      { gif?: MediaFile; webp?: MediaFile; preview?: MediaFile }
    >
  >;
};
type KlipyResponse = {
  data?: { data?: KlipyItem[]; has_next?: boolean; page?: number };
};

function previewUrl(item: KlipyItem) {
  // Prefer bounded previews instead of HD animations for a small picker.
  for (const size of ["sm", "md", "hd"] as const) {
    for (const format of ["webp", "gif"] as const) {
      const value = item.file?.[size]?.[format]?.url;
      if (!value) continue;
      try {
        const url = new URL(value);
        if (
          url.protocol === "https:" &&
          /^static\d*\.klipy\.com$/i.test(url.hostname) &&
          !url.username &&
          !url.password
        )
          return url.href;
      } catch {}
    }
  }
  return null;
}

function stillUrl(item: KlipyItem) {
  for (const size of ["sm", "md", "hd"] as const) {
    const value = item.file?.[size]?.preview?.url;
    if (!value) continue;
    try {
      const url = new URL(value);
      if (
        url.protocol === "https:" &&
        /^static\d*\.klipy\.com$/i.test(url.hostname) &&
        !url.username &&
        !url.password
      )
        return url.href;
    } catch {}
  }
  return null;
}

function upstreamFailure(kind: string, status: number) {
  // Status is safe to log; the upstream URL contains the API key.
  console.error("Klipy upstream request rejected", {
    kind,
    status: status,
  });
  return NextResponse.json(
    {
      error:
        status === 429
          ? "Media provider is busy. Please try again shortly."
          : "Media provider is unavailable. Please try again shortly.",
    },
    {
      status: status === 429 ? 429 : 502,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "60" } : {}),
      },
    },
  );
}

export function klipySearch(kind: "gifs" | "stickers") {
  return withUser(async ({ supabase, user }, request: NextRequest) => {
    const appKey = process.env.KLIPY_API_KEY;
    if (!appKey)
      return NextResponse.json(
        { error: "Media search is not configured." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    const page = Number(request.nextUrl.searchParams.get("page") ?? "1");
    if (query.length > 100)
      return badRequest("Search must be at most 100 characters.");
    if (!Number.isSafeInteger(page) || page < 1 || page > 100)
      return badRequest("Page must be an integer from 1 to 100.");

    // Database-backed, shared across both endpoints, personas, and app instances.
    const { error } = await supabase.rpc("check_media_search_rate_limit");
    const limiterMissing =
      error?.code === "PGRST202" || error?.code === "42883";
    if (
      error?.code === "PT429" ||
      (limiterMissing && !allowMediaSearch(user.id))
    ) {
      return NextResponse.json(
        { error: "Too many media searches. Please try again shortly." },
        {
          status: 429,
          headers: {
            "Retry-After": "60",
            "Cache-Control": "private, no-store",
          },
        },
      );
    }
    if (error && !limiterMissing)
      return serverError("Unable to check media search limit.");

    const params = new URLSearchParams({
      page: String(page),
      per_page: "24",
      customer_id: user.id,
      locale: "us",
      content_filter: "medium",
      format_filter: "gif,webp,preview",
    });
    if (query) params.set("q", query);
    try {
      const response = await fetch(
        `https://api.klipy.com/api/v1/${encodeURIComponent(appKey)}/${kind}/${query ? "search" : "trending"}?${params}`,
        {
          cache: "no-store",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
        },
      );
      if (!response.ok) return upstreamFailure(kind, response.status);
      const payload = (await response.json()) as KlipyResponse;
      const items = (payload.data?.data ?? []).slice(0, 24).flatMap((item) => {
        const url = previewUrl(item);
        const previewUrlValue = stillUrl(item);
        return url
          ? [
              {
                id: String(item.id ?? item.slug ?? url),
                slug: item.slug ?? "",
                title:
                  item.title ?? `Klipy ${kind === "gifs" ? "GIF" : "sticker"}`,
                url,
                previewUrl: previewUrlValue,
              },
            ]
          : [];
      });
      return okPrivateRead({
        items,
        page,
        hasNext: Boolean(payload.data?.has_next) && page < 100,
      });
    } catch {
      // Fetch errors can include the API key in their URL; do not log the error.
      return NextResponse.json(
        {
          error:
            "Media provider could not be reached. Please try again shortly.",
        },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }
  });
}
