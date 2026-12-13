// Equivalence digests: the Quarterly Review. A coached bout against the week's Boss, paused at every call round and
// coached in turn, scored by the damage dealt and paid through the real economy (applyWeeklyBoss).
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { reviewSetup } from "../../app/today/quarterly-review.ts";
import { coach, playStretch, startReview } from "../../app/today/quarterly-coaching.ts";
import { withEdition } from "../../app/play/editions.ts";
import { AT, SEEDS, TABLE_SETTINGS, digestRunner, economy, freshCareer, receiptDigest, sessionDigest, stableHash } from "./harness.mjs";

const EDITION = "second-printing";
const CALLS = ["all-out", "cover-up"];
const FIGHTERS = ["DDB-CHR-CORE-001", "DDB-CHR-CORE-004", "DDB-CHR-CORE-006"];

/** Week `seed` of 2026, fought by a fighter picked by the seed, coached all-out then cover-up. */
function coachedReview(seed) {
  const week = `2026-W${String(40 + seed).padStart(2, "0")}`;
  const setup = reviewSetup(week, FIGHTERS[seed % FIGHTERS.length], EDITION);
  const review = startReview({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId], table: withEdition(TABLE_SETTINGS, EDITION), difficulty: setup.difficulty, position: setup.position, event: setup.event });
  const stretches = [playStretch(review)];
  while (!stretches.at(-1).done) { coach(review, CALLS[Math.min(stretches.length - 1, CALLS.length - 1)]); stretches.push(playStretch(review)); }
  const damage = stretches.at(-1).damage;
  const { payroll } = economy.applyWeeklyBoss(freshCareer(seed), { week, damage, at: AT });
  return { week, damage, stretches: stretches.length, plans: review.calls, stretchHash: stableHash(stretches), ...sessionDigest(review.session), ...receiptDigest({ week, damage }, payroll) };
}

digestRunner("quarterly-review", "a coached Quarterly Review bout, scored by damage and paid", Object.fromEntries(SEEDS.map((seed) => [`seed-${seed}`, () => coachedReview(seed)])));
