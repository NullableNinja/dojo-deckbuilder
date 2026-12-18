// Why a match paid nothing, in the payroll's words: a stamp and one sentence, shared by the result's receipt, the
// payroll slip and the Quarterly Review. A match that ended before the payroll's round says so as a fact (P2-04's copy
// half): "Quick K.O. — Payroll files from round 3". The rule itself lives in content/packs.json.
import { economy, type Payroll } from "./career.ts";

export const REFUSALS: Record<string, { stamp: string; text: () => string }> = {
  "open-dojo": { stamp: "Open Dojo", text: () => "Played with the full catalog, so no payroll is filed. Switch to My Collection in the Card Library to earn Merit and Booster Tickets." },
  "too-short": { stamp: "Quick K.O.", text: () => `Quick K.O. — Payroll files from round ${economy.packs.earnRules.eligibility.minimumCompletedRounds}.` },
  "no-career": { stamp: "No record", text: () => "This browser is not keeping records, so nothing could be paid." },
  "already-paid": { stamp: "Paid", text: () => "This match has already been paid." },
  "practice": { stamp: "Practice", text: () => "A redo is practice: it pays nothing and changes no record, stamp or run." },
  "forge": { stamp: "Test bench", text: () => "Forged cards were on the table, so this match is a test: no Merit, tickets or card stamps." },
};

/** Why a match paid nothing, as its stamp word and one sentence (the result's receipt says the same). */
export function refusalWords(reason: Payroll["reason"]) {
  const refusal = REFUSALS[reason ?? "no-career"] ?? REFUSALS["no-career"];
  return { stamp: refusal.stamp, text: refusal.text() };
}

