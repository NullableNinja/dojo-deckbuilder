// The match result (docs/design/result-page/plan.md §4): one primary per mode, the order after a knockout, the
// deferred level-up ceremony, and the Incident Report's one-line answer. Pure modules only; the page itself is checked
// in the browser (scripts/probes/measure-result.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resultView, withClaimedPrimary, caseNumber } from "../../app/result/result-view-model.ts";
import { initialFlow, resultFlow, skipsBeat, KO_BEAT_MS } from "../../app/result/result-flow.ts";
import { ceremonyOf, mergeCeremonies, oweCeremony, owedCeremony, settleCeremony, resetCeremonyMemory } from "../../app/collection/deferred-ceremony.ts";
import { decidedItWords, tapeRows, turningPoint, turningPointRows } from "../../app/replay/incident-report.ts";
import { tableMatSource } from "../helpers/mat-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const base = { won: true, round: 7, opponent: "Blurred Monk", caseNo: "0413", comic: true, sensei: true, replay: true };
const KINDS = [undefined, "daily", "orientation", "case", "story", "story-mode", "saga", "field-test", "weekly", "exam", "contract"];

test("every mode has exactly one primary, and at most one secondary", () => {
  for (const kind of KINDS) for (const won of [true, false]) for (const allAuto of [false, true]) {
    const view = resultView({ ...base, kind, won, allAuto });
    assert.ok(view.primary.label, `${kind} has a primary`);
    assert.notEqual(view.secondary?.id, view.primary.id, `${kind}: the secondary is not a second primary`);
  }
});

test("Story Mode leads back to the board and the Ladder back to the run, never to a Rematch", () => {
  const story = resultView({ ...base, kind: "story-mode", returnTo: { label: "Back to the board", hash: "#campaigns/story/board" } });
  assert.equal(story.primary.label, "Back to the board");
  assert.equal(story.secondary, null);
  assert.equal(story.rematch, false);
  const ladder = resultView({ ...base, kind: "field-test" });
  assert.equal(ladder.primary.label, "Back to the run");
  assert.equal(ladder.secondary, null);
  const grudge = resultView({ ...base, kind: "ladder-grudge" });
  assert.equal(grudge.primary.label, "Back to the run", "a grudge match taken over leads back into the Ladder run");
  assert.equal(grudge.rematch, false);
  assert.equal(withClaimedPrimary(ladder, { label: "See the run report" }).secondary, null, "a claimed way back adds no Rematch inside a run");
});

test("Orientation Day leads to The Fundamentals, never the Daily Bout, and shows no Merit", () => {
  for (const won of [true, false]) {
    const view = resultView({ ...base, kind: "orientation", won });
    assert.equal(view.primary.id, "fundamentals");
    assert.equal(view.primary.label, "The Fundamentals");
    assert.doesNotMatch(`${view.primary.label} ${view.secondary?.label}`, /Daily/);
    assert.equal(view.receipt, "orientation");
    assert.equal(view.h1, "You're oriented.");
  }
});

test("with the first pack on offer (packs.json boosterRules.firstPack), Orientation leads to it and The Fundamentals waits beside it", () => {
  const view = resultView({ ...base, kind: "orientation", won: true, firstPack: true });
  assert.deepEqual(view.primary, { id: "first-pack", label: "Open your first pack" });
  assert.deepEqual(view.secondary, { id: "fundamentals", label: "The Fundamentals" });
  assert.equal(resultView({ ...base, kind: undefined, won: true, firstPack: true }).primary.id, "rematch", "only Orientation Day offers it");
});

test("a Quick Duel offers a Rematch, and a claimed way on keeps the Rematch as the quiet secondary", () => {
  const view = resultView(base);
  assert.equal(view.primary.id, "rematch");
  assert.equal(view.secondary.id, "setup");
  const claimed = withClaimedPrimary(resultView({ ...base, kind: "exam" }), { label: "Back to The Fundamentals" });
  assert.equal(claimed.primary.label, "Back to The Fundamentals");
  assert.equal(claimed.secondary.id, "rematch");
});

test("a match Auto played has no Sensei tile, and never more than two tiles", () => {
  const auto = resultView({ ...base, allAuto: true });
  assert.ok(!auto.tiles.includes("sensei"));
  assert.equal(auto.h1, "Auto won it.");
  for (const kind of KINDS) assert.ok(resultView({ ...base, kind }).tiles.length <= 2);
  assert.equal(resultView({ ...base, won: false }).tiles[0], "sensei", "a loss leads with Sensei's Review");
  assert.deepEqual(resultView({ ...base, comic: false, sensei: false, replay: false }).tiles, []);
});

