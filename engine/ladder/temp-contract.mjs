// The Temp contract (idea 1, the Hiring Round): a Corporate Ladder run start where you draft a temp deck and fight
// until three hires or two warning slips. It sits on the F3 draft run (engine/run/draft.mjs): 8 picks of 1-of-3 from
// the cards a deck may hold at the table, chosen by card data. Each bout's opponent drafts too, with the judgement of
// the bout's difficulty. Every bout is a real engine match on the shared mat; this module only deals it and files it.
//
// Framework-free and deterministic: a contract is plain JSON, every function returns a new contract, and the same seed
// always deals the same offers, opponents, opponent decks and bout seeds. Nothing here reads a card's ID or name: the
// pool is a data filter and the opponents' picks are judged on printed data (Fighting Points cost, rarity).
import { abandonDraftRun, createDraftRun, draftPool, draftRunProblems, draftSeatPosition, marketDraftFilter, offerFor, pickCard, recordBout as recordDraftBout } from "../run/draft.mjs";
import { stepRng } from "../run/seeds.mjs";
import { ideaPay, ideaRule } from "../economy/earn-rules.mjs";

export const TEMP_CONTRACT_VERSION = 1;
/** The match event kind a Temp contract bout is filed under (app/result/match-events.ts). */
export const TEMP_CONTRACT_EVENT_KIND = "temp-contract";

/** The bout's difficulty climbs with the hires made: the first interview is easy, the last one is with the Master. */
export const DIFFICULTY_BY_HIRES = Object.freeze(["student", "certified", "master"]);
/** How often an opponent at each difficulty takes the strongest card of its offer (else it takes one at random). */
const SHARP_PICK_SHARE = Object.freeze({ student: 0, certified: 0.5, master: 1 });
const RARITY_RANK = Object.freeze({ Common: 0, Uncommon: 1, Rare: 2, Epic: 3, Legendary: 4 });

// Salts that keep each stream apart from the draft's offers and from each other.
/** A fresh non-zero 31-bit seed from a stream. */
const seedFrom = (rng) => ((rng.next() * 2 ** 31) >>> 0) || 1;

const SALT = Object.freeze({ opponent: 0x7e01, opponentDraft: 0x7e02, opponentPick: 0x7e03, boutSeed: 0x7e04 });

/**
 * @typedef {import("../run/draft.mjs").DraftRun} DraftRun
 * @typedef {{ at: number, opponentId: string, won: boolean, auto: boolean }} TempBout
 * @typedef {{ version: number, id: string, fighterId: string, seed: number, day: number, fullPay: boolean, draft: DraftRun, bouts: TempBout[] }} TempContract
 * @typedef {{ catalogId: string, cardType?: string, deck?: string, edition?: string, fpCost?: number, rarity?: string }} PoolCard
 * @typedef {{ cards: PoolCard[], definition: object }} TempData
 */

/** The cards a temp may be offered: the table's Market decks, in this printing. */
export const tempContractFilter = (definition) => marketDraftFilter(definition, { editions: ["second-printing"] });

/** The fighters who may take a contract or sit across from one: every Character, in catalog order. */
export const contractFighters = (cards) => cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);

/**
 * Starts a contract. `day` is the local day number it was signed on; `fullPay` says whether its hires pay in full
 * (the daily full-pay cap, tempPayFor below, decides it when the contract is signed).
 */
export function newTempContract({ cards, definition }, { id, fighterId, seed, day = 0, fullPay = true }) {
  if (!contractFighters(cards).includes(fighterId)) throw new Error(`${fighterId} is not a fighter`);
  const draft = createDraftRun(cards, { seed, filter: tempContractFilter(definition) });
  return { version: TEMP_CONTRACT_VERSION, id: String(id), fighterId, seed: draft.seed, day, fullPay: Boolean(fullPay), draft, bouts: [] };
}

/** Takes one card of the current offer. */
export const draftPick = (contract, { cards }, catalogId) => ({ ...contract, draft: pickCard(contract.draft, cards, catalogId) });

export const hiresOf = (contract) => contract.draft.wins;
export const slipsOf = (contract) => contract.draft.strikes;
/** "drafting" | "fighting" | "won" | "lost" */
export const contractStatus = (contract) => contract.draft.status;
export const contractOver = (contract) => contract.draft.status === "won" || contract.draft.status === "lost";

/** The difficulty of the next bout: it climbs with each hire. */
export const boutDifficulty = (contract) => DIFFICULTY_BY_HIRES[Math.min(hiresOf(contract), DIFFICULTY_BY_HIRES.length - 1)];

/** The opponent at bout `at`: a seeded fighter other than yours, and not the one you just met. */
export function opponentAt(contract, { cards }, at = contract.bouts.length) {
  const others = contractFighters(cards).filter((id) => id !== contract.fighterId);
  const last = at > 0 ? opponentAt(contract, { cards }, at - 1) : null;
  const choices = others.length > 1 ? others.filter((id) => id !== last) : others;
  return stepRng(contract.seed, at, SALT.opponent).pick(choices);
}

