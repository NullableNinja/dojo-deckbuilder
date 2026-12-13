// Equivalence digests: the Ladder's one-tap auto-battle (seat 0 as your agent) of a fresh run's first stop, with its Merit.
// Whole runs on auto-continue orders, in every Auto style, are in ladder-auto-styles.test.mjs (the slow tier).
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { withEdition } from "../../app/play/editions.ts";
import { DAY, SEEDS, TABLE_SETTINGS, digestRunner, freshCareer, payMatch, receiptDigest, sessionDigest } from "./harness.mjs";

const FIGHTER = "DDB-CHR-CORE-001";
const TABLE = withEdition(TABLE_SETTINGS, "second-printing");

function oneTap(seed) {
  const bout = autoBattle(newRun(FIGHTER, seed, `${DAY}T08:00:00Z`), { table: TABLE, style: null, names: String });
  const { payroll } = payMatch(freshCareer(seed), bout.receipt);
  return { ...sessionDigest(bout.session), won: bout.won, hpAfter: bout.hpAfter, ...receiptDigest(bout.receipt, payroll) };
}

digestRunner("ladder-one-tap", "one-tap auto-battle of a fresh run's first stop, seat 0 as your agent (default Auto style)", Object.fromEntries(SEEDS.map((seed) => [`seed-${seed}`, () => oneTap(seed)])));
