// The transfer-code QR (app/platform/qr-path.ts) is path data drawn by React: only numbers and path commands, so no
// markup from the QR library ever reaches the page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import qrcode from "qrcode-generator";
import { qrPath } from "../../app/platform/qr-path.ts";

test("one unit square per dark module, offset by the quiet zone", () => {
  const dark = new Set(["0,0", "1,2"]);
  assert.equal(qrPath(3, (row, column) => dark.has(`${row},${column}`)), "M2 2h1v1h-1zM4 3h1v1h-1z");
});

test("a real code draws as path commands and numbers only, whatever the text holds", () => {
  const qr = qrcode(0, "L");
  qr.addData(`https://example.test/#save/"><script>alert(1)</script>`, "Byte");
  qr.make();
  const path = qrPath(qr.getModuleCount(), (row, column) => qr.isDark(row, column));
  assert.match(path, /^(?:M\d+ \d+h1v1h-1z)+$/);
});

test("the save page renders no raw HTML", async () => {
  const source = await readFile(new URL("../../app/platform/profile-save.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /dangerouslySetInnerHTML|createSvgTag/);
});