/** The strongest card of an offer by printed data: the dearest Fighting Points cost, then the rarer card. */
function strongest(offer, byId) {
  const score = (id) => { const card = byId.get(id) ?? {}; return (Number.isFinite(card.fpCost) ? card.fpCost : 0) * 10 + (RARITY_RANK[card.rarity] ?? 0); };
  return offer.reduce((best, id) => (score(id) > score(best) ? id : best), offer[0]);
}

/**
 * The opponent's temp deck at bout `at`: the same number of 1-of-3 picks from the same pool, taken with the judgement
 * of the bout's difficulty (a Student picks at random, a Master always takes the strongest card on offer).
 */
export function opponentDraft(contract, { cards }, at = contract.bouts.length, difficulty = boutDifficulty(contract)) {
  const pool = draftPool(cards, contract.draft.filter);
  const byId = new Map(cards.map((card) => [card.catalogId, card]));
  const seed = seedFrom(stepRng(contract.seed, at, SALT.opponentDraft));
  const judgement = stepRng(contract.seed, at, SALT.opponentPick);
  const sharp = SHARP_PICK_SHARE[difficulty] ?? 0;
  const picks = [];
  for (let step = 0; step < contract.draft.rules.picks; step += 1) {
    const offer = offerFor(pool, seed, step, contract.draft.rules.offerSize);
    picks.push(judgement.next() < sharp ? strongest(offer, byId) : offer[Math.floor(judgement.next() * offer.length)]);
  }
  return picks;
}

/** The match event of bout `at`: the mat files and pays it under this, and the contract finds its result by the id. */
export const boutEvent = (contract, at = contract.bouts.length) => ({ kind: TEMP_CONTRACT_EVENT_KIND, id: `${contract.id}:${at}` });

/** Reads a bout event id back: the contract id and the bout number, or null when it is not a Temp contract's. */
export function parseBoutId(id) {
  const match = /^(.+):(\d+)$/.exec(String(id ?? ""));
  return match ? { contractId: match[1], at: Number(match[2]) } : null;
}

/** The Quick Duel setup of the next bout: both drafted decks as seat positions, on the mat like any other bout. */
export function tempBoutSetup(contract, data) {
  if (contractStatus(contract) !== "fighting") throw new Error(`No bout is open: the contract is ${contractStatus(contract)}`);
  const at = contract.bouts.length;
  const difficulty = boutDifficulty(contract);
  return {
    fighterId: contract.fighterId,
    opponentId: opponentAt(contract, data, at),
    seed: seedFrom(stepRng(contract.seed, at, SALT.boutSeed)),
    difficulty,
    position: { seats: [draftSeatPosition(contract.draft), { deck: opponentDraft(contract, data, at, difficulty) }] },
    event: boutEvent(contract, at),
  };
}

/**
 * Files bout `at` once: a win is a hire, a loss a warning slip. A result for a bout already filed (a second tab, a
 * reload) or for a contract that is over returns the contract unchanged.
 */
export function fileTempBout(contract, { at, won, opponentId, auto = false }) {
  if (contractStatus(contract) !== "fighting" || at !== contract.bouts.length) return contract;
  const draft = recordDraftBout(contract.draft, won ? "win" : "loss");
  return { ...contract, draft, bouts: [...contract.bouts, { at, opponentId, won: Boolean(won), auto: Boolean(auto) }] };
}

/** Walking out of a contract counts as a warning slip and ends it (F3: abandon = strike). */
export const abandonTempContract = (contract) => (contractOver(contract) ? contract : { ...contract, draft: abandonDraftRun(contract.draft) });

// ---------- Keeping a drafted card ----------

/**
 * How many hires let the player keep one drafted card when the contract ends: content/packs.json earnRules.ideas
 * "hiring-round" `keepCardAfterWins` (owner, Dec 17: "after 2 or more wins, keep one drafted card"). 0 keeps nothing.
 */
export function keepRule(earnRules) {
  const rule = ideaRule(earnRules, HIRING_ROUND_RULE);
  const afterWins = Number(rule?.keepCardAfterWins);
  return { afterWins: Number.isInteger(afterWins) && afterWins > 0 ? afterWins : 0 };
}

/** Whether this finished contract may still keep a card: enough hires, and none kept yet. */
export const canKeepCard = (contract, rule) => rule.afterWins > 0 && contractOver(contract) && hiresOf(contract) >= rule.afterWins && !contract.kept;

/** The contract with `catalogId` kept: a card it drafted, once. Anything else returns the contract unchanged. */
export const keepCard = (contract, catalogId) => (contract.kept || !contract.draft.picks.includes(catalogId) ? contract : { ...contract, kept: catalogId });

// ---------- Pay ----------

/** The idea's id in content/packs.json earnRules.ideas (lane 21, F5): the one earn-rule reader pays it. */
export const HIRING_ROUND_RULE = "hiring-round";

/** The pay rule with everything off: what a missing or switched-off rule reads as. */
export const NO_TEMP_PAY = Object.freeze({ perHireMerit: 0, fullPayContractsPerDay: 0, overCapShare: 0 });

