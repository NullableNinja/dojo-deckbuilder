// Every closable sheet holds one history entry while open, so the phone's Back closes it and the page stays
// (P2-02): a static guard, read from each sheet's source the way the dock rule test reads sources.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { shellAppSource } from "../helpers/shell-source.mjs";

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

// A sheet that opens with no tap (a timer, the game's state, a scanned link, a sign-in's arrival) holds no entry:
// Chrome on Android may skip an entry pushed without user activation, and Back would then leave the page.
const OPENS_ITSELF = [
  ["app/cards/reprinted-cards.tsx", /<ReprintedCardsSheet open=\{open\} cards=\{reprinted\.cards\} onClose=\{close\} backCloses=\{false\} \/>/, "the reprint notice on a quiet Home"],
  ["app/mat/match-table.tsx", /<FileSheet open=\{draftTrialComplete\} backCloses=\{false\}/, "the Forge's two-turn tryout complete"],
  ["app/platform/profile-save.tsx", /backCloses=\{savesSheetHoldsBack\(initialCode\)\}/, "Your saves opened by a #save/<code> link"],
  ["the shell (app/shell/companion-*)", /useBackCloses\("agent-card", userMenuOpen && cardHoldsBack, closeCard\)/, "the ID card opened by a sign-in's arrival"],
  ["the shell (app/shell/companion-*)", /setCardHoldsBack\(!action\)/, "the ID card holds no entry when an arrival's action opened it"],
  ["the shell (app/shell/companion-*)", /onCloudArrival\(\(arrival\) => openCard\("back", arrival\)\)/, "only an arrival passes an action"],
];

test("sheets that open by themselves hold no Back entry", () => {
  for (const [path, call, sheet] of OPENS_ITSELF) assert.match(path.startsWith("the shell") ? shellAppSource() : read(path), call, `${sheet} (${path})`);
  assert.doesNotMatch(shellAppSource(), /openCard\("(front|back)", (?!arrival\))/, "no tap passes an action to openCard");
});

test("the Filters button names its count without a stray comma", () => {
  assert.match(read("app/cards/library-filters.tsx"), /aria-label=\{`Filters, \$\{on \|\| "none"\} on`\}/);
});
