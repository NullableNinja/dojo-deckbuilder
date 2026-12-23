#!/usr/bin/env node
// Screenshots of the inspect questions a seeded Quick Duel rarely deals (CARDS W2; docs/decisions/cards-printed-text-wins.md):
// "put the rest on the bottom in your choice of order" (the bottom-order question, and the mat just after the card taken is
// revealed) and a
// scene's "may inspect up to N" (Archive Basement's "Inspect how many?"). Each is reached in Node on the real engine and
// kept as the mat's own duel save, then opened on the built site with Resume and shot with shots.mjs's shoot(), at the
// sizes and themes asked, so the UX desk can check them on the mat.
//
//   npm run build
//   node --experimental-strip-types --no-warnings scripts/probes/order-question-shots.mjs --out shots/order-questions
//   (--sizes phone-390,desktop and --themes both by default; the other shots.mjs size and theme names work too)
//
// The questions are found by what the engine asks, never by a card's name or ID: the first Daily Bout rotation entry
// whose card asks seat 0 for a bottom order over two or more different cards, and the first seeded Quick Duel (with
// scenes) in which a scene asks seat 0 how many cards to inspect.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import rotation from "../../content/daily-bout-rotation.json" with { type: "json" };
import { EngineSession } from "../../app/mat/engine-session.ts";
import { RULES_REVISION } from "../../app/mat/resumable-save.ts";
import { challengeAt } from "../../app/today/daily-challenge.ts";
import { withEdition } from "../../app/play/editions.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";
import { challengeSetup } from "../lib/daily-proof.ts";
import { parseArgs, routeOf, shoot } from "./shots.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { loadPlaywright, serveDist, veteranSave } from "../measure/perf-audit.mjs";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const DECISION_BUDGET = 3000;
/** Two fighters of the catalog, in catalog order: the duel's seats. */
const FIGHTERS = (await loadSecondPrintingGameData()).cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const SCENE_SEEDS = 400;

/** The question waiting for seat 0, as the engine asks it. */
const request = (game) => (game.pendingChoice?.playerId === 0 ? game.pendingChoice.continuation : null);
const asksBottomOrder = (game) => Boolean(request(game)?.request?.deepestFirst) && new Set(game.pendingChoice.options.map((option) => option.label)).size > 1;
/** Seat 0 has just revealed the card an inspect took ("you may reveal 1 Attack and put it in your hand"). */
const revealedTakenCard = (game) => !game.pendingChoice && game.events.at(-1)?.type === "cards-revealed" && game.events.at(-1).player === 0 && game.events.at(-1).cards.length > 0;
const asksInspectCount = (game) => request(game)?.queue?.[0]?.op?.options?.upTo === true;

/** Plays seat 0 by the engine's default moves (taking `prefer` when it is legal) until `reached`, then keeps the save. */
function playTo(setup, reached, prefer = () => false) {
  const session = new EngineSession(setup);
  const game = session.game;
  for (let step = 0; step < DECISION_BUDGET && game.winner === null && !reached(game); step += 1) {
    if (!session.humanToAct()) { session.stepBots(1); continue; }
    if (game.pendingChoice?.playerId === 0) { session.choose(game.defaultChoice().optionId); continue; }
    const legal = session.legalFor(0);
    session.act(legal.find(prefer) ?? game.defaultAction(legal));
  }
  return reached(game) ? JSON.stringify(session.save()) : null;
}

/** The first Daily entry whose card, played by seat 0 whenever it can, reaches `reached`. */
function dailySave(reached, what) {
  for (const [cycle, entries] of rotation.cycles.entries()) for (const [index, [catalogId, typeId, attempt]] of entries.entries()) {
    const challenge = challengeAt(cycle, index, catalogId, typeId, attempt);
    const mine = (action) => String(action.cardId ?? "").startsWith(`${challenge.card.catalogId}#`);
    const save = playTo({ ...challengeSetup(challenge), humanSeats: [0], rulesVersion: RULES_REVISION }, reached, mine);
    if (save) return save;
  }
  throw new Error(`no Daily entry reaches ${what}`);
}

/** The first seeded Quick Duel with scenes in which a scene asks seat 0 how many cards to inspect. */
function inspectCountSave() {
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
  const fighters = FIGHTERS;
  for (let seed = 1; seed <= SCENE_SEEDS; seed += 1) {
    const save = playTo({ mode: "quick-duel", seed, fighters: fighters.slice(0, 2), humanSeats: [0], rulesVersion: RULES_REVISION, table, difficulty: "certified" }, asksInspectCount);
    if (save) return save;
  }
  throw new Error(`no seed of ${SCENE_SEEDS} reaches an inspect-count question`);
}

const opts = parseArgs(["--routes", "play", "--sizes", "phone-390,desktop", ...process.argv.slice(2), "--click", ':is(a,button):has-text("Resume")']);
opts.out = resolve(opts.out === "shots" ? "shots/order-questions" : opts.out);
mkdirSync(opts.out, { recursive: true });
const veteran = veteranSave();
const duelKey = saveKey("ddb-engine-duel");
const withDuel = (value) => ({ ...veteran, more: [...(veteran.more ?? []).filter((entry) => entry.key !== duelKey), { key: duelKey, value }] });
const scenes = [["bottom-order", dailySave(asksBottomOrder, "a bottom-order question")], ["taken-card-revealed", dailySave(revealedTakenCard, "a revealed taken card")], ["inspect-count", inspectCountSave()]];
const server = await serveDist(resolve(opts.dist));
const { chromium } = loadPlaywright();
const browser = await chromium.launch();
let failed = 0;
try {
  for (const [name, save] of scenes) for (const size of opts.sizes) for (const theme of opts.themes) {
    const shot = await shoot(browser, `${server.origin}${server.base}`, { route: routeOf("play"), size, theme, save: name, saved: withDuel(save), opts });
    if (shot.problems.length) failed += 1;
    console.log(`${shot.problems.length ? "✗" : "✓"} ${shot.file}${shot.problems.length ? `: ${shot.problems.join("; ")}` : ""}`);
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`${scenes.length * opts.sizes.length * opts.themes.length - failed} shots clean in ${opts.out}`);
if (failed) process.exit(1);
