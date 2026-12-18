// The Corporate Ladder's career record: the best floors, wins and runs passed per fighter, read back from a save and
// updated after each one, plus Department references. Pure; the save itself is app/ladder/ladder-run.ts.
import config from "../../content/field-test.json" with { type: "json" };
import { secondPrintingKit } from "./kit.mjs";
import { FLOORS, floorReached } from "./walk.mjs";
const emptyBest = () => ({ floors: 0, wins: 0, runsWon: 0, byFighter: {} });
const blankFighter = () => ({ runs: 0, bestFloor: 0, passed: 0, wins: 0, handFloor: 0 });
/** Records from before auto-continue are grandfathered: every floor they reached counts as reached by hand. */
const grandfathered = (byFighter) => Object.fromEntries(Object.entries(byFighter).map(([id, record]) => [id, record.handFloor === undefined ? { ...record, handFloor: Number(record.bestFloor) || 0 } : record]));
/** The share of the run's bouts fought by hand (0 before the first bout). */
export const handShare = (run) => run.bouts.length ? run.bouts.filter((bout) => !bout.auto).length / run.bouts.length : 0;
/** The furthest floor this fighter has reached by hand: auto-continue climbs no higher (content/field-test.json autoContinue). */
export const handFloorOf = (best, fighterId) => best.byFighter[fighterId]?.handFloor ?? 0;
/**
 * The furthest floor auto-continue may climb for this fighter: every floor while content/field-test.json
 * autoContinue.newGroundGate is off (owner, Dec 17: "allow it everywhere, including Floor 1 for a new fighter"), else
 * the floors reached by hand (handFloorOf).
 */
export const autoContinueFloor = (best, fighterId) => config.autoContinue.newGroundGate === false ? FLOORS.length : handFloorOf(best, fighterId);
/**
 * The Ladder record as storage held it (`saved`, already parsed; null or anything else when there is none), read back
 * as a run and a career record. Pure; the app's save reads storage and calls it.
 */
export function readSavedRecord(saved) {
    // A run still in progress on an older floor plan cannot continue: its stops no longer line up.
    const kept = saved?.run?.version === 1 && (saved.run.status !== "active" || saved.run.plan === config.plan) ? saved.run : null;
    // A run started on the First Printing continues on the Second: its kit keeps the cards the Second Printing deals.
    const current = kept && secondPrintingKit(kept);
    if (saved && typeof saved === "object")
        return { run: current, best: { ...emptyBest(), ...saved.best, byFighter: grandfathered({ ...(saved.best?.byFighter ?? {}) }) } };
    return { run: null, best: emptyBest() };
}
const countSeen = (counts, met) => {
    const next = { ...counts };
    for (const id of new Set(met))
        next[id] = (next[id] ?? 0) + 1;
    return next;
};
/** The records after this save of `run`: a run counts as finished once, when it turns won or lost. Pure. */
export function nextBest(best, previous, run) {
    if (!run)
        return best;
    const reached = floorReached(run);
    const wins = run.bouts.filter((bout) => bout.won).length;
    const finishedNow = run.status !== "active" && !(previous?.id === run.id && previous.status !== "active");
    const fighter = { ...blankFighter(), ...best.byFighter[run.fighterId] };
    const byHand = handShare(run) >= config.autoContinue.handShare;
    const record = { runs: fighter.runs + (finishedNow ? 1 : 0), bestFloor: Math.max(fighter.bestFloor, reached), passed: fighter.passed + (finishedNow && run.status === "won" ? 1 : 0), wins: Math.max(fighter.wins, wins), handFloor: Math.max(fighter.handFloor ?? 0, byHand ? reached : 0) };
    const career = finishedNow ? { runsFinished: (best.runsFinished ?? 0) + 1, eventsSeen: countSeen(best.eventsSeen ?? {}, run.eventsSeen ?? []) } : {};
    return { ...best, floors: Math.max(best.floors, reached), wins: Math.max(best.wins, wins), runsWon: best.runsWon + (finishedNow && run.status === "won" ? 1 : 0), byFighter: { ...best.byFighter, [run.fighterId]: record }, ...career };
}
/** A run as the save reads it back, for comparing two copies. */
export const savedForm = (run) => JSON.stringify(run && secondPrintingKit(run));
/** Department references: fighters whose record reaches the references floor, and the Max HP they add to a new run. */
export function references(best) {
    const rules = config.references;
    const vouching = Object.entries(best.byFighter).filter(([, record]) => record.bestFloor >= rules.floor).map(([id]) => id);
    return { fighters: vouching, bonusHp: Math.min(rules.cap, vouching.length * rules.maxHpEach), floor: rules.floor, cap: rules.cap, each: rules.maxHpEach };
}
