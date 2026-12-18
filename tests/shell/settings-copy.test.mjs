// Settings speaks to a player, not about a website (P2-10).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("no player string on the Settings page says website", () => {
  const page = readFileSync(new URL("../../app/shell/settings-page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /website/i);
  assert.match(page, /Saved with your agent profile, so your save file and cloud save keep them too\./);
  assert.match(page, /The lettering for headings across the game\./);
});

test("the accent toast fired from Settings speaks of the game, not a website", () => {
  const app = readFileSync(new URL("../../app/shell/companion-app.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /website/i);
  assert.match(app, /The whole game has received the memo\./);
});

test("How to earn tickets opens the published Rewards tab, not a draft entry", () => {
  const counter = readFileSync(new URL("../../app/collection/pack-counter.tsx", import.meta.url), "utf8");
  assert.match(counter, /serializeRoute\(\{ page: "manual", tab: "rewards" \}\)\}>How to earn tickets/);
});
