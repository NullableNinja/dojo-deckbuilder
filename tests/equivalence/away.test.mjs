// Equivalence digests: offline sparring (away). The whole record round: marked here, away for some hours, Paid Time
// Off accrued, the sheet's reports played on the engine, filed for Merit through a career store and collected.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { accrueNow, collectAwaySlip, fileSheetReports, markHere, sheetToPlay } from "../../app/career/away.ts";
import { playReport } from "../../app/career/away-sim.ts";
import { createCareerStore } from "../../app/career/career.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { HOUR_MS } from "../../engine/economy/away.mjs";
import { SEEDS, digestRunner, memoryStorage, sessionDigest, stableHash } from "./harness.mjs";

const START = Date.UTC(2026, 11, 11, 9);
const ROSTER = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

/** Away `1 + seed % 3` hours, drilling a fighter picked by the seed in the Auto style picked by the seed. */
function awayRound(seed) {
  const storage = memoryStorage();
  let now = START;
  const career = createCareerStore({ storage: () => storage, now: () => new Date(now), random: () => (seed % 10) / 10 + 0.05 });
  const deps = {
    storage, now: () => now,
    career: { profileId: () => career.get().state?.profileId ?? null, creditPaidTimeOff: (hours) => career.creditPaidTimeOff(hours), paidTimeOff: () => career.paidTimeOff(), recordSparringSheet: (sheet) => career.recordSparringSheet(sheet), timesheet: () => career.timesheet() },
    roster: () => ROSTER, owned: () => ROSTER.slice(0, 6), lastFighter: () => ROSTER[seed % 6], style: () => ["balanced", "offensive", "defensive"][seed % 3], edition: () => "second-printing",
  };
  markHere(deps);
  now += (1 + (seed % 3)) * HOUR_MS + HOUR_MS / 2;
  const accrued = accrueNow(deps);
  const { sheet, specs } = sheetToPlay(deps);
  const played = specs.map((spec) => playReport(spec));
  const slip = fileSheetReports(sheet, played.map((report) => report.facts), deps);
  collectAwaySlip(deps);
  const state = career.get().state;
  return {
    accrued, sheet, reports: played.map(({ facts }) => facts), savedHash: stableHash(played.map(({ saved }) => saved)),
    merit: slip?.merit ?? null, paid: slip?.paid ?? null, short: slip?.short ?? null,
    career: { merit: state.merit, meritOnly: state.meritOnly ?? 0, receiptsHash: stableHash(state.receipts) },
  };
}

digestRunner("away-sparring", "an away round: accrue, play the sheet's reports, file for Merit, collect", Object.fromEntries(SEEDS.map((seed) => [`seed-${seed}`, () => awayRound(seed)])));
