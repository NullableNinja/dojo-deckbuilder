// Focus stays visible where a decoration uses the same outline property (accessibility lane, keyboard pass of the
// Collection, Dec 18).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("an uncollected binder card keeps a visible focus ring (the dashed 'not collected' outline used to replace it)", () => {
  const css = read("app/collection/ownership-look.css");
  const dashed = css.indexOf(".ownership.is-unfiled { box-shadow: none; outline: 2px dashed");
  const focus = css.indexOf(".ownership.is-unfiled:focus-visible { outline: 3px solid var(--pf-focus); outline-offset: 4px; }");
  assert.ok(dashed >= 0, "the dashed outline is there");
  assert.ok(focus > dashed, "the focus rule follows it in the same file, so it wins");
});
