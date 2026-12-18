// The owner's "things I don't understand" (docs/design/plain-english-features.md): each has its plain sentence and a
// call, and the screens say what they are. House rules are written where they play (the Friends desk), Today's Memo of
// the Day says it is the Ladder's daily twist, and the Daily Bout result is labelled as a result.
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
  assert.match(today, /Today on the Corporate Ladder/);
  const friends = read("app/play/friends-page.tsx");
  assert.match(friends, /import\("\.\/office-memos\/memo-builder"\)/);
  assert.match(friends, />Write house rules</);
  assert.match(read("app/play/office-memos/memo-builder.tsx"), /eyebrow="House rules" title="Write your house rules"/);
});

test("the Daily Bout result is labelled as a result, not a filing", () => {
  const daily = read("app/today/daily-bout-ui.tsx");
  assert.doesNotMatch(daily, /Today's filing/);
  assert.match(daily, /<span className="eyebrow">Today's result<\/span>/);
});

test("Today shows each memo's twist without its lead-in, even when the title holds a hyphen", async () => {
  const { MEMOS } = await import("../../engine/run/memo.mjs");
  const { memoTwist } = await import("../../app/today/memo-line.ts");
  assert.ok(MEMOS.some((memo) => /^Today: [^ ]*-/.test(memo.line ?? memo.text)), "a hyphenated title is on file");
  for (const memo of MEMOS) assert.doesNotMatch(memoTwist(memo.line ?? memo.text), /^Today:/, memo.id);
  assert.equal(memoTwist("Today: All-Hands Meeting - you start every bout with +1 Focus."), "you start every bout with +1 Focus.");
});
