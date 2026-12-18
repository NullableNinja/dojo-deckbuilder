// Story's bottom sheets are modal <dialog>s. A native modal dialog still lets Tab leave its last control for the page
// body for one press before wrapping (accessibility lane, Dec 18: Decks · Career Merit · Fight it myself · Watch in
// Ringside · Quick-file → body → Decks). The shared trap keeps Tab inside, as the Field Agent card does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sheet = readFileSync(new URL("../../app/story/story-sheet.tsx", import.meta.url), "utf8");

test("every Story sheet traps Tab inside its dialog with the shared focus trap", () => {
  assert.match(sheet, /import \{ trapTab \} from "\.\.\/ui\/focus-trap";/);
  assert.match(sheet, /<dialog ref=\{ref\} className=\{`saga-sheet tone-\$\{tone\}`\}.*onKeyDown=\{\(event\) => trapTab\(event, ref\.current\)\}/);
});
