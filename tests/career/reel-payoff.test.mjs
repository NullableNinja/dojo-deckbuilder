// The reel's payoff beat (docs/decisions/gold-stars/reel-payoff.md): what a watched bout did for its fighter, shown on
// the reel's finished frame. It reads the filing (or the Ladder's forecast of it) and files nothing itself; a seal is
// counted once; only what moved is drawn; it plays inside the end beat; with motion off it is drawn finished.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const { setSaveBackend } = await import("../../app/platform/save-store.ts");
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), key: (index) => [...data.keys()][index] ?? null, get length() { return data.size; } }; };
setSaveBackend("local", memory);

const { sealTick, payrollStars, levelRun, payoffOf, previewSealStep } = await import("../../app/career/reel-payoff.ts");
const { payoffSentence, sealWords, levelWords } = await import("../../app/career/reel-payoff-model.ts");
const { GOLD_STAR_REWARD } = await import("../../app/career/career.ts");
const { readPersonnel, recordPersonnel, sealStepOf, emptyPersonnel, fileMatch } = await import("../../app/career/personnel.ts");
const { chainFiling } = await import("../../app/mat/auto-continue.ts");
const React = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { ReelPayoff } = await import("../../app/mat/reel-payoff.tsx");

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const record = (matches, wins, fastestWin = null) => ({ matches, wins, damage: 0, biggest: 0, fastestWin, cards: {}, lastPlayed: "", payGrade: 0 });
const step = (before, after) => ({ fighter: "F", before, after });
const PROGRESS = (merit) => ({ level: 1 + Math.floor(merit / 100), into: merit % 100, span: 100 });
const payroll = (merit, levels = []) => ({ eligible: true, merit, counted: merit, meritFromTickets: 0, levels, levelBefore: 1, levelAfter: 1, lines: [], tickets: 0, stubs: 0, reason: null, stubsExchanged: 0, ticketsConverted: 0, unlocked: { characters: [], bosses: [] } });
const FIGHTER = "DDB-CHR-CORE-001";
const match = (id, won) => ({ id, saved: { setup: { fighters: [FIGHTER, "DDB-CHR-CORE-006"], table: {} }, decisions: [] }, events: [], winner: won ? 0 : 1, rounds: 8, seat: 0, at: "2026-12-22T10:00:00.000Z" });

test("the seal line moves the first seal still to earn, and says when it is earned", () => {
  assert.deepEqual(sealTick(step(undefined, record(1, 0))), { name: "Bronze Seal", from: 0, to: 1, of: 3, unit: "matches", earned: false });
  assert.deepEqual(sealTick(step(record(2, 1), record(3, 2))), { name: "Bronze Seal", from: 2, to: 3, of: 3, unit: "matches", earned: true });
  assert.deepEqual(sealTick(step(record(6, 3), record(7, 4))), { name: "Silver Seal", from: 3, to: 4, of: 5, unit: "wins", earned: false });
  // Twelve wins already, none inside 6 rounds: the first fast win earns the Gold Seal with its count unchanged.
  assert.deepEqual(sealTick(step(record(20, 14, 8), record(21, 15, 5))), { name: "Gold Seal", from: 12, to: 12, of: 12, unit: "wins", earned: true });
  assert.equal(sealTick(step(record(20, 14, 8), record(21, 15, 7))), null, "a slow win with the count full moves nothing");
  const full = sealTick(step(record(14, 11, 8), record(15, 12, 9)));
  assert.deepEqual(full, { name: "Gold Seal", from: 11, to: 12, of: 12, unit: "wins", earned: false, needs: "a win inside 6 rounds" }, "the twelfth win, but slow: says what is missing");
  assert.equal(payoffSentence({ fighter: "Parry", seal: full, stars: 0, level: null }), "Parry: Gold Seal, 12 of 12 wins; it still needs a win inside 6 rounds.");
  assert.equal(sealTick(step(record(14, 11, 8), record(15, 12, 9))).needs, "a win inside 6 rounds");
  assert.equal(sealTick(step(record(14, 11, 4), record(15, 12, 4))).earned, true, "the twelfth win with a fast win already earns it");
  assert.equal(sealWords({ name: "Gold Seal", from: 12, to: 12, of: 12, unit: "wins" }), "Gold Seal · 12 of 12 wins");
  // A loss once Bronze is held moves no win: nothing to draw.
  assert.equal(sealTick(step(record(6, 3), record(7, 3))), null);
  assert.equal(sealWords({ name: "Silver Seal", from: 3, to: 4, of: 5, unit: "wins" }), "Silver Seal · 3 → 4 of 5 wins");
});

