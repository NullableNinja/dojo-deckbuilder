// Measures the Auto battle styles (docs/auto-battle-plan.md §3.4): each style plays seat 0 on Auto against the same
// computer opponents, fighter pairs and seeds, on both printings, and the report prints what makes each style itself
// (attacks, Defense use, Focus, purchases, Combos, HP lost, wins) and checks every style's signature against Balanced.
//   npm run auto:styles [-- seeds [printing]]      e.g. npm run auto:styles -- 60 second
// tests/mat/auto-styles.test.mjs runs a smaller version, so a later bot change cannot quietly flatten the styles.
import { pathToFileURL } from "node:url";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";

export const PRINTINGS = ["first", "second"];
export const LEVELS = ["student", "certified", "master"];
const TABLE = { tempo: true, locations: true, balancedMarket: true };

/** A fixed list of fighter pairs, the same for every style. */
function fighterPairs() {
  const ids = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  return Array.from({ length: 6 }, (_, index) => [ids[(index * 3) % ids.length], ids[(index * 3 + 7) % ids.length]]);
}

/**
 * One seeded match with `style` on Auto in seat 0 against the computer at `level`, stepped one decision at a time so
 * the report sees what the table only shows in passing: the Focus seat 0 leaves at the end of each Ascend, and the
 * Defense windows in which it held a card that could block.
 */
export function playStyle({ style, level, printing, seed, fighters }) {
  EngineSession.cardPoolSource = () => null;
  EngineSession.careerSource = () => false;
  const table = printing === "second" ? { ...TABLE, printing: "combat-v3" } : TABLE;
  const session = new EngineSession({ mode: "quick-duel", seed, fighters, humanSeats: [0], rulesVersion: "auto-styles", difficulty: level, table });
  session.setController(0, { kind: "auto", style });
  const watch = { ascendFocus: [], defenseWindows: 0, defended: 0 };
  let ascending = null;
  for (let guard = 0; guard < 20000 && !session.over; guard += 1) {
    const { game } = session;
    const pending = game.pendingChoice;
    const inOwnAscend = !pending && game.activePlayer === 0 && game.phase === "Ascend";
    if (inOwnAscend) ascending = game.players[0].focus;
    const cardWindow = pending?.playerId === 0 && pending.kind === "defense" && pending.options.some((option) => option.id !== "pass");
    const before = session.decisions.length;
    session.stepBots({ maxSteps: 1 });
    if (cardWindow && session.decisions.length > before) {
      watch.defenseWindows += 1;
      if (session.decisions[before].optionId !== "pass") watch.defended += 1;
    }
    const left = session.game.activePlayer !== 0 || session.game.phase !== "Ascend";
    if (ascending !== null && left) { watch.ascendFocus.push(ascending); ascending = null; }
    if (session.decisions.length === before && session.game.events.length === game.events.length && session.waitingOn() !== null) break;
  }
  return { session, watch };
}

/** A Combo learned with Focus (First Printing) or used (Second Printing: in Yell, after a Block, or as a Reversal). */
const isCombo = (decision, mark) => (decision.kind === "action" && ["learn-combo", "activate-combo"].includes(decision.action.type))
  || (decision.kind === "choice" && (String(decision.optionId).startsWith("combo:") || (mark.window === "combo-window" && decision.optionId !== "pass")));

const ZONES = ["hand", "deck", "discard", "played", "equipment", "destroyed"];
const ownedCard = (player, instanceId) => ZONES.flatMap((zone) => player[zone] ?? []).find((card) => card.instanceId === instanceId) ?? null;
/** A card bought for defence: a Defense, or Equipment that guards (printed data only). */
const isGuardCard = (card) => Boolean(card) && (card.subtype === "Defense" || card.details?.Type === "Defense" || ["Defense Equipment", "Gear"].includes(card.subtype));

