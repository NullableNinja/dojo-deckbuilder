// The Temp contract, app side: the save, the launch onto the real shared mat, filing a bout the mat finished, and the
// hire pay. Every rule (the draft, opponents and their drafts, the bout setup, the record, the pay arithmetic) lives in
// engine/ladder/temp-contract.mjs; this file adds only what needs the browser (storage, the career, the #play route).
import packsJson from "../../../content/packs.json" with { type: "json" };
import { careerStore, type Payroll } from "../../career/career.ts";
import { boutWinFiled } from "../../career/filed-match.ts";
import { EngineSession } from "../../mat/engine-session.ts";
import { OFFERS_AUTO, type LaunchRequest } from "../../play/launch-queue.ts";
import { saveStorage } from "../../platform/save-store.ts";
import { finishedBout } from "../../result/finished-bouts.ts";
import { filedNow, localDay, localDayNumber } from "../../today/local-day.ts";
import { openActivityBout } from "../../today/event-handoff.ts";
import { newRunSeed } from "../run-seeds.ts";
import { withEdition } from "../../play/editions.ts";
import { EDITION_POLICY, editionFor } from "../../play/edition-policy.ts";
import { readTempContracts, writeTempContracts } from "./temp-contract-save.ts";
import { collectionKey } from "../../collection/pack-reading.ts";
import {
  abandonTempContract, canKeepCard, contractStatus, draftPick, fileTempBout, fullPaidContractsToday, hireMerit, hireReceiptId, keepCard, keepRule, newTempContract,
  signedOn, signsAtFullPay, HIRING_ROUND_RULE, TEMP_CONTRACT_EVENT_KIND, tempBoutSetup, tempPayRule, withContract, withSigned,
  type TempContract, type TempContractSave, type TempData,
} from "../../../engine/ladder/temp-contract.mjs";
import { reportAudit } from "../../platform/internal-audit.ts";

export * from "../../../engine/ladder/temp-contract.mjs";
export { TEMP_CONTRACT_KEY } from "./temp-contract-record.ts";
export { readTempContracts } from "./temp-contract-save.ts";

/**
 * The table every Temp contract bout is dealt on: the Ladder's table in the printing the policy deals the Ladder, with
 * no Forge Five and no seat upgrades, because both decks are drafted (the same footing for both seats).
 */
export const TEMP_TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] as string[] }, editionFor("field-test", undefined, EDITION_POLICY, "quick-duel"));

/** The Second Printing's engine data: the cards a temp is offered and the Market decks they come from. */
export const tempData = (): TempData => EngineSession.secondPrintingData() as TempData;

/** The hire pay rule: content/packs.json earnRules.ideas "hiring-round" (lane 21, F5), off while it is switched off. */
export const TEMP_PAY = tempPayRule(packsJson.earnRules);

type Store = Pick<Storage, "getItem" | "setItem">;

/** Signs a new contract for `fighterId`; its hires pay in full while today's full-pay cap has room. */
export function signContract(fighterId: string, now = filedNow(), store: Store = saveStorage): TempContractSave {
  const saved = readTempContracts(store);
  const day = localDayNumber(now);
  const seed = newRunSeed();
  const contract = newTempContract(tempData(), { id: `tc-${seed.toString(36)}`, fighterId, seed, day, fullPay: signsAtFullPay(TEMP_PAY, signedOn(saved, day)) });
  return writeTempContracts(withSigned(saved, contract), store);
}

/** Saves the open contract's next state (a pick, a filed bout, walking out). */
export const saveContract = (next: TempContract | null, store: Store = saveStorage) => writeTempContracts(withContract(readTempContracts(store), next), store);

export const takePick = (contract: TempContract, catalogId: string) => saveContract(draftPick(contract, tempData(), catalogId));

/** The keep rule: content/packs.json earnRules.ideas "hiring-round" keepCardAfterWins (owner, Dec 17). */
export const TEMP_KEEP = keepRule(packsJson.earnRules);

/** A drafted card's collection key: temp decks are drafted from the Second Printing ("SP:" + catalog ID). */
export const keptCardKey = (catalogId: string) => collectionKey(catalogId, "second-printing");

/**
 * Keep one drafted card from a finished contract with enough hires: the card is filed into the collection through the
 * outside-a-booster door (careerStore.claimCard), then the choice is saved on the contract, so a contract keeps one
 * card. The stored contract is read again first, so a stale copy (a second tab, a slow tap) cannot keep a second card,
 * and the claim files under `temp-keep:<contract id>`, which the career keeps once across installs.
 * Returns the claim's refusal ("owned", "not-collectible", "claimed", "no-career"), "not-allowed", or null.
 */
