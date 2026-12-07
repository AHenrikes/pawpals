type MediaSource = HTMLImageElement | HTMLVideoElement;
type SampleRegion = "all" | "left" | "right" | "top" | "bottom";

/**
 * Samples a loaded image or the current video frame for a backdrop color.
 * Returns null if the media is not ready or its pixels cannot be read (for example,
 * cross-origin media without CORS permission). Call again as a video plays to update it.
 */

export function getMediaBackgroundColor(
  source: MediaSource,
  region: SampleRegion = "all",
): string | null {
  if (typeof document === "undefined") return null;

  const isVideo = "videoWidth" in source;
  const width = isVideo ? source.videoWidth : source.naturalWidth;
  const height = isVideo ? source.videoHeight : source.naturalHeight;

  if (
    !width ||
    !height ||
    (isVideo ? source.readyState < 2 : !source.complete)
  ) {
    return null;
  }

  const canvas = document.createElement("canvas");
  const scale = Math.min(32 / width, 32 / height);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;

  try {
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const edgeWidth = Math.max(1, Math.ceil(canvas.width * 0.15));
    const edgeHeight = Math.max(1, Math.ceil(canvas.height * 0.15));
    let red = 0;
    let green = 0;
    let blue = 0;
    let weight = 0;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (
          (region === "left" && x >= edgeWidth) ||
          (region === "right" && x < canvas.width - edgeWidth) ||
          (region === "top" && y >= edgeHeight) ||
          (region === "bottom" && y < canvas.height - edgeHeight)
        ) {
          continue;
        }

        const index = (y * canvas.width + x) * 4;
        const alpha = (data[index + 3] ?? 0) / 255;
        red += (data[index] ?? 0) * alpha;
        green += (data[index + 1] ?? 0) * alpha;
        blue += (data[index + 2] ?? 0) * alpha;
        weight += alpha;
      }
    }

    if (!weight) return null;

    return `#${[red, green, blue]
      .map((value) =>
        Math.round(value / weight)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  } catch {
    return null;
  }
}
