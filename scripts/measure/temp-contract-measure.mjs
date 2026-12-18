// Temp contract pay measure (lane 28, idea 1 Hiring Round): plays seeded contracts on the real engine session the mat
// uses (app/mat/engine-session.ts), both decks drafted by engine/ladder/temp-contract.mjs, and sets the per-hire Merit
// so a 3-hire contract earns about what the Corporate Ladder pays per minute (scripts/measure/progression-measure.mjs).
// The bouts themselves pay as ordinary matches (content/packs.json earnRules.matchResults, through the real economy);
// the hire pay is the top-up. Minutes use progression-measure's SESSION: a match, a stop's worth of screens between
// bouts, and the draft (eight picks).
//
// Usage: node --experimental-strip-types --no-warnings scripts/measure/temp-contract-measure.mjs [--contracts=40] [--seed=1]
import "../../tests/equivalence/base-roster-pin.mjs";
import { createEconomy } from "../../engine/economy/collection.mjs";
import { loadEconomyInputs } from "../lib/economy-inputs.mjs";
import { modeRates, SESSION } from "./progression-measure.mjs";
import { computerController } from "../../engine/seat-control.mjs";
import { stepRng } from "../../engine/run/seeds.mjs";

const arg = (name, fallback) => Number(process.argv.find((value) => value.startsWith(`--${name}=`))?.split("=")[1] ?? fallback);
const CONTRACTS = arg("contracts", 40);
const BASE_SEED = arg("seed", 1);
/** Eight picks of one of three, read and chosen on a phone: about twenty seconds each. */
const DRAFT_MINUTES = 8 * (20 / 60);
/** The player stand-in drafts and plays with Certified judgement (progression-measure: a typical player at Certified). */
const PLAYER_LEVEL = "certified";

const { EngineSession } = await import("../../app/mat/engine-session.ts");
const { playOut } = await import("../../app/mat/play-out.ts");
const store = await import("../../app/ladder/hiring/temp-contract-store.ts");
EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const data = store.tempData();
const byId = new Map(data.cards.map((card) => [card.catalogId, card]));
const dearest = (offer) => offer.reduce((best, id) => ((byId.get(id)?.fpCost ?? 0) > (byId.get(best)?.fpCost ?? 0) ? id : best), offer[0]);

/** One contract played to its end: its bouts as { won } in order. */
function playContract(index) {
  const seed = stepRng(BASE_SEED, index, 0x51).next() * 2 ** 31 >>> 0 || 1;
  const fighters = store.contractFighters(data.cards);
  let contract = store.newTempContract(data, { id: `sim-${index}`, fighterId: fighters[index % fighters.length], seed });
  const judgement = stepRng(seed, 0, 0x52);
  while (store.contractStatus(contract) === "drafting") {
    const offer = contract.draft.offer;
    contract = store.draftPick(contract, data, judgement.next() < 0.5 ? dearest(offer) : offer[Math.floor(judgement.next() * offer.length)]);
  }
  while (store.contractStatus(contract) === "fighting") {
    const launch = store.boutLaunch(contract);
    const session = playOut({ mode: launch.mode, seed: launch.seed, fighters: [launch.fighterId, launch.opponentId], humanSeats: [], controllers: [computerController({ level: PLAYER_LEVEL }), computerController({ level: launch.difficulty })], rulesVersion: "temp-contract-measure", table: launch.table, difficulty: launch.difficulty, position: launch.position, event: launch.event }, { limit: 3000 });
    contract = store.fileTempBout(contract, { at: contract.bouts.length, won: session.game.winner === 0, opponentId: launch.opponentId });
  }
  return contract;
}

const { packs, cards, stamps, options } = loadEconomyInputs();
const economy = createEconomy(packs, cards, stamps, options);
const ladderPerMinute = modeRates(economy, "ladder").paid / 60;

// Every bout filed through the real economy as the mat files it (an ordinary paying match), days turning over at the
// SESSION's minutes a day, so the first-win bonus lands as often as it does for the Ladder.
let state = economy.newCareer({ profileId: "sim", createdAt: "2027-01-01T00:00:00Z", rngSeed: BASE_SEED });
let minutes = 0;
let serial = 0;
const results = [];
for (let index = 0; index < CONTRACTS; index += 1) {
  const contract = playContract(index);
  let pay = 0;
  let spent = DRAFT_MINUTES;
  for (const bout of contract.bouts) {
    const day = Math.floor((minutes + spent) / SESSION.minutesPerDay);
    const before = economy.lifetimeMerit(state);
    const receipt = { matchId: `temp-${serial += 1}`, mode: "quick-duel", table: "vs-bots", event: "temp-contract", result: bout.won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: SESSION.promotions, opponents: 1, day, at: null };
    state = economy.applyMatchResult(state, receipt).state;
    pay += economy.lifetimeMerit(state) - before;
    spent += SESSION.matchMinutes + SESSION.ladderStopMinutes;
  }
  minutes += spent;
  results.push({ hires: store.hiresOf(contract), slips: store.slipsOf(contract), bouts: contract.bouts.length, pay, minutes: spent });
}

const mean = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / Math.max(1, rows.length);
const cleared = results.filter((row) => row.hires >= 3);
// Per hire so that a cleared (3-hire) contract's Merit per minute matches the Ladder's.
const perHire = Math.max(0, Math.round((ladderPerMinute * mean(cleared, "minutes") - mean(cleared, "pay")) / 3));
const rate = (rows, hire) => rows.reduce((sum, row) => sum + row.pay + row.hires * hire, 0) / rows.reduce((sum, row) => sum + row.minutes, 0);

console.log(`Temp contract measure: ${CONTRACTS} seeded contracts (base seed ${BASE_SEED}), player stand-in at ${PLAYER_LEVEL}.`);
console.log(`  cleared (3 hires): ${cleared.length}/${CONTRACTS} · mean bouts ${mean(results, "bouts").toFixed(2)} · mean hires ${mean(results, "hires").toFixed(2)}`);
console.log(`  Corporate Ladder paid Merit per minute: ${ladderPerMinute.toFixed(2)}`);
console.log(`  a cleared contract: ${mean(cleared, "minutes").toFixed(1)} min, bouts pay ${mean(cleared, "pay").toFixed(0)} Merit as matches`);
console.log(`  per-hire Merit that matches the Ladder: ${perHire}`);
console.log(`  Merit per minute with it: cleared ${rate(cleared, perHire).toFixed(2)} · every contract ${rate(results, perHire).toFixed(2)} · without hire pay ${rate(results, 0).toFixed(2)}`);