test("a loss says so plainly and stamps the case still open", () => {
  const view = resultView({ ...base, won: false });
  assert.equal(view.h1, "You lost.");
  assert.equal(view.stamp.mid, "Open");
  assert.equal(view.stamp.tone, "ink");
  assert.equal(resultView(base).stamp.tone, "ember");
  assert.match(caseNumber("match-1"), /^\d{4}$/);
  assert.equal(caseNumber("match-1"), caseNumber("match-1"));
});

test("a Daily Bout loss stamps the outcome above the official or practice receipt", () => {
  const { stamp } = resultView({ ...base, kind: "daily", won: false });
  assert.deepEqual([stamp.top, stamp.mid, stamp.bottom], ["Bout", "Lost", "Daily Bout"]);
});

test("after a knockout: one beat, then the result; nothing opens over it by itself", () => {
  assert.equal(KO_BEAT_MS, 1400);
  let flow = resultFlow(initialFlow(), { type: "settled", skipBeat: false });
  assert.deepEqual(flow, { phase: "beat", sheet: null });
  assert.equal(resultFlow(flow, { type: "open", sheet: "pay" }).sheet, null, "no sheet during the beat");
  flow = resultFlow(flow, { type: "beat-done" });
  assert.deepEqual(flow, { phase: "result", sheet: null }, "the payroll never opens by itself");
  assert.deepEqual(resultFlow(flow, { type: "settled", skipBeat: false }), flow, "settling twice changes nothing");
  flow = resultFlow(flow, { type: "open", sheet: "ir" });
  assert.equal(flow.sheet, "ir");
  assert.equal(resultFlow(flow, { type: "open", sheet: "pay" }).sheet, "pay", "one sheet at a time");
  assert.deepEqual(resultFlow(flow, { type: "close" }), { phase: "result", sheet: null }, "closing a sheet returns to the result");
});

test("reduced motion and arriving from the Auto pop-up skip the K.O. beat", () => {
  assert.equal(skipsBeat({ reducedMotion: true, arrivedFinished: false }), true);
  assert.equal(skipsBeat({ reducedMotion: false, arrivedFinished: true }), true);
  assert.equal(skipsBeat({ reducedMotion: false, arrivedFinished: false }), false);
  assert.deepEqual(resultFlow(initialFlow(), { type: "settled", skipBeat: true }), { phase: "result", sheet: null });
});

const payroll = (before, after, extra = {}) => ({ levelBefore: before, levelAfter: after, levels: [{ level: after, rewards: [{ kind: "booster-ticket", count: 1 }] }, { level: before, quarter: 50, rewards: [{ kind: "foil-sheet" }] }], unlocked: { characters: ["C-1"], bosses: [] }, ...extra });
const memoryStorage = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };

test("a level-up on the result is owed its ceremony, played later and only once", () => {
  assert.equal(ceremonyOf(payroll(2, 2)), null);
  const owed = ceremonyOf(payroll(1, 2));
  assert.equal(owed.level, 2);
  assert.deepEqual(owed.rewards, [{ kind: "booster-ticket", count: 1 }], "quarter milestones stay on the slip");
  assert.deepEqual(owed.unlocks, [{ catalogId: "C-1", kind: "fighter" }]);
  const merged = mergeCeremonies(owed, ceremonyOf(payroll(2, 3, { unlocked: { characters: ["C-1", "C-2"], bosses: [] } })));
  assert.equal(merged.level, 3);
  assert.deepEqual(merged.unlocks.map((unlock) => unlock.catalogId), ["C-1", "C-2"]);

  resetCeremonyMemory();
  const storage = memoryStorage();
  oweCeremony(payroll(1, 2), storage);
  assert.equal(owedCeremony(storage).level, 2);
  oweCeremony(payroll(1, 2), storage);
  assert.equal(owedCeremony(storage).rewards.length, 1, "a result shown twice owes the ceremony once");
  settleCeremony(storage);
  assert.equal(owedCeremony(storage), null);
  oweCeremony(payroll(1, 2), storage);
  assert.equal(owedCeremony(storage), null, "a ceremony already played is not owed again");
  resetCeremonyMemory();
});

