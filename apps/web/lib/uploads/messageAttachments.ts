export const messageAttachmentLimit = 4 * 1024 * 1024;
export const messageImageTypes = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

export const messageRecordingTypes = {
  voice: ["audio/webm", "audio/mp4", "audio/ogg"],
  video: ["video/mp4", "video/webm"],
} as const;

export const messageAttachmentLabels = {
  image: "Photo",
  voice: "Voice note",
  video: "Video",
} as const;

export type MessageAttachmentKind = keyof typeof messageAttachmentLabels;
