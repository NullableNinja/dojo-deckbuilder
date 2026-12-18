// The owner's "things I don't understand" (docs/design/plain-english-features.md): each has its plain sentence and a
// call, and the screens say what they are. House rules are written where they play (the Friends desk), Today's Memo of
// the Day says it is the Ladder's daily twist.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the explainer covers all six features, each with what it is and the call", () => {
  const doc = read("docs/design/plain-english-features.md");
  const sections = doc.split(/^## /m).slice(1);
  assert.equal(sections.length, 6);
  for (const section of sections) {
    assert.match(section, /\*\*What it is:\*\*/, section.split("\n")[0]);
    assert.match(section, /\*\*Call: (keep|simplify|merge|cut)/, section.split("\n")[0]);
  }
});

test("house rules are written on the Friends desk, not from the Ladder's Memo of the Day", () => {
  const today = read("app/today/today-page.tsx");
  assert.doesNotMatch(today, /MemoBuilder|Create a custom match rule/, "Today no longer opens the house-rules builder");
  assert.match(today, />Rule of the day</, "the Memo of the Day reads as the rule of the day (W2-05)");
  assert.match(today, /href=\{serializeRoute\(\{ page: "duel" \}\)\}>Write your own house rules/, "its link goes to the Friends desk, where house rules are written");
  const friends = read("app/play/friends-page.tsx");
  assert.match(friends, /import\("\.\/office-memos\/memo-builder"\)/);
  assert.match(friends, />Write house rules</);
  assert.match(read("app/play/office-memos/memo-builder.tsx"), /eyebrow="House rules" title="Write your house rules"/);
});

test("Today shows each memo's twist without its lead-in, even when the title holds a hyphen", async () => {
  const { MEMOS } = await import("../../engine/run/memo.mjs");
  const { memoTwist } = await import("../../app/today/memo-line.ts");
  assert.ok(MEMOS.some((memo) => /^Today: [^ ]*-/.test(memo.line ?? memo.text)), "a hyphenated title is on file");
  for (const memo of MEMOS) assert.doesNotMatch(memoTwist(memo.line ?? memo.text), /^Today:/, memo.id);
  assert.equal(memoTwist("Today: All-Hands Meeting - you start every bout with +1 Focus."), "you start every bout with +1 Focus.");
});

// Codex review on PR #96: changing house rules on the Friends desk must not leave an invite written under the old
// rules on screen, and "Change house rules" opens the rules in use, not the first preset.
test("changing house rules drops the written invite and opens the builder on the rules in use", () => {
  const friends = read("app/play/friends-page.tsx");
  assert.match(friends, /useEffect\(\(\) => \{ drop\(null\); \}, \[memo, drop\]\);/, "the desk drops its invite when the memo changes");
  assert.match(friends, /const \[invite, setInvite\] = useInviteFor\(memo\);/);
  assert.match(friends, /if \(JSON\.stringify\(next\) !== JSON\.stringify\(memo\)\) setMemo\(next\);/, "closing without a change keeps the invite");
  assert.match(friends, /<MemoBuilder open=\{writing\} onClose=\{closeBuilder\} initial=\{memo \?\? undefined\} \/>/);
  assert.match(read("app/play/office-memos/memo-builder.tsx"), /useState<HouseMemo>\(\(\) => \(initial \? editable\(initial\) : presets\[0\]\)\)/);
});