test("a ceremony still owed after a reload reads as the same snapshot each time (useSyncExternalStore never loops)", () => {
  resetCeremonyMemory();
  const storage = memoryStorage();
  storage.setItem("paper-fu:paper-fu-ceremony-owed-v1", JSON.stringify({ level: 3, rewards: [], unlocks: [] }));
  const first = owedCeremony(storage);
  assert.equal(first.level, 3);
  assert.equal(owedCeremony(storage), first, "the same object until the owed ceremony changes");
  settleCeremony(storage);
  assert.equal(owedCeremony(storage), null);
  resetCeremonyMemory();
});

test("the level-up ceremony never plays over the result", () => {
  const result = read("app/result/match-result.tsx");
  assert.match(result, /ceremony=\{false\}/, "the payroll sheet keeps the ceremony back");
  assert.doesNotMatch(result, /LevelUpCeremony|UnlockReveal/);
  const table = tableMatSource();
  assert.doesNotMatch(table, /PayrollDialog|ResultCertificate/, "no payroll pop-up and no old certificate on the mat");
});

test("the K.O. Comic waits for the player: no timer moves it on", () => {
  const comic = read("app/replay/ko-comic.tsx");
  assert.doesNotMatch(comic, /setTimeout/);
  assert.doesNotMatch(comic, /READ_MS/);
});

const report = (timeline, winner, extra = {}) => ({ winner, seats: [{ id: 0 }, { id: 1 }], timeline, turningPoint: turningPoint(timeline, 0, winner), biggestHit: null, cardNames: {}, ...extra });
const hp = (rows) => rows.map(([a, b], round) => ({ round, hp: [a, b] }));

test("what decided it: the round the winner led for good, and the biggest hit, by name", () => {
  const timeline = hp([[30, 30], [26, 28], [24, 20], [20, 12], [18, 0]]);
  const words = decidedItWords(report(timeline, 0, { biggestHit: { seat: 0, card: "ATK-9", damage: 8, round: 3 }, cardNames: { "ATK-9": "Escalator Dropkick" } }), 0, "Blurred Monk");
  assert.match(words, /You took the lead for good in round 2\./);
  assert.match(words, /Biggest hit: Escalator Dropkick for 8\./);
  assert.doesNotMatch(words, /ATK-9/, "never a catalog ID");
  const lost = decidedItWords(report(hp([[30, 30], [20, 28], [0, 27]]), 1), 0, "Blurred Monk");
  assert.match(lost, /^Blurred Monk led from start to finish/);
});

test("what decided it never throws on ties, one-round matches or an empty log", () => {
  assert.equal(decidedItWords(report(hp([[30, 30]]), null), 0, "X"), null);
  assert.doesNotThrow(() => decidedItWords(report(hp([[30, 30], [0, 30]]), 1), 0, "X"));
  assert.doesNotThrow(() => decidedItWords(report(hp([[30, 30], [30, 0]]), 0, { biggestHit: { seat: 0, card: "unknown", damage: 30, round: 1 } }), 0, "X"));
  assert.equal(decidedItWords({ ...report(hp([[30, 30], [30, 0]]), 0), seats: [{ id: 0 }, { id: 1 }, { id: 2 }] }, 0, "X"), null);
});

test("the result's stylesheet reads only defined tokens and no guard green", () => {
  for (const file of ["app/result/match-result.css", "app/mat/ko-beat.css"]) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(css, /--pf-guard|green|#[0-9a-f]{3,6}\b/i, `${file}: tokens only, no green`);
    assert.doesNotMatch(css, /!important/, `${file}: no !important`);
  }
});

