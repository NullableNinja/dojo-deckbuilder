// The Second Printing regression fingerprint (cut-over M12 step 0, engine/fingerprint.mjs): eight
// seeded games each of Quick Duel, Tag Team, Free-for-All and Boss Blitz on the data the browser deals, hashed. Any
// change to how a Second Printing game plays (a rule, an RNG call, an event, a bot choice) moves a digest. It replaces
// the First Printing fingerprints as the main regression guard. When a change moves a digest on purpose, re-record it
// here and say why in the commit (`node scripts/measure/engine-regression-fingerprint.mjs --edition=second-printing`).
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { secondPrintingFingerprint } from "../../engine/fingerprint.mjs";
import { baseRosterData } from "../fixtures/base-roster.mjs";

// Recorded Dec 12 on sp-retire (from sp-switch 87896e89). Re-recorded Dec 18 (mat-clunky PR 3) for logging only: a
// card's "no more Attacks" restriction now logs fighter-restricted and Stapled's status event names its zone. With
// those two lines switched off the Dec 12 digests come back byte-identical, so no move or outcome changed. The
// report-only line skips the lifecycle telemetry too (Dec 21), as a shuffle report does. Re-recorded Dec 22 (CARDS W1):
// Emergency Exit Elbow and Slip Sweep no longer take their own "next Attack this turn" bonus, and these games play them
// (docs/decisions/cards-printed-text-wins.md CARDS-W1). Re-recorded Dec 23 (CARDS W2):
// "put the rest on the bottom in your choice of order" now asks for that order, the card taken is revealed, and Archive
// Basement asks how many to inspect (a bot keeps the order seen), and these games play those cards (docs/decisions/cards-printed-text-wins.md CARDS-W2). Re-recorded Dec 23 (CARDS W4):
// Paper Trail chooses its target, Two Sticks may return no Defense and the Rooftop's Speed stays with its fighter
// (docs/decisions/cards-printed-text-wins.md CARDS-W4). Re-recorded Dec 22 for the attack event's breakdown only: its
// parts now add up to the totals (DEF change, Piercing, minimums and the Second Printing's Attack Power parts); with
// breakdowns stripped every decision, event and winner is byte-identical. Re-recorded Dec 23 for the rules-and-cards
// batch, which lands CARDS W1, W2 and W4 and the breakdown together; these are those changes combined, nothing new.
// Re-recorded Dec 23 (CARDS W4c, R3): Breathe In, Violence Out and Three Breaths, One Regret give their next Attack its
// Focus and Momentum, and the Quick Duel and Tag Team games play them (docs/decisions/cards-printed-text-wins.md CARDS-W4c).
const GOLDEN = {
  "quick-duel": "5821f45127be32ebfeeed670",
  "tag-team": "1bc220010ca38d3629838f01",
  "standard-clash": "b7b165445ad299399ff795e3",
  "dojo-drama": "136509801ff53e1e1939fa59",
};

test("seeded Second Printing games in every mode play move for move as recorded, and every one finishes", async () => {
  // On the fixture roster (the base 41), so a fighter dropped in content/additions/ never moves a digest.
  const { digests, finished, games } = secondPrintingFingerprint(baseRosterData(await loadSecondPrintingGameData()), { games: 8 });
  assert.deepEqual(finished, Object.fromEntries(Object.keys(GOLDEN).map((mode) => [mode, games])), "every game reaches a winner");
  assert.deepEqual(digests, GOLDEN);
});

test("a fighter dropped into the roster leaves every recorded digest byte-identical (the fixture roster)", async () => {
  // A temporary extra fighter, as the importer adds one (engine/content/fighter-import.mjs): Auntie Parry's card and
  // ability under a new ID. Real play deals it; the regression plays on the fixture roster and does not move.
  const data = await loadSecondPrintingGameData();
  const parry = data.byId.get("DDB-CHR-CORE-001");
  const extra = { ...parry, catalogId: "DDB-CHR-CORE-099", id: "core-character-temp-examiner", name: "Temp Examiner" };
  const cards = [...data.cards, extra];
  const grown = { ...data, cards, byId: new Map(cards.map((card) => [card.catalogId, card])), cardEffectById: new Map(data.cardEffectById).set(extra.catalogId, data.cardEffectById.get(parry.catalogId)) };
  assert.ok(grown.cards.some((card) => card.cardType === "Character" && card.catalogId === extra.catalogId), "real play deals the new fighter");
  assert.equal(baseRosterData(grown).cards.some((card) => card.catalogId === extra.catalogId), false);
  assert.deepEqual(secondPrintingFingerprint(baseRosterData(grown), { games: 8 }).digests, GOLDEN);
});
