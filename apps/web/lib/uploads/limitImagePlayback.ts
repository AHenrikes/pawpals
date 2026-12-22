const text = new TextDecoder();

function playWebpOnce(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer);

  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true);
    const payload = offset + 8;
    if (payload + size > bytes.length) break;
    if (
      size === 6 &&
      text.decode(bytes.subarray(offset, offset + 4)) === "ANIM"
    ) {
      // WebP counts the first play as a loop.
      view.setUint16(payload + 4, 1, true);
      break;
    }
    offset = payload + size + (size % 2);
  }

  return new Blob([bytes], { type: "image/webp" });
}

function skipGifSubBlocks(bytes: Uint8Array, offset: number) {
  while (offset < bytes.length) {
    const size = bytes[offset++]!;
    if (size === 0) break;
    offset += size;
  }
  return offset;
}

function playGifOnce(bytes: Uint8Array<ArrayBuffer>) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const colorTableSize = (flags: number) =>
    flags & 0x80 ? 3 * (2 << (flags & 7)) : 0;
  let start = 0;
  let offset = 13 + colorTableSize(bytes[10] ?? 0);

  while (offset < bytes.length) {
    const marker = bytes[offset];
    if (marker === 0x21) {
      const end = skipGifSubBlocks(bytes, offset + 2);
      if (bytes[offset + 1] === 0xff && bytes[offset + 2] === 11) {
        const application = text.decode(
          bytes.subarray(offset + 3, offset + 14),
        );
        if (application === "NETSCAPE2.0" || application === "ANIMEXTS1.0") {
          // A GIF without a looping extension plays through once.
          parts.push(bytes.subarray(start, offset));
          start = end;
        }
      }
      offset = end;
    } else if (marker === 0x2c) {
      offset = skipGifSubBlocks(
        bytes,
        offset + 11 + colorTableSize(bytes[offset + 9] ?? 0),
      );
    } else {
      break;
    }
  }

  parts.push(bytes.subarray(start));
  return new Blob(parts, { type: "image/gif" });
}

export function limitImagePlayback(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const header = text.decode(bytes.subarray(0, 12));
  if (header.startsWith("RIFF") && header.endsWith("WEBP")) {
    return playWebpOnce(bytes);
  }
  if (header.startsWith("GIF87a") || header.startsWith("GIF89a")) {
    return playGifOnce(bytes);
  }
  throw new Error("Unsupported sticker format.");
}
