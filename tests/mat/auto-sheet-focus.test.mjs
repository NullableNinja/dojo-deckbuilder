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

test("the desk mat's first Tab stop skips to More, where Leave the mat is; the phone's Menu is already first", () => {
  const parts = readFileSync(new URL("../../app/mat/mat-table-parts.tsx", import.meta.url), "utf8");
  assert.match(parts, /className="skip-link" onClick=\{toMenu\}>Skip to mat menu</);
  assert.match(parts, /<summary data-mat-menu="">More<\/summary>/);
  assert.match(readFileSync(new URL("../../app/mat/phone-mat.tsx", import.meta.url), "utf8"), /pm-menu-button" data-mat-menu=""/);
  const table = readFileSync(new URL("../../app/mat/match-table.tsx", import.meta.url), "utf8");
  assert.match(table, /<ShellHold reason="match" \/>\{!phone && <MatSkipLink \/>\}/, "the mat's first child on the desk");
  assert.match(readFileSync(new URL("../../app/mat/mat.css", import.meta.url), "utf8"), /\.playtest-shell--live > :not\(\.sr-only, \.skip-link\)/, "the mat's children rule leaves it positioned");
  const globals = readFileSync(new URL("../../app/ui/globals.css", import.meta.url), "utf8");
  assert.match(globals, /\.skip-link:focus \{[^}]*min-height: 44px;[^}]*var\(--pf-ink\)[^}]*var\(--pf-surface-raised\)[^}]*var\(--pf-focus\)/, "44px, theme tokens");
});
