import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const css = readFileSync(
  new URL("../app/pawpals.css", import.meta.url),
  "utf8",
);
function luminance([h, s, l]) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const rgb = [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
for (const [mode, marker, end] of [
  ["light", ":root,", "  .dark,"],
  ["dark", "  .dark,", "  * {"],
]) {
  test(`${mode}: semantic text pairs meet WCAG AA`, () => {
    const block = css.slice(
      css.indexOf(marker),
      css.indexOf(end, css.indexOf(marker)),
    );
    const tokens = Object.fromEntries(
      [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [
        match[1],
        match[2],
      ]),
    );
    function color(name) {
      const ref = /^var\(--([\w-]+)\)$/.exec(tokens[name]);
      return ref
        ? color(ref[1])
        : tokens[name].replaceAll("%", "").split(",").map(Number);
    }
    for (const [foreground, background] of [
      ["foreground", "background"],
      ["text-muted", "background"],
      ["text-muted", "surface-container-highest"],
      ["text-muted", "secondary-dim"],
      ["text-primary", "background"],
      ["text-primary", "surface-container-highest"],
      ["destructive", "background"],
      ["destructive", "surface-container-highest"],
      ["primary-foreground", "primary"],
      ["primary-foreground", "primary-dim"],
      ["accent-foreground", "accent"],
    ]) {
      const values = [
        luminance(color(foreground)),
        luminance(color(background)),
      ].sort((a, b) => b - a);
      const ratio = (values[0] + 0.05) / (values[1] + 0.05);
      assert.ok(
        ratio >= 4.5,
        `${foreground} on ${background}: ${ratio.toFixed(2)}:1`,
      );
    }
  });
}
