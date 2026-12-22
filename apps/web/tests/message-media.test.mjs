import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { getMessageEmojis } from "../components/pages/messages/media-picker/messageEmoji.ts";
import { limitImagePlayback } from "../lib/uploads/limitImagePlayback.ts";

test("classifies standalone emoji without splitting compound sequences", () => {
  for (const emoji of ["😀", "👍🏽", "👨‍👩‍👧‍👦", "🇫🇮", "1️⃣", "❤️", "❤️‍🔥"]) {
    assert.deepEqual(getMessageEmojis(emoji), [emoji]);
  }
  assert.deepEqual(getMessageEmojis("  😀 🐶 "), ["😀", "🐶"]);
  assert.deepEqual(getMessageEmojis("👍🏽🇫🇮"), ["👍🏽", "🇫🇮"]);
  for (const text of ["hi 😀", "😀!", "3", "©", ""]) {
    assert.equal(getMessageEmojis(text), null);
  }
});

for (const format of ["gif", "webp"]) {
  test(`limits a looping ${format} sticker to one play while retaining its frames`, async () => {
    const pixels = Buffer.from([255, 0, 0, 0, 0, 255]);
    const raw = { width: 1, height: 2, pageHeight: 1, channels: 3 };
    const original = await sharp(pixels, { raw })
      [format]({ loop: 0, delay: [160, 240] })
      .toBuffer();

    const sticker = limitImagePlayback(Uint8Array.from(original).buffer);
    const output = sharp(await sticker.arrayBuffer(), { animated: true });
    const { delay, loop, pages } = await output.metadata();
    assert.equal(sticker.type, `image/${format}`);
    assert.equal(loop, 1);
    assert.equal(pages, 2);
    assert.deepEqual(delay, [160, 240]);
    assert.deepEqual(
      await output.raw().toBuffer(),
      await sharp(original, { animated: true }).raw().toBuffer(),
    );
  });
}
