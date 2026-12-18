// The phone hand's slot positions are custom properties that every tap rewrites on every slot. Inherited, they would
// restyle each card face inside the fan on each tap; registered as non-inheriting, only the slots restyle.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("every custom property a hand slot sets inline is registered as non-inheriting", () => {
  const card = read("app/mat/phone-hand-card.tsx");
  const css = read("app/mat/phone-mat.css");
  const slotStyle = card.match(/<li className=\{`pm-slot[\s\S]*?style=\{\{([\s\S]*?) as CSSProperties/)?.[1];
  assert.ok(slotStyle, "the slot's inline style is found");
  const names = [...slotStyle.matchAll(/"(--[\w-]+)"/g)].map((match) => match[1]);
  assert.ok(names.length >= 4, `the slot sets its place in the fan: ${names.join(", ")}`);
  for (const name of names) {
    assert.match(css, new RegExp(`@property ${name} \\{[^}]*inherits: false`), `${name} is registered with inherits: false`);
  }
});
