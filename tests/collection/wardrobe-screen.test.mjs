// App feel (A): on a phone held upright the Collection's Wardrobe tab is one screen (app/collection/wardrobe-screen.tsx).
// The title and how much is earned head it; what you wear, the rows and the Diploma file scroll in the body; no action
// row. The title keeps its focus landing (a link into the Wardrobe lands on it). phone-screens.mjs measures it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const screen = read("app/collection/wardrobe-screen.tsx");
const wardrobe = read("app/collection/wardrobe.tsx");

test("the tab is a screen only where screens are; wider screens keep the Wardrobe and the Diploma file as before", () => {
  assert.doesNotMatch(screen, /if \(!screen\) return/, "one tree in both layouts: turning the phone never remounts the rows or an open sheet (#513 review)");
  assert.match(screen, /<Wardrobe level=\{level\} headless=\{screen\} \/>/);
  assert.match(read("app/collection/collection-page.tsx"), /\{tab === "wardrobe" && <WardrobeTab level=\{summary\.position\} diplomaLevel=\{summary\.level\} \/>\}/);
});

test("the head is the title and the earned count; the body is the whole Wardrobe without its own header", () => {
  assert.match(screen, /const head = screen \? <div className="wardrobe-screen-head"><WardrobeHeading \/><p><b>\{earned\} of \{total\}<\/b> earned<\/p><\/div> : undefined;/);
  assert.match(screen, /<PfScreen className="wardrobe-screen" head=\{head\}>/, "no action row: an item is the action");
  assert.match(wardrobe, /\{!headless && <header><WardrobeHeading \/>/);
});

test("the title keeps its focus landing, wherever it is drawn", () => {
  assert.match(wardrobe, /export function WardrobeHeading\(\) \{\n\s*const heading = useRef<HTMLHeadingElement>\(null\);\n\s*useLandFocus\(heading\);/);
});

test("the earned count follows entitlements as they arrive (a signed-in Founder's items; #513 review)", () => {
  assert.match(screen, /export function WardrobeTab\(\{ level, diplomaLevel \}: \{ level: number; diplomaLevel: number \}\) \{\n\s*useEntitlements\(\);/, "subscribed before the screen's early return, so the head re-renders with the rows");
});

test("the earned count counts what the Wardrobe lists for you", () => {
  assert.match(screen, /COSMETICS\[slot\]\.filter\(\(item\) => listedFor\(item, level\)\)/);
  assert.match(screen, /earned: listed\.filter\(\(item\) => isUnlocked\(item, level\)\)\.length, total: listed\.length/);
  assert.doesNotMatch(read("app/collection/wardrobe-screen.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(/i);
});
