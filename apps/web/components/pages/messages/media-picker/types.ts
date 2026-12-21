export type MediaPickerTab = "emoji" | "stickers" | "gifs";

export type MediaSelection = Readonly<{
  kind: "emoji" | "sticker" | "gif";
  value: string;
}>;

export type MediaPickerProviderProps = Readonly<{
  search: string;
  onSelect: (selection: MediaSelection) => void;
}>;
