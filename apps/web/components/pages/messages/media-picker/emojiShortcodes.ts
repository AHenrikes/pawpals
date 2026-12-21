import { emojiCategories } from "./EmojiProvider";

// Searchable names for the emojis offered by the message picker.
const names = [
  "grinning", "joy", "smiling hearts", "heart eyes", "smile", "cool", "pleading", "cry", "sleep", "thinking", "cat", "surprised", "angry", "mind blown", "party", "white heart",
  "wave", "thumbs up", "pray", "clap", "raised hands", "handshake", "muscle", "heart hands", "eyes", "hundred", "heart", "purple heart", "salute", "fingers crossed", "victory", "ok hand", "love you", "wave light skin",
  "paw", "dog", "cat face", "fox", "bear", "panda", "koala", "frog", "unicorn", "bee", "rabbit", "hamster", "lion", "tiger", "pig", "monkey", "octopus", "butterfly",
  "pizza", "burger", "fries", "taco", "donut", "cookie", "cake", "coffee", "beer", "strawberry", "apple", "watermelon", "banana", "grapes", "avocado", "noodles", "sushi", "ice cream",
  "fire", "celebrate", "sparkles", "rainbow", "balloon", "gift", "soccer", "game", "music", "rocket", "trophy", "art", "microphone", "guitar", "beach", "movie", "target", "dice",
  "sun", "moon", "star", "glowing star", "cloud", "rain", "snow", "wave water", "tree", "sunflower", "rose", "clover", "cactus", "mushroom", "blossom", "hibiscus", "palm", "herb",
  "idea", "phone", "computer", "camera", "headphones", "books", "pencil", "key", "diamond", "gift", "teddy bear", "shopping", "envelope", "bell", "backpack", "sunglasses", "money", "tools",
  "check", "cross", "exclamation", "question", "lightning", "boom", "dizzy", "sleeping", "recycle", "lock", "unlock", "heart on fire", "broken heart", "peace", "no entry", "red circle", "blue circle", "green circle",
];

const emojis = Object.entries(emojiCategories)
  .filter(([category]) => category !== "Recent")
  .flatMap(([, values]) => values);

export const emojiShortcodes = emojis.map((emoji, index) => ({
  emoji,
  name: names[index] ?? emoji,
}));

export function findEmojiShortcodes(query: string) {
  const normalized = query.toLowerCase().replaceAll("_", " ");
  return emojiShortcodes.filter(({ name }) =>
    name.includes(normalized),
  ).slice(0, 12);
}
