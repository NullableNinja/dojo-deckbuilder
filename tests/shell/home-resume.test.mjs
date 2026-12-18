// U2, resume without conflicting instructions (ChatGPT roadmap; docs/decisions/mobile-u2-resume.md). A guest who left
// Orientation Day mid-match saw "Resume the match" and "Start Orientation Day" on one Home, and the opponent named
// "a fighter" though the mat said Crash Test Dummy. The kept match now names fighters the save brought with it, and a
// waiting match is the page's one next action.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { savedMatchFrom } from "../../app/mat/saved-match.ts";

const REVISION = "v-test";
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const carried = { catalogId: "PLAIN-SPARRER", name: "Plain Sparrer" };
const saved = (setup = {}) => JSON.stringify({ format: 1, setup: { mode: "quick-duel", fighters: ["F1", "PLAIN-SPARRER"], rulesVersion: REVISION, edition: "second-printing", table: { printing: "combat-v3" }, ...setup }, decisions: [] });

test("a kept match names a fighter the save carried (a plain card outside the catalog)", () => {
  const match = savedMatchFrom(saved({ characterCards: [carried] }), REVISION);
  assert.equal(match.opponentName, "Plain Sparrer");
  assert.equal(match.fighterName, null, "a catalog fighter is named by the catalog");
  assert.equal(savedMatchFrom(saved(), REVISION).opponentName, null);
  assert.equal(savedMatchFrom(saved({ characterCards: [{ catalogId: "PLAIN-SPARRER", name: 7 }, null, "junk"] }), REVISION).opponentName, null, "a malformed card is ignored");
});

// W2-04: the wide stage and the phone card draw one lead, homeLead() (app/home/home-lead.ts).
const keptMatch = (names) => ({ kind: "match", match: { label: "Quick Duel", fighterId: "F1", opponentId: "boss-x", moves: 2, ...names }, faceOff: { fighterId: "F1", opponentId: null } });
const NO_LADDER = { active: null, floors: 7 };

test("Home's lead (wide and phone) prefers the carried name over the catalog's fallback", async () => {
  const { homeLead } = await import("../../app/home/home-lead.ts");
  assert.equal(homeLead(keptMatch({ fighterName: "Ann", opponentName: "The Auditor" }), NO_LADDER).detail, "Quick Duel · Ann vs The Auditor");
  assert.match(homeLead(keptMatch({}), NO_LADDER).detail, /^Quick Duel · .+ vs .+$/, "the catalog, else a plain fallback");
});

test("a waiting match is Home's one next action: Orientation Day steps aside until it is filed", async () => {
  const { homeLead } = await import("../../app/home/home-lead.ts");
  const lead = homeLead(keptMatch({}), NO_LADDER, { onStart() {}, onSkip() {}, cast: { fighterId: "S", opponentId: "D" } });
  assert.equal(lead.action, "Resume the match");
  assert.equal(lead.secondary, undefined);
  assert.equal(lead.intro, undefined);
});

test("a career with Merit or a filed result is never offered the first-match tour", () => {
  const launch = read("app/learn/orientation-launch.ts");
  assert.match(launch, /return \(state\?\.merit \?\? 0\) > 0 \|\| \(state\?\.receipts\?\.length \?\? 0\) > 0;/);
  assert.match(launch, /export const needsOrientation = \(\) => !orientationStatus\(\)\.completed && !careerHasFiled\(\);/);
  assert.match(read("app/learn/tour/guided-tours.tsx"), /export const firstMatchOfferDue = \(\) => !tourEntry\(FIRST_MATCH_TOUR\.id\) && needsOrientation\(\);/);
});
