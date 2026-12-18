// Every closable sheet holds one history entry while open, so the phone's Back closes it and the page stays
// (P2-02): a static guard, read from each sheet's source the way the dock rule test reads sources.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const SHEETS = [
  ["app/ui/file-sheet.tsx", /useBackCloses\(`file-sheet:/],
  ["app/play/play-phone.tsx", /useBackCloses\(`play-sheet:/],
  ["app/cards/library-filters.tsx", /useBackCloses\(`filter-sheet:/],
  ["app/mat/fight-log-dialog.tsx", /useBackCloses\("mat-log"/],
  ["app/play/loadout-panel.tsx", /useBackCloses\("mat-loadout"/],
  ["app/play/loadout-panel.tsx", /useBackCloses\("mat-combos"/],
  ["app/mat/phone-desk.tsx", /useBackCloses\("mat-desk"/],
  ["app/mat/mat-ascend-desk.tsx", /useBackCloses\("mat-desk"/],
  ["app/mat/auto-battle-ui.tsx", /useBackCloses\("mat-leave"/],
  ["app/mat/auto-battle-ui.tsx", /useBackCloses\("mat-auto"/],
  ["app/mat/phone-mat.tsx", /useBackCloses\("mat-menu"/],
];

test("every closable sheet holds a Back entry while it is open", () => {
  for (const [path, call] of SHEETS) assert.match(read(path), call, `${path} should call ${call}`);
});

test("sheets whose open state is the address do not hold a second entry", () => {
  assert.match(read("app/shell/setting-rows.tsx"), /backCloses=\{!addressed\}/);
  assert.match(read("app/learn/field-manual-page.tsx"), /<FileSheet open=\{Boolean\(entry\)\}[^>]*backCloses=\{false\}/);
});

test("the Filters button names its count without a stray comma", () => {
  assert.match(read("app/cards/library-filters.tsx"), /aria-label=\{`Filters, \$\{on \? `\$\{on\} on` : "none on"\}`\}/);
});
