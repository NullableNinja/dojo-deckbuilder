// What a paid run pays on Auto is said before Fight (lead, Dec 22; docs/decisions/daily/auto-mode-floors.md), as the
// Daily Bout and the Job Board say it: on the Boss Blitz brief of a Case and of "Your ladder" (not the Boss Preview,
// which pays nothing, and not once the bout runs), and on the Weekly Incident's notice. The words are the shared
// app/career/auto-pay-words.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "../helpers/tsx-hooks.mjs";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { BossRunBrief } = await import("../../app/play/boss-run-brief.tsx");
const { autoPayWords } = await import("../../app/career/auto-pay-words.ts");
const words = autoPayWords().replace(/\.$/, "");

test("a Case's and your ladder's Boss Blitz brief say what Auto pays before Fight; the Preview and a running bout do not", () => {
  for (const style of ["case", "random"]) assert.ok(renderToStaticMarkup(h(BossRunBrief, { style })).includes(words), `${style}: the Auto pay line`);
  assert.ok(!renderToStaticMarkup(h(BossRunBrief, { style: "preview" })).includes(words), "the Preview pays nothing");
  assert.ok(!renderToStaticMarkup(h(BossRunBrief, { style: "case", current: 0, cleared: 0 })).includes(words), "not on the mat once the run is on");
});

test("the Weekly Incident's notice carries the Auto pay line", () => {
  const notice = readFileSync(new URL("../../app/home/weekly-incident.tsx", import.meta.url), "utf8");
  assert.match(notice, /<AutoPayLine className="bulletin-auto-pay" \/>/);
});
