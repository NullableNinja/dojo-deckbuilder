// The mat's Auto sheets (take over, leave, hand back) keep Tab inside them like the game's other sheets (A11Y-D32): a
// native modal dialog lets Tab leave once for the browser's own controls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync(new URL("../../app/mat/auto-battle-ui.tsx", import.meta.url), "utf8");

test("every Auto sheet answers through one set of handlers, and Tab stays inside it", () => {
  assert.match(ui, /onKeyDown: \(event: ReactKeyboardEvent<HTMLDialogElement>\) => trapTab\(event, ref\.current\),/);
  const dialogs = ui.match(/<dialog ref=\{ref\} className=\{`auto-sheet[^>]*>/g) ?? [];
  assert.equal(dialogs.length, 3, "the three Auto sheets");
  for (const dialog of dialogs) assert.match(dialog, /\{\.\.\.sheetHandlers\(ref, onBrowserClose, onClose\)\}/);
});