test("Gold Stars are the gold-star rewards of the levels the payroll crossed, the Workshop's own reward kind", () => {
  const upgrades = JSON.parse(read("content/fighter-upgrades.json"));
  assert.equal(GOLD_STAR_REWARD, upgrades.material.id);
  assert.equal(payrollStars(payroll(50)), 0);
  assert.equal(payrollStars(payroll(50, [{ level: 12, rewards: [{ kind: "gold-star" }, { kind: "booster-ticket", count: 2 }] }, { level: 12, quarter: 25, rewards: [{ kind: "gold-star", count: 2 }] }])), 3);
});

test("the level bar runs from the Merit before the bout to the Merit after it, and a level-up says so", () => {
  assert.deepEqual(levelRun(payroll(30), 250, PROGRESS), { from: { level: 3, pct: 20 }, to: { level: 3, pct: 50 } });
  const up = levelRun(payroll(30), 310, PROGRESS);
  assert.deepEqual(up, { from: { level: 3, pct: 80 }, to: { level: 4, pct: 10 } });
  assert.equal(levelWords(up), "CL 3 → 4", "the badge's short form (NM-1)");
  assert.equal(levelWords(up, 3), "CL 3", "mid-beat, the level it is filling");
  assert.equal(levelRun(payroll(0), 310, PROGRESS), null);
  const TOP = (merit) => ({ ...PROGRESS(merit), maxed: merit >= 200 });
  assert.equal(levelRun(payroll(30), 260, TOP), null, "a career at the top level has no bar to move");
  assert.equal(levelRun(payroll(30), 210, TOP).to.level, 3, "reaching the top level still shows");
  assert.equal(levelRun({ ...payroll(30), eligible: false }, 310, PROGRESS), null);
});

test("a payoff draws only what moved, and nothing when nothing did", () => {
  assert.equal(payoffOf({ name: "Parry", payroll: null, step: null, meritAfter: 0, progressOf: PROGRESS }), null);
  assert.equal(payoffOf({ name: "Parry", payroll: { ...payroll(40), eligible: false }, step: step(record(6, 3), record(7, 3)), meritAfter: 0, progressOf: PROGRESS }), null);
  const sealOnly = payoffOf({ name: "Parry", payroll: null, step: step(record(1, 0), record(2, 0)), meritAfter: 0, progressOf: PROGRESS });
  assert.deepEqual({ seal: sealOnly.seal.to, stars: sealOnly.stars, level: sealOnly.level }, { seal: 2, stars: 0, level: null });
  const all = payoffOf({ name: "Auntie Parry", payroll: payroll(30, [{ level: 4, rewards: [{ kind: "gold-star" }] }]), step: step(record(2, 1), record(3, 2)), meritAfter: 310, progressOf: PROGRESS });
  assert.equal(payoffSentence(all), "Auntie Parry: Bronze Seal earned, 3 of 3 matches. One Gold Star. Clearance Level 4.");
  const levelOnly = payoffOf({ name: "Parry", payroll: payroll(30), step: null, meritAfter: 250, progressOf: PROGRESS });
  assert.equal(payoffSentence(levelOnly), "Parry: Clearance Level 3, 50% of the way to the next.");
});

test("filing returns the step it made, once: the same match filed again makes none, and a preview writes nothing", () => {
  const before = readPersonnel();
  const preview = previewSealStep(match("m-1", true));
  assert.equal(readPersonnel(), before, "a preview writes nothing");
  const filed = recordPersonnel(match("m-1", true));
  assert.deepEqual(filed, preview, "the preview is what filing does");
  assert.deepEqual({ before: filed.before, matches: filed.after.matches, wins: filed.after.wins }, { before: undefined, matches: 1, wins: 1 });
  assert.equal(recordPersonnel(match("m-1", true)), null, "a match is counted once");
  assert.equal(sealStepOf(emptyPersonnel(), emptyPersonnel()), null);
  const empty = emptyPersonnel();
  const after = fileMatch(empty, match("m-3", false));
  assert.equal(sealStepOf(empty, after).after.matches, 1);
  assert.equal(sealStepOf(after, fileMatch(after, match("m-3", false))), null, "the same match again files nothing");
});

test("a grudge match on orders files nothing, so its reel has no payoff; an unpaid one files no Personnel", () => {
  const session = { setup: { fighters: [FIGHTER, "X"], seed: 1, mode: "ladder" }, save: () => ({ setup: { fighters: [FIGHTER, "X"] }, decisions: [] }), game: { events: [], winner: 0, round: 4 } };
  assert.equal(chainFiling({ receipt: { event: "ladder-grudge" }, session }, false, "now"), null);
  const unpaid = chainFiling({ receipt: { event: "ladder" }, session }, true, "now");
  assert.equal(unpaid.personnel, null);
  assert.equal(unpaid.options.unpaid, true);
});

