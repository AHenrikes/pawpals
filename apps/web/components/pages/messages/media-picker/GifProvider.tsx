"use client";

import { KlipyGifProvider } from "./gif-providers/KlipyGifProvider";
import type { MediaPickerProviderProps } from "./types";

export function GifProvider(props: MediaPickerProviderProps) {
  return <KlipyGifProvider {...props} />;
}
