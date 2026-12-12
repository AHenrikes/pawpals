import { badRequest, notFound } from "@/lib/api/responses";
import { requireUser } from "@/lib/auth/requireUser";
import sharp from "sharp";
import { createHash } from "node:crypto";
import {
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/uploads/imageLimits";

// Small, bounded per-process cache. Authorization always runs before cache access.
const derivatives = new Map<string, Uint8Array<ArrayBuffer>>();
const CACHE_BYTES = 16 * 1024 * 1024;
let cachedBytes = 0;
let transforming = 0;

const BUCKETS = new Set(["fursona-avatars", "fursona-banners"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE = /^[0-9a-zA-Z-]+\.(jpg|jpeg|png|webp|gif)$/i;
const MAX_WIDTH = 1920;
const ALLOWED_WIDTHS = new Set([
  16,
  32,
  48,
  64,
  96,
  128,
  256,
  320,
  384,
  640,
  750,
  828,
  1080,
  1200,
  MAX_WIDTH,
]);
const ALLOWED_QUALITIES = new Set([75, 85]);

function imageOptions(request: Request) {
  const url = new URL(request.url);
  const widthValue = url.searchParams.get("w");
  const qualityValue = url.searchParams.get("q");
  if (widthValue === null) return null;

  const width = Number(widthValue);
  const quality = qualityValue === null ? 75 : Number(qualityValue);
  if (!ALLOWED_WIDTHS.has(width) || !ALLOWED_QUALITIES.has(quality)) {
    return false;
  }
  return { width, quality };
}

export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ bucket: string; fursonaId: string; file: string }>;
  },
) {
  const { bucket, fursonaId, file } = await params;
  if (!BUCKETS.has(bucket) || !UUID.test(fursonaId) || !FILE.test(file))
    return badRequest("Invalid media path");
  const options = imageOptions(request);
  if (options === false) return badRequest("Invalid image options");

  const { supabase, response } = await requireUser();
  if (response) return response;
  const storage = supabase.storage.from(bucket);
  const objectName = `${fursonaId}/${file}`;

  const info = await storage.info(objectName);
  if (!info.error && (info.data?.size ?? 0) > MAX_IMAGE_SIZE_BYTES)
    return badRequest("Image exceeds size limit");

  const objectVersion = info.error ? null : info.data.version || info.data.etag;
  const digest = createHash("sha256").update(
    JSON.stringify([bucket, objectName, options]),
  );
  let etag = objectVersion
    ? `"${digest.update(objectVersion).digest("hex")}"`
    : null;
  const responseHeaders = () => ({
    "Cache-Control": "private, max-age=300",
    Vary: "Cookie, x-acting-fursona-id",
    ETag: etag ?? "",
    "X-Content-Type-Options": "nosniff",
  });
  const matches = () =>
    etag === request.headers.get("if-none-match") && etag !== null;

  if (matches())
    return new Response(null, { status: 304, headers: responseHeaders() });
  if (options && etag) {
    const cached = derivatives.get(etag);
    if (cached) {
      return new Response(new Blob([cached]), {
        headers: { ...responseHeaders(), "Content-Type": "image/webp" },
      });
    }
  }

  const { data, error } = await storage.download(objectName);
  if (error || !data) return notFound("Media not found");
  if (data.size > MAX_IMAGE_SIZE_BYTES)
    return badRequest("Image exceeds size limit");

  let source: Buffer | undefined;
  if (!etag || options) source = Buffer.from(await data.arrayBuffer());
  if (!etag && source) {
    etag = `"${digest.update(source).digest("hex")}"`;
    if (matches())
      return new Response(null, { status: 304, headers: responseHeaders() });
  }

  if (!options) {
    return new Response(data, {
      headers: {
        ...responseHeaders(),
        "Content-Type": data.type || "application/octet-stream",
      },
    });
  }

  const cached = derivatives.get(etag!);
  if (cached) {
    return new Response(new Blob([cached]), {
      headers: { ...responseHeaders(), "Content-Type": "image/webp" },
    });
  }
  if (transforming >= 4) {
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "2", "Cache-Control": "no-store" },
    });
  }
  transforming++;
  try {
    // Animated uploads use a still thumbnail; full originals remain available.
    const transformed = await sharp(source!, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      animated: false,
    })
      .rotate()
      .resize({ width: options.width, withoutEnlargement: true })
      .webp({ quality: options.quality })
      .toBuffer();
    const bytes = new Uint8Array(transformed);
    if (bytes.byteLength <= CACHE_BYTES && !derivatives.has(etag!)) {
      while (cachedBytes + bytes.byteLength > CACHE_BYTES && derivatives.size) {
        const first = derivatives.keys().next().value!;
        cachedBytes -= derivatives.get(first)!.byteLength;
        derivatives.delete(first);
      }
      derivatives.set(etag!, bytes);
      cachedBytes += bytes.byteLength;
    }
    return new Response(new Blob([bytes]), {
      headers: { ...responseHeaders(), "Content-Type": "image/webp" },
    });
  } catch {
    return notFound("Media not found");
  } finally {
    transforming--;
  }
}