test("the payoff plays inside the end beat: it is done before an Auto reel closes, and with motion off it is drawn finished", () => {
  const source = read("app/mat/reel-payoff.tsx");
  const done = Number(source.match(/done: (\d+)/)[1]);
  assert.ok(done <= 1200, "about 1.2 s at most");
  assert.ok(done < 1400, "inside the 1.4 s an Auto reel waits after its stamp");
  assert.match(source, /cardMotionDisabled\(\) \? "done"/);
  const markup = renderToStaticMarkup(React.createElement(ReelPayoff, { payoff: { fighter: "Parry", seal: { name: "Bronze Seal", from: 2, to: 3, of: 3, unit: "matches", earned: true }, stars: 1, level: { from: { level: 3, pct: 80 }, to: { level: 4, pct: 10 } } } }));
  assert.match(markup, /aria-hidden="true"/, "the drawing is hidden; the host says the sentence");
  assert.match(markup, /Bronze Seal · 2 → 3 of 3 matches/, "its first layout is the finished one, so its height is held before the beat plays");
  assert.match(markup, /Earned/);
  assert.match(markup, /\+1 Gold Star/);
  const css = read("app/mat/reel-payoff.css");
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /:root\[data-motion="reduced"\] \.reel-payoff \*/, "and the in-app Reduce motion setting");
  assert.doesNotMatch(css.replace(/\/\*[^]*?\*\//g, ""), /--pf-guard|green/i, "brass certifies, never green");
  for (const size of css.matchAll(/(\d+(?:\.\d+)?)px\/|font-size: (\d+)px|font: \d+ (\d+)px/g)) assert.ok(Number(size[1] ?? size[2] ?? size[3]) >= 12, `12px floor: ${size[0]}`);
});

test("wiring: one component on every reel, fed by the filing or its forecast, never a second filing", () => {
  const dialog = read("app/mat/bout-reel-dialog.tsx");
  assert.match(dialog, /const paidOff = stamped && !onBreak \? payoff : null;/, "drawn once the finish is stamped");
  assert.match(dialog, /aria-live="polite">\{stamped && !onBreak \? \[stampSaid, paidOff && payoffSentence\(paidOff\)(?:, [^\]]*nextFightWords\(closeAfterMs\))?\]\.filter\(Boolean\)\.join\(" "\) : ""\}/, "one polite sentence, in a region that stays mounted, with any stamp words first (and an Auto reel's next-fight notice last, A11Y-D26)");
  assert.match(dialog, /\{finished && !onBreak && payoff && <ReelPayoff payoff=\{payoff\} waiting=\{!stamped\} \/>\}/, "laid out from the finish beat, shown at the stamp");
  const slot = read("app/ladder/ladder-reel-slot.tsx");
  assert.match(slot, /stampSaid=\{reelStampWords\(merit\)\}/, "the Ladder's Merit words join the one sentence");
  assert.doesNotMatch(slot, /role="status">\{reelStampWords/, "and have no region of their own");
  const dock = read("app/mat/live-bout-dock.tsx");
  assert.match(dock, /filedPayoff\(.*finishedBout\.filed\?\.payroll.*finishedBout\.filed\?\.seal/);
  assert.match(read("app/result/match-filing.ts"), /const seal = filesPersonnel\(session\.setup\) \? deps\.recordPersonnel\(session, resultId\) : null;/);
  const ladder = read("app/ladder/ladder-auto-battle.ts");
  assert.match(ladder, /forecastPayoff\(name, forecast, previewSealStep\(personnelMatch\(bout\)\)\)/, "the stop reel forecasts the Personnel entry it files");
  assert.match(ladder, /setStamp\(stopReelForecast\(pending\.bout, pending\.rival, verdict\(\)/, "the hook runs the exported forecast the forecast test checks");
  assert.match(ladder, /recordPersonnel\(personnelMatch\(bout\)\)/, "the preview and the filing are the same Personnel entry");
  const chain = read("app/mat/use-auto-continue.ts");
  assert.match(chain, /chainFiling\(prepared\.played/, "the chain's forecast is built as its filing is");
  assert.match(chain, /setWorked\(\{ reel, payoff: chainReelPayoff\(prepared, verdict\(\)/, "and the hook runs the exported forecast the forecast test checks");
  assert.match(chain, /const watch = watchOf\(seen\.current, reel\);/, "and with the same watch verdict");
  assert.match(read("app/ladder/ladder-reel-slot.tsx"), /payoff=\{chain\.payoff\}/);
  const story = read("app/story/story-watch.tsx");
  assert.match(story, /filedPayoff\(fighters\[0\]\.name, filed\.payroll, filed\.seal\)/, "Ringside reads what its last-beat filing returned");
  assert.match(story, /payoff=\{payoff\}/);
  assert.match(read("app/story/story-play.tsx"), /const seal = recordFiling\(result\.filing \?\? null\);[\s\S]*?return \{ payroll, seal \};/, "fileAuto hands back the step it filed");
  for (const path of ["app/career/reel-payoff.ts", "app/mat/reel-payoff.tsx", "app/career/reel-payoff-model.ts"]) assert.doesNotMatch(read(path), /fileResult\(|recordPersonnel\(|recordFiling\(|fileIdeaPay\(/, `${path} files nothing`);
});
