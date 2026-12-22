const previewMarker = "#pawpals-preview=";
const stickerMarker = "#pawpals-sticker";

type KlipyMediaKind = "gif" | "sticker";

export function getKlipyMediaUrl(value?: string | null) {
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      /^static\d*\.klipy\.com$/i.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    // A malformed URL is displayed as plain message text.
  }
  return null;
}

export function parseKlipyMedia(body: string) {
  const [source, preview] = body.trim().split(previewMarker, 2);
  const isSticker = source?.endsWith(stickerMarker) ?? false;
  const url = getKlipyMediaUrl(
    isSticker ? source?.slice(0, -stickerMarker.length) : source,
  );
  if (!url) return null;

  let previewUrl = null;
  if (preview) {
    try {
      previewUrl = getKlipyMediaUrl(decodeURIComponent(preview));
    } catch {
      // Older messages can contain incomplete preview metadata.
    }
  }
  const kind: KlipyMediaKind = isSticker ? "sticker" : "gif";
  return { url, previewUrl: previewUrl === url ? null : previewUrl, kind };
}

export function withMediaPreview(
  url: string,
  previewUrl?: string | null,
  kind: KlipyMediaKind = "gif",
) {
  const source = kind === "sticker" ? url + stickerMarker : url;
  return previewUrl
    ? `${source}${previewMarker}${encodeURIComponent(previewUrl)}`
    : source;
}
