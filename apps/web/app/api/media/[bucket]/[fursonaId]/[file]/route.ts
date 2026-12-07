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
  const { data, error } = await supabase.storage
    .from(bucket)
    .download(`${fursonaId}/${file}`);
  if (error) return notFound("Media not found");
  if (!data) return notFound("Media not found");
  if (data.size > MAX_IMAGE_SIZE_BYTES)
    return badRequest("Image exceeds size limit");
  const source = Buffer.from(await data.arrayBuffer());
  const etag = `"${createHash("sha256").update(source).update(JSON.stringify(options)).digest("hex")}"`;
  const headers = {
    "Cache-Control": "private, max-age=300",
    Vary: "Cookie, x-acting-fursona-id",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  };
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers });
  const resize = options !== null;
  let body: Blob = data;
  if (resize) {
    const cached = derivatives.get(etag);
    if (cached) {
      body = new Blob([cached]);
    } else {
      if (transforming >= 4)
        return new Response(null, {
          status: 429,
          headers: { "Retry-After": "2", "Cache-Control": "no-store" },
        });
      transforming += 1;
      try {
        // Animated uploads use a still thumbnail; full originals remain available.
        const transformed = await sharp(source, {
          limitInputPixels: MAX_IMAGE_PIXELS,
          animated: false,
        })
          .rotate()
          .resize({ width: options.width, withoutEnlargement: true })
          .webp({ quality: options.quality })
          .toBuffer();
        const bytes = new Uint8Array(transformed);
        if (bytes.byteLength <= CACHE_BYTES) {
          while (
            cachedBytes + bytes.byteLength > CACHE_BYTES &&
            derivatives.size
          ) {
            const first = derivatives.keys().next().value!;
            cachedBytes -= derivatives.get(first)!.byteLength;
            derivatives.delete(first);
          }
          cachedBytes -= derivatives.get(etag)?.byteLength ?? 0;
          derivatives.set(etag, bytes);
          cachedBytes += bytes.byteLength;
        }
        body = new Blob([bytes]);
      } catch {
        return notFound("Media not found");
      } finally {
        transforming -= 1;
      }
    }
  }

  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": resize
        ? "image/webp"
        : data.type || "application/octet-stream",
    },
  });
}
