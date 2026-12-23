// Something opened from a control gives focus back to it however it closes, the phone's Back included (A11Y-D31). The
// shell check (scripts/check/route-moves.mjs checkFileBack) closes a Personnel file by Back and by Escape in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Personnel file returns focus from its open state, not its close handler", () => {
  const landing = read("app/ui/focus-landing.ts");
  assert.match(landing, /export function useFocusBackOnClose\(open: unknown\)/);
  assert.match(landing, /if \(open \|\| !opener\.current\) return undefined;\s*const frame = window\.requestAnimationFrame\(\(\) => landFocus\(opener\.current\)\);/, "only a focus that dropped moves");
  const page = read("app/career/personnel-page.tsx");
  assert.match(page, /const returnTo = useFocusBackOnClose\(open\);/);
  assert.doesNotMatch(page, /returnTo\.current\?\.focus\(/, "no second focus return in the close handler");
  assert.match(read("scripts/check/shell-check.mjs"), /checkFileBack\(browser, server\.base, failures\)/);
});