test("Orientation Day's welcome bonus is data, paid once per career, and filed without an event id", async () => {
  const packs = JSON.parse(read("content/packs.json"));
  assert.equal(packs.earnRules.orientation.welcomeMerit, 100);
  const filers = read("app/result/match-kind-filers.ts");
  assert.match(filers, /grantRewards\(\{ receiptId: ORIENTATION\.receiptId/, "one receipt per career: a second Orientation Day is already paid");
  assert.doesNotMatch(filers, /\b100\b/, "the amount lives in content/packs.json, not in code");
  const { FILED_WITHOUT_ID, KIND_FILERS } = await import("../../app/result/match-kind-filers.ts");
  assert.ok(FILED_WITHOUT_ID.has("orientation"));
  assert.equal(typeof KIND_FILERS.orientation, "function");
});

test("the tale of the tape scales each row to its own larger number and always prints both", () => {
  const totals = [{ dealt: 0, hits: 4, blocks: 0, purchases: 3, promotions: 1, combos: 0 }, { dealt: 28, hits: 4, blocks: 0, purchases: 6, promotions: 0, combos: 0 }];
  const rows = tapeRows(totals, 0, [["Damage dealt", "dealt"], ["Hits landed", "hits"], ["Blocks", "blocks"], ["Cards bought", "purchases"]]);
  assert.deepEqual(rows[0], { label: "Damage dealt", you: 0, them: 28, youPct: 0, themPct: 100 }, "0 against 28: no bar against a full bar");
  assert.deepEqual([rows[1].youPct, rows[1].themPct], [100, 100]);
  assert.deepEqual([rows[2].youPct, rows[2].themPct], [0, 0], "0 against 0 never divides by zero");
  assert.equal(rows[3].youPct, 50);
});

test("turning points: the loser's hardest round, the turning point (marked) and the knockout, in order", () => {
  const timeline = hp([[30, 30], [26, 28], [24, 20], [20, 12], [18, 0]]);
  const damageByRound = [{ round: 1, dealt: [2, 4] }, { round: 2, dealt: [8, 2] }, { round: 3, dealt: [8, 4] }, { round: 4, dealt: [12, 2] }];
  const rows = turningPointRows({ winner: 0, seats: [{ id: 0 }, { id: 1 }], timeline, turningPoint: turningPoint(timeline, 0, 0), damageByRound, rounds: 4 }, 0, "Blurred Monk");
  assert.deepEqual(rows.map((row) => row.round), [1, 2, 4]);
  assert.equal(rows.find((row) => row.key).round, 2);
  assert.equal(rows.at(-1).delta, "K.O.");
  assert.match(rows[0].text, /You dealt 2, Blurred Monk dealt 4\./);
  assert.deepEqual(turningPointRows({ winner: null, seats: [{ id: 0 }, { id: 1 }], timeline: [], turningPoint: null, damageByRound: [], rounds: 0 }, 0, "X"), [], "an empty log has no rows");
  for (const row of rows) assert.doesNotMatch(row.text, /DDB-|\bundefined\b/);
});

test("one receipt: a verdict's own pay folds into the result's total, Merit stated once", async () => {
  const { combinePayrolls } = await import("../../app/result/payroll-combine.ts");
  const slip = (merit, extra = {}) => ({ eligible: true, reason: null, lines: [{ id: `line-${merit}`, merit }], merit, tickets: 0, stubs: 0, levelBefore: 2, levelAfter: 2, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] }, ...extra });
  const total = combinePayrolls([slip(120, { stubs: 1 }), slip(60, { tickets: 1, levelAfter: 3, levels: [{ level: 3, rewards: [] }] }), null]);
  assert.equal(total.merit, 180);
  assert.equal(total.tickets, 1);
  assert.equal(total.stubs, 1);
  assert.equal(total.levelBefore, 2);
  assert.equal(total.levelAfter, 3, "a level reached by the fee is still a Promoted line");
  assert.equal(total.lines.length, 2);
  assert.equal(combinePayrolls([slip(50)]).merit, 50);
  const refused = { ...slip(0), eligible: false, reason: "too-short" };
  assert.equal(combinePayrolls([refused]).reason, "too-short", "nothing paid: the refusal is kept");
  assert.equal(combinePayrolls([refused, slip(40)]).merit, 40);
  for (const file of ["app/today/job-verdict.tsx", "app/today/quarterly-review-panel.tsx"]) assert.match(read(file), /<FoldPay /, `${file} folds its pay into the result`);
});

test("the Instant Replay opened from a result leads back to it", () => {
  const result = read("app/result/match-result.tsx");
  assert.match(result, /keepResultFor\(code, saved, move\)/);
  const replay = read("app/replay/replay-page.tsx");
  assert.match(replay, /Back to the result/);
  assert.match(replay, /openFinishedResult\(backTo\)/, "the way back reopens the finished save, as the Auto card does: no beat, nothing paid twice");
  assert.match(read("app/result/match-result.tsx"), /<CardPicture card=\{bestCard/, "the best card wears the face the mat gives it");
});

test("the K.O. Poster tile is offered at any seat count: the poster draws the knockout's two fighters", () => {
  const result = read("app/result/match-result.tsx");
  assert.match(result, /comic: Boolean\(story\),/);
  assert.match(result, /sheet === "comic" && story && <TopLayer/);
  // A Free-for-All knockout can name seat 2 or later; the poster picks its seats (tests/result/ko-poster.test.mjs).
  assert.match(read("app/replay/ko-comic.tsx"), /posterSeats\(game\.players\.length, story, human\)/);
});
