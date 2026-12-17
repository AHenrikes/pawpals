"use client";

import { KlipyStickerProvider } from "./sticker-providers/KlipyStickerProvider";
import type { MediaPickerProviderProps } from "./types";

export function StickerProvider({
  search,
  onSelect,
}: MediaPickerProviderProps) {
  return <KlipyStickerProvider search={search} onSelect={onSelect} />;
}
