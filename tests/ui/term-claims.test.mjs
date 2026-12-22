// Which use of a defined term draws its ⓘ (app/ui/term-claims.ts, app/ui/term.tsx rule T1). A claim made while React
// rendered outlived a render that was thrown away (a lazy <Term> suspending inside a sheet that opened later), so the
// use that landed read as a repeat and drew no ⓘ: the "How it adds up" sheet's Timesheet and Merit-only lines stayed
// plain words through app/ui/term-lazy.tsx. Claims are made at commit only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claimTerm, releaseTerm } from "../../app/ui/term-claims.ts";

test("the first use on the page keeps the ⓘ; a repeat draws none until the first leaves", () => {
  const claims = new Map();
  assert.equal(claimTerm(claims, "merit", "a"), true);
  assert.equal(claimTerm(claims, "merit", "b"), false, "a second use is plain");
  assert.equal(claimTerm(claims, "merit", "a"), true, "the holder asking again still holds it");
  releaseTerm(claims, "merit", "b");
  assert.equal(claims.get("merit"), "a", "a use that never held it releases nothing");
  releaseTerm(claims, "merit", "a");
  assert.equal(claimTerm(claims, "merit", "b"), true, "once the first leaves, the next use can take it");
});

test("a use claims only once it is on the page: never while rendering, so a thrown-away render leaves no claim", () => {
  const source = readFileSync(new URL("../../app/ui/term.tsx", import.meta.url), "utf8");
  const hook = source.slice(source.indexOf("function useFirstUse("), source.indexOf("\n}\n", source.indexOf("function useFirstUse(")));
  assert.match(hook, /useLayoutEffect\(\(\) => \{[^]*setFirst\(claimTerm\(claims, id, key\)\);[^]*return \(\) => releaseTerm\(claims, id, key\);/, "claimed at commit, released on unmount");
  assert.doesNotMatch(hook.slice(0, hook.indexOf("useLayoutEffect")), /claims\.set|claimTerm/, "nothing is claimed during render");
});
