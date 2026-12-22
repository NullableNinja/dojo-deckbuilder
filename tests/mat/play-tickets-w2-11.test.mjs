// W2-11 (docs/design/design-study-2026-12.md, PLAY-3 and PLAY-5): the Play ticket's rows. Collection is a fourth row,
// "Cards · My Collection (earns Merit)", whose link says where it goes ("Settings ›"); every row that opens a sheet says
// "Change"; and portrait tablets get the ticket in a centred column of about 560px instead of the desk.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const phone = read("app/play/play-phone.tsx");
const css = read("app/play/play-phone.css");
const mode = read("app/play/collection-mode.tsx");
const setup = read("app/play/play-setup.tsx");

test("Collection is the ticket's fourth row, labelled Cards, saying what it earns, its link labelled Settings", () => {
  const rows = phone.slice(phone.indexOf('<div className="play-ticket-phone__rows">'), phone.indexOf("</section>"));
  assert.match(rows, /<CollectionRow \/>\n      <\/div>/, "inside the rows, after Rules and Opponents");
  assert.doesNotMatch(phone, /<CollectionMode \/>/, "no separate collection line under the ticket");
  assert.match(mode, /export function CollectionRow/);
  assert.match(mode, /"My Collection \(earns Merit\)"/);
  assert.match(mode, /"Open Dojo \(earns nothing\)"/);
  assert.match(mode, /<span className="play-phone-label">Cards<\/span>/);
  // The row ends in the same chevron as every ticket row (app-feel P4); its name still says the change is in Settings.
  assert.match(mode, /aria-label=\{`Cards: \$\{value\}\. Change in Settings`\}>/);
  assert.match(mode, /<span className="play-phone-row__go" aria-hidden="true">›<\/span>/);
  assert.match(mode, /export function CollectionMode/, "Learn and the desk keep their line");
});

test("every ticket row that opens a sheet ends in one chevron, not a word (app-feel P4)", () => {
  assert.doesNotMatch(phone, /Edit rules/);
  assert.doesNotMatch(phone, /play-phone-row__change/);
  const rows = phone.slice(phone.indexOf('<div className="play-ticket-phone__rows">'), phone.indexOf("</section>"));
  const chevrons = rows.match(/<span className="play-phone-row__go" aria-hidden="true">›<\/span>/g) ?? [];
  assert.equal(chevrons.length, 2, "Game and Rules (Cards is its own component)");
});

test("portrait tablets get the ticket, in a centred column of about 560px", () => {
  assert.match(setup, /useMediaQuery\("\(max-width: 760px\), \(max-height: 520px\) and \(pointer: coarse\), \(max-width: 1100px\) and \(orientation: portrait\) and \(pointer: coarse\)"\)/);
  const tablet = css.slice(css.indexOf("@media (min-width: 600px)"));
  assert.match(tablet, /\.play-phone \{ max-width: 592px; margin-inline: auto; \}/);
});
