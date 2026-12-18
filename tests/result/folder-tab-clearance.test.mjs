// The result screen's Incident Report folder (bug from the Gold Stars lane's #227 review): from 900px up its tab rides
// 24px above the folder box, so the box's top margin must leave room for the tab plus air; on phones the tab sits inside
// the chip and keeps text at the 12px floor.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../app/result/match-result.css", import.meta.url), "utf8");
const px = (rule, property) => Number(rule.match(new RegExp(`${property}: (-?\\d+)px`))?.[1]);

test("from 900px up, the takeaway folder leaves the 24px tab room above it, plus air", () => {
  const tab = css.match(/\.mr-folder-tab \{[^}]*\}/)[0];
  assert.equal(px(tab, "top"), -24);
  assert.equal(px(tab, "height"), 24);
  const takeaway = css.match(/\.mr-headline \.mr-headline-takeaway \{[^}]*\}/)[0];
  assert.ok(px(takeaway, "margin-top") >= 24 + 8, `margin-top ${px(takeaway, "margin-top")}px leaves the tab ${px(takeaway, "margin-top") - 24}px of air`);
});

test("on phones the tab sits inside the chip, at 12px or larger", () => {
  const phone = css.match(/\.mr-headline-takeaway \.mr-folder-tab \{ position: static;[^}]*\}/)[0];
  assert.ok(px(phone, "font-size") >= 12, `${px(phone, "font-size")}px`);
});