export function keepDraftedCard(contract: TempContract, catalogId: string, claim: (catalogId: string, grantId: string) => { error: string | null } = (id, grantId) => careerStore.claimCard(id, { grantId }), store: Store = saveStorage): string | null {
  const stored = readTempContracts(store).contract;
  if (!stored || stored.id !== contract.id) return "not-allowed";
  if (!canKeepCard(stored, TEMP_KEEP) || keepCard(stored, catalogId) === stored) return "not-allowed";
  const claimed = claim(keptCardKey(catalogId), `temp-keep:${stored.id}`);
  if (claimed.error) return claimed.error;
  saveContract(keepCard(stored, catalogId), store);
  return null;
}
export const walkOut = (contract: TempContract) => saveContract(abandonTempContract(contract));
/** Clears a finished contract off the desk, keeping the record. */
export const closeContract = () => saveContract(null);

/** The Merit one hire pays on this contract (for the end card's words; the door below is what pays). */
export const hirePay = (contract: TempContract) => hireMerit(packsJson.earnRules, contract);

/**
 * Pays one hire through the career's reward door for idea pay (careerStore.fileIdeaPay): the rule, its daily full-pay
 * cap and the practice gate are applied there, once per hire (its receipt id).
 */
export function payHire(contract: TempContract, at: number): Payroll {
  // The daily full-pay cap counts the career's filed hires today, not the contract record's own flag or counts.
  const receipts = careerStore.get().state?.receipts ?? [];
  const fullPaidToday = fullPaidContractsToday(receipts, contract.id, localDay(), (time: string | null) => (time ? localDay(new Date(time)) : null));
  // The record said full pay where the filed hires say the day's full-pay places are gone: the receipts decide.
  const cap = TEMP_PAY.fullPayContractsPerDay;
  if (contract.fullPay && cap > 0 && fullPaidToday >= cap) reportAudit("audit-hiring-tally");
  return careerStore.fileIdeaPay(HIRING_ROUND_RULE, hireReceiptId(contract, at), { fullPaidToday });
}

/** Whether a noted bout ended before payroll's minimum rounds, so the career filed nothing for it (content/packs.json). */
const tooShortToFile = (bout: { rounds?: number }) => (bout.rounds ?? Infinity) < packsJson.earnRules.eligibility.minimumCompletedRounds;

/**
 * Files the open bout if the mat finished it (app/result/finished-bouts.ts notes every special match the moment it
 * ends): a win is a hire and is paid, a loss a warning slip. Returns the record, changed or not.
 */
export function fileFinishedBout(store: Store = saveStorage): TempContractSave {
  const saved = readTempContracts(store);
  const contract = saved.contract;
  if (!contract || contractStatus(contract) !== "fighting") return saved;
  const at = contract.bouts.length;
  const bout = finishedBout(TEMP_CONTRACT_EVENT_KIND, `${contract.id}:${at}`);
  if (!bout || bout.winner === null) return saved;
  const won = bout.winner === bout.human;
  const setup = tempBoutSetup(contract, tempData());
  // A win counts (and the hire pays) only when the career filed the bout as won, its receipt under the match the note
  // names: a restarted bout's reshuffled seed included. An unverified win leaves the contract where it is.
  const verified = !won || boutWinFiled(bout, { mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId] });
  if (!verified) {
    // A K.O. before the minimum rounds is no contest: payroll files nothing for it, so it is neither a hire nor a
    // slip and the bout is fought again. Only a win that should have been filed is an audit finding.
    if (!tooShortToFile(bout)) reportAudit("audit-unfiled-bout");
    return saved;
  }
  const next = fileTempBout(contract, { at, won, opponentId: setup.opponentId });
  if (won) payHire(next, at);
  return writeTempContracts(withContract(saved, next), store);
}

/**
 * The next bout as a mat launch: the real shared mat, both drafted decks as seat positions, Auto offered (the host's
 * Auto and Take over) or, with `onAuto`, started on Auto in the player's style.
 */
export function boutLaunch(contract: TempContract, { onAuto = false } = {}) {
  const setup = tempBoutSetup(contract, tempData());
  return { mode: "quick-duel", fighterId: setup.fighterId, opponentId: setup.opponentId, seed: setup.seed, table: TEMP_TABLE, difficulty: setup.difficulty, event: setup.event, position: setup.position, auto: onAuto ? { ...OFFERS_AUTO, start: {} } : OFFERS_AUTO } satisfies LaunchRequest;
}

export function fightBout(contract: TempContract, options: { onAuto?: boolean } = {}) {
  return openActivityBout(boutLaunch(contract, options), { beforeOpen: () => {
    const current = readTempContracts().contract;
    return current?.id === contract.id && current.bouts.length === contract.bouts.length && contractStatus(current) === "fighting";
  } });
}
