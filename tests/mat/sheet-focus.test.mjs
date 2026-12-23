// The mat's always-mounted sheets never try to focus while closed (a closed dialog cannot take focus, and trying forced
// a whole-mat layout on entry), and the mat menu opens on "Back to the fight" (decision B33).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("no bare autoFocus in the mat's always-mounted sheets", () => {
  for (const file of ["app/mat/phone-mat.tsx", "app/mat/auto-battle-ui.tsx"]) {
    assert.doesNotMatch(read(file), /\sautoFocus[\s>]/, `${file}: autoFocus only while the sheet is open`);
  }
  assert.equal(read("app/mat/auto-battle-ui.tsx").match(/\sautoFocus=\{open( && !handOff)?\}/g)?.length, 4);
});

test("the mat menu focuses Back to the fight after showModal", () => {
  const source = read("app/mat/phone-mat.tsx");
  const opens = source.indexOf("useModalDialog(ref, open);");
  const focuses = source.indexOf("useEffect(() => { if (open) backToFight.current?.focus(); }, [open]);");
  assert.ok(opens > 0 && focuses > opens, "the focus effect runs after the one that opens the dialog");
  assert.match(source, /ref=\{backToFight\} className="button primary" onClick=\{onClose\}>Back to the fight<\/button>/);
});
