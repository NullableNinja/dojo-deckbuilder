// Design study W1-20: the pack opening's one big thumb-zone button tears the pack ("Tear it open") instead of closing it;
// leaving early is a 44px × in the head whose label says the cards are already safe; the eyebrow names the series and
// where it stands instead of "already filed" (that is said to screen readers); no arrow points at the wrong button; a
// foil pull keeps its badge on phones; and the bag's mark fits down to a 96px bag.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const parts = read("app/collection/pack-ceremony-parts.tsx");
const ceremony = read("app/collection/pack-ceremony.tsx");
const css = read("app/collection/pack-ceremony.css");

test("sealed, the footer's primary tears the pack; the thumb zone holds no Close", () => {
  assert.match(parts, /\{phase === "sealed" && <button type="button" className="button primary pack-tear" onClick=\{onTear\}>Tear it open<\/button>\}/);
  assert.doesNotMatch(parts, /Close · cards saved/);
  assert.match(ceremony, /onTear=\{flow\.tear\} onRevealAll=/, "the footer button tears through the same flow as the bag");
});

test("leaving early is a 44px × in the head, labelled with what leaving does", () => {
  // The head (CeremonyHead) draws the ×, labelled with what leaving does in this mode.
  assert.match(ceremony, /<CeremonyHead [^>]*closeLabel=\{closeLabel\(mode, daily\)\} onDone=\{onDone\} \/>/);
  assert.match(ceremony, /\{phase !== "summary" && <button type="button" className="pack-ceremony-close" onClick=\{onDone\} aria-label=\{closeLabel\}>/);
  assert.match(parts, /"Close, your cards are already in your collection"/);
  assert.match(parts, /"Skip, play without these cards"/);
  assert.match(css, /\.pack-ceremony-close \{[^}]*width: 44px; height: 44px;/);
});

test("the eyebrow names the series; 'already filed' moves to the screen-reader line; no wrong-way arrow", () => {
  assert.doesNotMatch(parts + ceremony, /already filed|Already filed/);
  assert.match(parts, /return series \? `\$\{series\.name\} · \$\{series\.owned\}\/\$\{series\.total\}` : `Pack \$\{packNumber\}`;/);
  assert.match(ceremony, /Its cards are already in your collection\./);
  assert.doesNotMatch(css, /pack-sealed-hint::after|pf-pack-hint/);
});

test("a foil pull keeps its badge on phones, and the bag's mark fits a small bag", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 700px)"));
  assert.doesNotMatch(phone.slice(0, phone.indexOf("@media", 10)), /\.pack-card-foil-badge \{ display: none; \}|\.pack-card-new, \.pack-card-foil-badge \{ display: none; \}/);
  const bag = read("app/collection/paper-bag.css");
  assert.match(bag, /\.paper-bag-mark small \{[^}]*letter-spacing: \.04em; white-space: nowrap;/);
});
