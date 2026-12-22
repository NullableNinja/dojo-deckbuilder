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

test("two uses of a term mounting in the same commit draw exactly one ⓘ, with no flicker and no loop", () => {
  // React runs a commit's layout effects in tree order: the first use claims, the second finds it held.
  const claims = new Map();
  const shown = ["first", "second"].map((key) => claimTerm(claims, "merit", key));
  assert.deepEqual(shown, [true, false], "one ⓘ, on the first use on the page");
  const source = readFileSync(new URL("../../app/ui/term.tsx", import.meta.url), "utf8");
  const hook = source.slice(source.indexOf("function useFirstUse("), source.indexOf("\n}\n", source.indexOf("function useFirstUse(")));
  assert.match(hook, /const \[first, setFirst\] = useState\(!claims\);/, "inside a scope every use starts with no ⓘ: never two, even for one frame");
  assert.match(hook, /\}, \[claims, id, key\]\);/, "the claim reruns only when the scope, term or use changes: setFirst cannot loop it");
});

