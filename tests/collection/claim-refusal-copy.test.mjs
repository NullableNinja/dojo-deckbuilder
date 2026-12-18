// A once-per-career claim refused because it was already taken says so, instead of asking the player to try again
// (lead review of #126): the Hiring Round's keep-a-card panel and Lost & Found's pick.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("keeping a card already kept from the contract names it, not a retry", () => {
  const panel = source("app/ladder/hiring/temp-contract-panel.tsx");
  assert.match(panel, /claimed: "A card from this contract is already kept, on this device or another\."/);
});

test("a Lost & Found pick the career already took says it was taken", () => {
  const tray = source("app/collection/lost-and-found.tsx");
  assert.match(tray, /toast\(pickedInCareer\(after\?\.claimedGrants, day\) \? TAKEN_TOAST : STUCK_TOAST\)/);
  assert.match(tray, /title: "Already picked today"/);
});
