// Design study W2-20, part B: the pack opening as a game screen on phones. At 700px and under the ceremony fills the
// screen on the stage tokens (both themes), the face-down deal lies three over two and centred, the reveal strip under
// the spotlight shows each card's art cropped square with a FOIL stamp on a foil pull, and the tear and the good pulls
// ask for a short haptic: guarded, never under reduced motion, never the only feedback. Presentation only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { revealHaptic, TEAR_HAPTIC } from "../../app/collection/pack-haptics.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const parts = read("app/collection/pack-ceremony-parts.tsx");
const ceremony = read("app/collection/pack-ceremony.tsx");
const css = read("app/collection/pack-ceremony.css");
const phone = css.slice(css.indexOf("@media (max-width: 700px)"), css.indexOf("@media (orientation: landscape)"));

test("at 700px and under the ceremony is full-bleed on the stage tokens", () => {
  assert.match(phone, /\.pack-ceremony-backdrop \{[^}]*padding: 0;/);
  assert.match(phone, /\.pack-ceremony \{[^}]*width: 100%; height: 100dvh; max-height: 100dvh;[^}]*border-radius: 0;/);
  assert.match(phone, /\.pack-ceremony \{[^}]*var\(--pf-stage-glow\)[^}]*var\(--pf-stage\)[^}]*var\(--pf-stage-deep\)/);
  assert.match(phone, /\.pack-ceremony-head \{[^}]*env\(safe-area-inset-top/, "the head clears the notch now the dialog has no margin");
  assert.match(phone, /\.pack-ceremony-actions \{[^}]*env\(safe-area-inset-bottom/, "the actions clear the home bar");
  assert.doesNotMatch(phone, /--pf-(green|guard|safe)/, "green stays a guard semantic, never the stage");
});

test("the face-down deal lies three over two, centred", () => {
  assert.match(phone, /:not\(\.has-spotlight\) \.pack-row \{[^}]*display: flex; flex-wrap: wrap; justify-content: center;[^}]*max-width: calc\(3 \* 112px \+ 2 \* 12px\);/);
  assert.match(phone, /:not\(\.has-spotlight\) \.pack-card \{[^}]*flex: 0 0 min\(112px, calc\(\(100% - 24px\) \/ 3\)\);/);
});

test("the reveal strip shows each card's art cropped square, from the caller's art", () => {
  assert.match(ceremony, /artFor\?: \(card: CardEntry\) => string \| null;/);
  assert.match(parts, /\{up && artUrl && <img className="pack-card-front pack-card-art" src=\{artUrl\} alt="" loading="lazy" decoding="async" \/>\}/);
  assert.match(parts, /className=\{`pack-row\$\{art \? " has-art" : ""\}`\}/);
  assert.match(css, /\.pack-card-art \{ display: none; \}/, "outside the phone strip the full card shows");
  assert.match(phone, /\.has-spotlight \.pack-row\.has-art \.pack-card-inner \{ aspect-ratio: 1; \}/);
  assert.match(phone, /\.has-spotlight \.pack-row\.has-art \.pack-card-art \{[^}]*display: block; object-fit: cover;/);
  assert.match(phone, /\.has-spotlight \.pack-row\.has-art \.pack-card-inner > \.pack-card-front:not\(\.pack-card-art\) \{ display: none; \}/);
  for (const caller of ["app/collection/career-pack-ceremony.tsx", "app/collection/lost-and-found.tsx"]) {
    assert.match(read(caller), /artFor=\{\(card\) => imageFor\(card\.catalogId\)\}/, caller);
  }
});

test("a foil pull wears a FOIL stamp across its thumb", () => {
  assert.match(phone, /\.has-spotlight \.pack-card-foil-badge \{[^}]*position: absolute;[^}]*transform: translateX\(-50%\) rotate\(-6deg\);/);
  assert.match(phone, /\.pack-card-foil-badge \{[^}]*text-transform: uppercase;/);
});

test("haptics: a short tear, a longer buzz for a foil or a teased pull, nothing for a plain card", () => {
  assert.deepEqual(TEAR_HAPTIC, [12, 40, 18]);
  assert.equal(revealHaptic({ foil: false, teaser: null }), null);
  assert.equal(revealHaptic({ foil: false, teaser: { when: "rare", glow: "brass", stamp: "Rare" } }), 18);
  assert.deepEqual(revealHaptic({ foil: true, teaser: null }), [10, 30, 10, 30, 24]);
  assert.match(ceremony, /if \(!reduced\) haptic\(TEAR_HAPTIC\);/);
  assert.match(ceremony, /const buzz = revealHaptic\(slot\);\s*if \(buzz !== null && !reduced\) haptic\(buzz\);/);
});
