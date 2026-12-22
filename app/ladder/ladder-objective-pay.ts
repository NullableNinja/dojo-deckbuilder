import { careerStore, type CareerStore } from "../career/career.ts";
import { directedFirstAwards, directedRepeatAwards, prepareDirectedRepeat } from "../../engine/ladder/directed-progress.mjs";
import packs from "../../content/packs.json" with { type: "json" };
import type { FieldRun } from "../../engine/ladder/run.mjs";

export function noteDirectedRepeat(before: FieldRun | null, run: FieldRun, store: CareerStore = careerStore) {
  if (!before || !run.directedChoiceTimes || before.id !== run.id || before.stop === run.stop && before.status === run.status) return run;
  const career = store.get();
  return career.status === "career" && career.state ? prepareDirectedRepeat(before, run, {
    timesheet: store.timesheet("ladder-auto"),
    claimedGrants: career.state.claimedGrants,
    receipts: career.state.receipts,
    now: Date.now(),
    ticketMerit: packs.boosterRules.completedCollection.ticketConvertsToMerit,
  }) : run;
}

/** Retry pending awards whenever a committed run is saved or reopened. Career receipt IDs make repeated retries safe. */
export function fileDirectedLadderPay(run: FieldRun, store: CareerStore = careerStore) {
  const career = store.get();
  if (career.status !== "career" || !career.state) return [];
  const claimed = career.state.claimedGrants;
  const first = directedFirstAwards(run, claimed);
  const repeats = directedRepeatAwards(run, claimed).map((award) => ({ ...award, kind: "repeat" as const }));
  // Through the reward door's idea pay (content/packs.json earnRules.ideas directed-ladder-*): the engine works out each
  // award's Merit (engine/ladder/directed-progress.mjs), paid as that many units of the rule's 1 Merit, once per id.
  return [...first, ...repeats].map((award) => store.fileIdeaPay(`directed-ladder-${award.kind}`, award.id, { units: award.merit }, { runId: run.id }));
}