/** What one finished match says about seat 0's play. */
export function matchFacts({ session, watch }) {
  const { game, decisions, marks } = session;
  const mine = decisions.map((decision, index) => ({ decision, mark: marks[index] })).filter(({ mark }) => mark.seat === 0);
  const actions = (type) => mine.filter(({ decision }) => decision.kind === "action" && decision.action.type === type).length;
  const windows = (kind) => mine.filter(({ mark }) => mark.window === kind);
  const incoming = game.events.filter((event) => event.type === "attack" && event.defender === 0);
  return {
    won: game.winner === 0 ? 1 : 0,
    rounds: game.round,
    turns: session.turnSplit(0).turns,
    attacks: actions("play-attack"),
    purchases: actions("purchase"),
    defenseWindows: watch.defenseWindows,
    defended: watch.defended,
    reactions: windows("reaction").filter(({ decision }) => decision.optionId !== "pass").length,
    combos: mine.filter(({ decision, mark }) => isCombo(decision, mark)).length,
    focusLeft: watch.ascendFocus.reduce((total, focus) => total + focus, 0),
    snapshots: watch.ascendFocus.length,
    hpLost: incoming.reduce((total, event) => total + Math.max(0, Number(event.damage) || 0), 0),
    incoming: incoming.length,
    guardBuys: mine.filter(({ decision }) => decision.kind === "action" && decision.action.type === "purchase" && isGuardCard(ownedCard(game.players[0], decision.action.cardId))).length,
  };
}

const ratio = (top, bottom) => (bottom ? top / bottom : 0);
/** Win rates are whole games over seeds, so a gap of exactly 15 points can land a hair outside in floating point. */
const ROUNDING = 1e-9;

/** One row per style, printing and opponent level: the averages the acceptance table reads. */
export function measureStyles({ seeds = 60, printings = PRINTINGS, levels = LEVELS, styles = AUTO_STYLES.styles.map((style) => style.id) } = {}) {
  const pairs = fighterPairs();
  const rows = [];
  for (const printing of printings) for (const level of levels) for (const style of styles) {
    const total = { games: 0, won: 0, rounds: 0, turns: 0, attacks: 0, purchases: 0, defenseWindows: 0, defended: 0, reactions: 0, combos: 0, focusLeft: 0, snapshots: 0, hpLost: 0, incoming: 0, guardBuys: 0 };
    for (let index = 0; index < seeds; index += 1) {
      const facts = matchFacts(playStyle({ style, level, printing, seed: 1000 + index * 7919, fighters: pairs[index % pairs.length] }));
      total.games += 1;
      for (const key of Object.keys(facts)) total[key] += facts[key];
    }
    rows.push({
      printing, level, style,
      win: ratio(total.won, total.games),
      attacksPerTurn: ratio(total.attacks, total.turns),
      defenseUse: ratio(total.defended, total.defenseWindows),
      reactionsPerGame: ratio(total.reactions, total.games),
      purchasesPerTurn: ratio(total.purchases, total.turns),
      focusLeft: ratio(total.focusLeft, total.snapshots),
      combosPerGame: ratio(total.combos, total.games),
      hpLostPerRound: ratio(total.hpLost, total.rounds),
      damagePerHit: ratio(total.hpLost, total.incoming),
      guardShare: ratio(total.guardBuys, total.purchases),
      rounds: ratio(total.rounds, total.games),
    });
  }
  return rows;
}

/**
 * Combo-hunter is THE Combo style: of all the styles it learns or uses Combos most, and where Combos are learned with
 * Focus it learns at least one a game and half as many again as Balanced. (Lead, Dec 22: the signature, not Balanced's
 * own rate, which rose from 0.42 to 0.83 a game once the blind look-ahead weighed two deals;
 * docs/decisions/auto-rewards/auto-lookahead.md.)
 */
function comboSignature(printing, combos, styles, more) {
  const hunter = combos("combo-hunter");
  const detail = `${hunter.toFixed(2)} vs ${combos("balanced").toFixed(2)}`;
  const highest = [...styles].every((style) => style === "combo-hunter" || combos(style) < hunter);
  const best = [`${printing}: Combo-hunter's Combo rate is the highest of every style`, highest, [...styles].map((style) => `${style} ${combos(style).toFixed(2)}`).join(", ")];
  if (printing !== "first") return [[`${printing}: Combo-hunter uses Combos ≥ 5% more often`, more("combo-hunter", "combosPerGame", 0.05), detail], best];
  return [[`${printing}: Combo-hunter learns at least 1 Combo per game, and 1.5× Balanced`, hunter >= 1 && hunter >= 1.5 * combos("balanced"), detail], best];
}

/**
 * Every style's signature against Balanced on the same seeds (docs/auto-battle-plan.md §3.4, as tuned). Returns one
 * `{ check, pass, detail }` per rule. `margins: false` asks only for the direction (the test's small sample), and
 * `winBand: false` skips the win-rate rules, which a small sample is too noisy to judge.
 */
