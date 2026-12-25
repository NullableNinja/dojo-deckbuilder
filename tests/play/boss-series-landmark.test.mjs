// Boss Blitz on a phone keeps one main landmark (A11Y-D33): the ladder tab's match ticket is the page's <main>; Cases
// and Preview replace it, so the tabs are the main landmark then. The desk sits inside the setup page's <main>.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the Boss Blitz tabs are the main landmark on a phone when the ticket is not shown", () => {
  const series = readFileSync(new URL("../../app/play/play-setup-series.tsx", import.meta.url), "utf8");
  assert.match(series, /role=\{phone && tab !== "ladder" \? "main" : undefined\}/, "a role, not a new element: switching tabs keeps the tab buttons and their focus");
  const setup = readFileSync(new URL("../../app/play/play-setup.tsx", import.meta.url), "utf8");
  assert.match(setup, /<BossSeriesTabs tab=\{bossTab\} onTab=\{setBossTab\} phone>\{ticket\}<\/BossSeriesTabs>/, "the phone passes its ticket, which renders the <main>");
});
