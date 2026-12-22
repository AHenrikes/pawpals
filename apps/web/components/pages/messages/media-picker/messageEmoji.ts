const emojiPattern = (() => {
  try {
    return new RegExp("\\p{RGI_Emoji}", "gv");
  } catch {
    // Keep compound emoji together on browsers without Unicode sets.
    return /\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|[\p{Extended_Pictographic}\p{Emoji_Presentation}]\uFE0F?\p{Emoji_Modifier}?(?:\u200D[\p{Extended_Pictographic}\p{Emoji_Presentation}]\uFE0F?\p{Emoji_Modifier}?)*/gu;
  }
})();

export function getMessageEmojis(body: string) {
  const emojis = body.match(emojiPattern);
  return emojis && !body.replace(emojiPattern, "").trim() ? emojis : null;
}
