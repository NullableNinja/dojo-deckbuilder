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

test("How to earn tickets opens the Booster Ticket entry on the Rewards tab (IP2-C1)", () => {
  const counter = readFileSync(new URL("../../app/collection/pack-counter.tsx", import.meta.url), "utf8");
  assert.match(counter, /serializeRoute\(\{ page: "manual", tab: "rewards", entry: "booster-ticket" \}\)\}>How to earn tickets/);
  const manual = JSON.parse(readFileSync(new URL("../../content/field-manual.json", import.meta.url), "utf8"));
  const entry = manual.entries.find((candidate) => candidate.id === "booster-ticket");
  assert.ok(entry, "the Field Manual has a Booster Ticket entry");
  assert.equal(entry.tab, "rewards", "and it lives on the Rewards tab the link opens");
});