/** The hire pay rule in words-ready numbers, read through the one earn-rule reader (engine/economy/earn-rules.mjs). */
export function tempPayRule(earnRules) {
  const rule = ideaRule(earnRules, HIRING_ROUND_RULE);
  if (!rule) return NO_TEMP_PAY;
  const whole = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  const share = Number.isFinite(rule.afterFullPayShare) ? Math.min(1, Math.max(0, rule.afterFullPayShare)) : 0;
  return { perHireMerit: whole(rule.grants?.merit), fullPayContractsPerDay: whole(rule.fullPayPerDay), overCapShare: share };
}

/** Whether a contract signed now pays in full: the first `fullPayContractsPerDay` contracts signed on a day do. */
export const signsAtFullPay = (rule, contractsSignedToday) => contractsSignedToday < rule.fullPayContractsPerDay;

/**
 * The Merit one hire pays on this contract, from the one earn-rule reader: the full rate for a contract signed under
 * the day's full-pay cap, its afterFullPayShare past it, nothing for a rule that is off.
 */
export const hireMerit = (earnRules, contract) => ideaPay(earnRules, HIRING_ROUND_RULE, { fullPaidToday: contract.fullPay ? 0 : Number.POSITIVE_INFINITY }).merit ?? 0;

/** The receipt id of one hire's pay, so a hire is paid once however often it is filed. */
export const hireReceiptId = (contract, at) => `temp-contract:${contract.id}:${at}`;

/**
 * How many other contracts were already hired at full pay on `day`, counted from the career's own filed receipts (never
 * from the contract record, which a player can edit): the first contracts paid on a day, in filing order, are the
 * full-pay ones. A contract already paid today keeps its place. `dayOf(at)`: a receipt time's local day.
 */
export function fullPaidContractsToday(receipts, contractId, day, dayOf) {
  const order = [];
  for (const receipt of receipts ?? []) {
    if (receipt?.mode !== `idea:${HIRING_ROUND_RULE}` || typeof receipt.matchId !== "string" || dayOf(receipt.at) !== day) continue;
    const id = receipt.matchId.split(":")[1];
    if (!order.includes(id)) order.push(id);
  }
  const place = order.indexOf(String(contractId));
  return place >= 0 ? place : order.length;
}

// ---------- The saved record ----------

/**
 * The saved record: the open contract (or null), the contracts signed per day (the full-pay cap) and the player's
 * record (contracts finished, cleared, hires made).
 * @typedef {{ version: number, contract: TempContract | null, signed: { day: number, count: number }, record: { contracts: number, cleared: number, hires: number } }} TempContractSave
 */
export const EMPTY_TEMP_SAVE = Object.freeze({ version: TEMP_CONTRACT_VERSION, contract: null, signed: Object.freeze({ day: -1, count: 0 }), record: Object.freeze({ contracts: 0, cleared: 0, hires: 0 }) });

/** Problems with a stored contract; an empty list means it is well formed. */
export function tempContractProblems(contract) {
  if (!contract || typeof contract !== "object") return ["not an object"];
  const problems = [];
  if (contract.version !== TEMP_CONTRACT_VERSION) problems.push(`version ${contract.version} is not ${TEMP_CONTRACT_VERSION}`);
  if (typeof contract.id !== "string" || !contract.id) problems.push("id is not text");
  if (typeof contract.fighterId !== "string") problems.push("fighterId is not a Catalog ID");
  if (!Array.isArray(contract.bouts)) problems.push("bouts is not a list");
  problems.push(...draftRunProblems(contract.draft).map((problem) => `draft: ${problem}`));
  if (contract.kept !== undefined && !(typeof contract.kept === "string" && contract.draft?.picks?.includes(contract.kept))) problems.push("kept is not a drafted card");
  return problems;
}

const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

/** Reads a stored record: anything malformed falls back to the empty record (an unreadable contract is dropped). */
export function readTempSave(saved) {
  if (!saved || typeof saved !== "object") return EMPTY_TEMP_SAVE;
  const contract = saved.contract && tempContractProblems(saved.contract).length === 0 ? saved.contract : null;
  const signed = { day: Number.isInteger(saved.signed?.day) ? saved.signed.day : -1, count: count(saved.signed?.count) };
  const record = { contracts: count(saved.record?.contracts), cleared: count(saved.record?.cleared), hires: count(saved.record?.hires) };
  return { version: TEMP_CONTRACT_VERSION, contract, signed, record };
}

/** Contracts already signed on `day` (the full-pay cap's count). */
export const signedOn = (save, day) => (save.signed.day === day ? save.signed.count : 0);

/** The record after signing a contract on `day`. */
export const withSigned = (save, contract) => ({ ...save, contract, signed: { day: contract.day, count: signedOn(save, contract.day) + 1 } });

/** The record after `next` replaces the open contract: a contract that just ended is counted once. */
export function withContract(save, next) {
  const before = save.contract;
  const ended = next && contractOver(next) && !(before && before.id === next.id && contractOver(before));
  if (!ended) return { ...save, contract: next };
  const record = { contracts: save.record.contracts + 1, cleared: save.record.cleared + (contractStatus(next) === "won" ? 1 : 0), hires: save.record.hires + hiresOf(next) };
  return { ...save, contract: next, record };
}
