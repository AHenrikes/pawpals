const previewMarker = "#pawpals-preview=";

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
  const url = getKlipyMediaUrl(source);
  if (!url) return null;

  let previewUrl = null;
  if (preview) {
    try {
      previewUrl = getKlipyMediaUrl(decodeURIComponent(preview));
    } catch {
      // Older messages can contain incomplete preview metadata.
    }
  }
  return { url, previewUrl: previewUrl === url ? null : previewUrl };
}

export function withMediaPreview(url: string, previewUrl?: string | null) {
  return previewUrl
    ? `${url}${previewMarker}${encodeURIComponent(previewUrl)}`
    : url;
}