export function signatureChecks(rows, { winBand = true, margins = true } = {}) {
  const checks = [];
  const add = (check, pass, detail) => checks.push({ check, pass, detail });
  const pct = (value) => `${(value * 100).toFixed(0)}%`;
  const m = (value) => (margins ? value : 0);
  for (const printing of new Set(rows.map((row) => row.printing))) {
    const cells = (style) => rows.filter((row) => row.printing === printing && row.style === style);
    const mean = (style, key) => cells(style).reduce((total, row) => total + row[key], 0) / Math.max(1, cells(style).length);
    const versus = (style, key, digits = 2) => `${mean(style, key).toFixed(digits)} vs ${mean("balanced", key).toFixed(digits)}`;
    const share = (style, key) => `${pct(mean(style, key))} vs ${pct(mean("balanced", key))}`;
    const more = (style, key, ratio) => mean(style, key) > mean("balanced", key) * (1 + m(ratio));
    const points = (style, key) => mean(style, key) - mean("balanced", key);
    add(`${printing}: Offensive attacks per turn ≥ +10%`, more("offensive", "attacksPerTurn", 0.1), versus("offensive", "attacksPerTurn"));
    add(`${printing}: Offensive Defense use ≥ 10 points lower`, points("offensive", "defenseUse") < -m(0.1), share("offensive", "defenseUse"));
    // Balanced already blocks about nine windows in ten where it holds a Defense, so Defensive shows in what it buys.
    add(`${printing}: Defensive Defense use at least Balanced's`, points("defensive", "defenseUse") >= 0, share("defensive", "defenseUse"));
    add(`${printing}: Defensive buys guard ≥ 8 points more often`, points("defensive", "guardShare") > m(0.08), share("defensive", "guardShare"));
    add(`${printing}: Initiative (style id tempo) purchases per turn ≥ +5%`, more("tempo", "purchasesPerTurn", 0.05), versus("tempo", "purchasesPerTurn"));
    for (const check of comboSignature(printing, (style) => mean(style, "combosPerGame"), new Set(rows.filter((row) => row.printing === printing).map((row) => row.style)), more)) add(...check);
    if (!winBand) continue;
    for (const level of new Set(rows.map((row) => row.level))) {
      const balanced = rows.find((row) => row.printing === printing && row.level === level && row.style === "balanced");
      if (!balanced) continue;
      for (const row of rows.filter((entry) => entry.printing === printing && entry.level === level && entry.style !== "balanced")) {
        const gap = row.win - balanced.win;
        add(`${printing} vs ${level}: ${row.style} win rate within [Balanced − 15, Balanced + 5]`, gap >= -0.15 - ROUNDING && gap <= 0.05 + ROUNDING, `${pct(row.win)} vs ${pct(balanced.win)}`);
        if (level === "certified") add(`${printing} vs certified: ${row.style} wins at least 25%`, row.win >= 0.25, pct(row.win));
      }
    }
  }
  return checks;
}

function printRows(rows) {
  const header = ["printing", "vs", "style", "win", "atk/turn", "defended", "react/g", "buys/turn", "guard buys", "focus left", "combos/g", "dmg/attack", "hp lost/rd", "rounds"];
  console.log(header.join("\t"));
  for (const row of rows) {
    console.log([row.printing, row.level, row.style, `${(row.win * 100).toFixed(0)}%`, row.attacksPerTurn.toFixed(2), `${(row.defenseUse * 100).toFixed(0)}%`, row.reactionsPerGame.toFixed(2), row.purchasesPerTurn.toFixed(2), `${(row.guardShare * 100).toFixed(0)}%`, row.focusLeft.toFixed(2), row.combosPerGame.toFixed(2), row.damagePerHit.toFixed(2), row.hpLostPerRound.toFixed(2), row.rounds.toFixed(1)].join("\t"));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const seeds = Number(process.argv[2]) || 60;
  const printings = process.argv[3] ? [process.argv[3]] : PRINTINGS;
  const started = Date.now();
  const rows = measureStyles({ seeds, printings });
  printRows(rows);
  const checks = signatureChecks(rows);
  console.log("");
  for (const check of checks) console.log(`${check.pass ? "PASS" : "FAIL"}  ${check.check}  (${check.detail})`);
  console.log(`\n${checks.filter((check) => check.pass).length} of ${checks.length} checks pass · ${seeds} seeds per cell · ${((Date.now() - started) / 1000).toFixed(0)} s`);
  process.exitCode = checks.every((check) => check.pass) ? 0 : 1;
}
