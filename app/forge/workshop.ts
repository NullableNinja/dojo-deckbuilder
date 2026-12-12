// The Forge's Workshop: Gold Stars and what they buy (docs/card-forge-v5-plan.md part B). Framework-free, so
// Node tests it: every change is a pure function from one workshop record to the next, and storage lives in
// app/forge/workshop-store.ts.
//
// The Gold Star wallet is a ledger, never a bare counter, so a save can be checked and a retired upgrade refunded:
//   - earned: one Gold Star per `gold-star` reward on the Clearance Level track at or below the player's level
//     (content/packs.json; derived from Merit, so a player already past a level has its Gold Star), plus each grant
//     recorded by source (Story Mode v2 files one per completed chapter or arc; a source pays once);
//   - spent: each spend recorded as { kind, target, option, at }; a spend whose upgrade the rules no longer offer is
//     refunded on read.
// What a Gold Star buys is data (content/fighter-upgrades.json): a Field Commendation for one fighter (one option, changed
// for free between matches) or a refinement of one Market card the player owns (+1 Attack Power or +1 Guard on their
// copies, for good). Who may take which option is read from the fighter's printed data (whether it has a Belt-gated
// ability), never from its ID or name. Refinements are Second Printing cards (docs/gold-stars-sp.md): the cards a match
// deals now, read from app/data/refinable-cards.json and owned under their collection key ("SP:" + catalog ID).
import upgradesJson from "../../content/fighter-upgrades.json" with { type: "json" };
import cardsJson from "../data/cards.json" with { type: "json" };
import refinableJson from "../data/refinable-cards.json" with { type: "json" };
import cardEffectsJson from "../data/card-effects.json" with { type: "json" };
import definitionJson from "../data/game-definition.json" with { type: "json" };
import { economy, type CareerState } from "../career/career.ts";

// ---------- The rules (content/fighter-upgrades.json) ----------

type CommendationEffect = { kind: string; amount?: number; [key: string]: unknown };
type CommendationOption = { id: string; label: string; line: string; requires?: "beltAbility" | "noBeltAbility"; effect: CommendationEffect };
type RefinementOption = { id: string; subtype: string; stat: string; amount: number; line: string };
/** A seeded probe result: win-rate points gained, its 95% margin, and the seeds it was measured on. */
type Measurement = { seeds: number; change: number; margin: number };
type UpgradeRules = {
  material: { id: string; name: string; plural: string; summary: string };
  sizeLimit: { winRatePoints: number; probe: string };
  fighterCommendation: { name: string; price: number; options: CommendationOption[] };
  cardRefinement: { name: string; price: number; perCard: number; maxPerMatch: number; printing: string; eligible: { decks: string; subtypes: string[] }; options: RefinementOption[]; openingRow: boolean };
  sources: { kind: string; note: string }[];
  measured: {
    method: string;
    options: Record<string, Record<"first" | "second", Measurement>>;
    stack: { note: string; refinements: number } & Record<"first" | "second", Measurement & { commendation: number }>;
  };
};
export const UPGRADE_RULES = upgradesJson as unknown as UpgradeRules;
/** The career reward kind that grants Gold Stars (content/packs.json, and Story Mode v2's own data). */
const STAMP_REWARD = UPGRADE_RULES.material.id;

type PrintedCard = { catalogId: string; name: string; cardType: string; subtype?: string; deck: string; fpCost?: number | string; zone?: string; stats?: Record<string, string>; rulesText?: string | null };
const CARDS = (cardsJson as unknown as { cards: PrintedCard[] }).cards;
/** The Second Printing's dealt Market cards of a refinable subtype (scripts/build/build-refinable-cards.mjs). */
const REFINABLE = refinableJson as unknown as { edition: string; keyPrefix: string; cards: PrintedCard[] };
const EFFECTS = (cardEffectsJson as unknown as { cards: Record<string, { effects?: { resolver?: string }[] }> }).cards;
const DEFINITION = definitionJson as unknown as { economy: { market: { decks: string[] } }; progression: { greenAbility?: { resolverNamespace: string } } };

// ---------- The record ----------

type StampGrant = { source: string; count: number; at: string | null };
type StampSpend = { kind: "commendation" | "refinement"; target: string; option: string; at: string; visit?: string };
type Refinement = { catalogId: string; option: string; at: string };
/**
 * `commendations`: the option each opened fighter carries, by catalog ID. `upgradesOn`: the Play setup's "My
 * upgrades" switch (off: a printed-stat match).
 */
/**
 * `v`: 1, refinements filed on First Printing cards; 2, refinements on Second Printing cards (reprintRefinements has run).
 * `reprint`: what that one-time check kept and returned, for the receipts.
 */
export type Workshop = { v: WorkshopVersion; grants: StampGrant[]; spends: StampSpend[]; commendations: Record<string, string>; refinements: Refinement[]; upgradesOn: boolean; reprint?: Reprint };
type WorkshopVersion = 1 | 2;
/** The Workshop version whose refinements name Second Printing cards. */
export const REPRINTED: WorkshopVersion = 2;
type Reprint = { kept: string[]; returned: string[] };

export const emptyWorkshop = (): Workshop => ({ v: REPRINTED, grants: [], spends: [], commendations: {}, refinements: [], upgradesOn: true });

const isText = (value: unknown, max = 96): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
const MAX_ENTRIES = 512;

/** A stored record made safe: anything malformed is dropped, never guessed. */
export function cleanWorkshop(raw: unknown): Workshop {
  const source = (raw && typeof raw === "object" ? raw : {}) as Partial<Workshop>;
  const list = <T>(value: unknown, keep: (entry: Record<string, unknown>) => T | null) => (Array.isArray(value) ? value : []).slice(0, MAX_ENTRIES).flatMap((entry) => {
    const kept = entry && typeof entry === "object" ? keep(entry as Record<string, unknown>) : null;
    return kept ? [kept] : [];
  });
  const grants = list(source.grants, (entry) => isText(entry.source) && Number.isInteger(entry.count) && Number(entry.count) > 0 && Number(entry.count) <= 10
    ? { source: entry.source as string, count: entry.count as number, at: isText(entry.at, 40) ? entry.at as string : null } : null);
  const spends = list(source.spends, (entry) => (entry.kind === "commendation" || entry.kind === "refinement") && isText(entry.target) && isText(entry.option, 40) && isText(entry.at, 40)
    ? { kind: entry.kind, target: entry.target as string, option: entry.option as string, at: entry.at as string } as StampSpend : null);
  const refinements = list(source.refinements, (entry) => isText(entry.catalogId) && isText(entry.option, 40) && isText(entry.at, 40)
    ? { catalogId: entry.catalogId as string, option: entry.option as string, at: entry.at as string } : null);
  // An upgrade stands only on a Gold Star spent for it: a record that lists one without its spend loses it, never gains it.
  const paidFor = (kind: StampSpend["kind"], target: string) => spends.some((spend) => spend.kind === kind && spend.target === target);
  const commendations = Object.fromEntries(Object.entries(source.commendations && typeof source.commendations === "object" ? source.commendations : {})
    .filter(([fighter, option]) => isText(fighter) && isText(option, 40) && paidFor("commendation", fighter)));
  const paidRefinements = refinements.filter((entry) => paidFor("refinement", entry.catalogId));
  const ids = (value: unknown) => (Array.isArray(value) ? value : []).filter((id): id is string => isText(id)).slice(0, MAX_ENTRIES);
  const reprint = source.reprint && typeof source.reprint === "object" ? { kept: ids(source.reprint.kept), returned: ids(source.reprint.returned) } : undefined;
  const cleaned: Workshop = { v: source.v === REPRINTED ? REPRINTED : 1, grants: uniqueBy(grants, (grant) => grant.source), spends, commendations, refinements: uniqueBy(paidRefinements, (entry) => entry.catalogId), upgradesOn: source.upgradesOn !== false, ...(reprint ? { reprint } : {}) };
  return reprintRefinements(cleaned);
}

/**
 * The one-time move of a First Printing Workshop onto the Second Printing (content/fighter-upgrades.json
 * `cardRefinement.reprint`): each refinement is checked against the Second Printing card with the same catalog ID. It is
 * kept when that card is a dealt Market card of the same subtype printing the same stat (the same option); otherwise its
 * spend is removed, so its Gold Star is back in the wallet, and it is listed under `returned`. Nothing else changes:
 * Gold Stars earned, commendations and the switch are untouched. Idempotent: a version 2 record is returned as it is.
 */
export function reprintRefinements(workshop: Workshop): Workshop {
  if (workshop.v === REPRINTED) return workshop;
  const stands = (entry: Refinement) => refinableById().get(entry.catalogId)?.option.id === entry.option;
  const kept = workshop.refinements.filter(stands);
  const returned = workshop.refinements.filter((entry) => !stands(entry)).map((entry) => entry.catalogId);
  const gone = new Set(returned);
  const spends = workshop.spends.filter((spend) => !(spend.kind === "refinement" && gone.has(spend.target)));
  return { ...workshop, v: REPRINTED, spends, refinements: kept, reprint: { kept: kept.map((entry) => entry.catalogId), returned } };
}

function uniqueBy<T>(entries: T[], key: (entry: T) => string) {
  const seen = new Set<string>();
  return entries.filter((entry) => { const id = key(entry); if (seen.has(id)) return false; seen.add(id); return true; });
}

// ---------- Fighters and options ----------

/** Whether a fighter has a Belt-gated ability: an effect in the greenAbility resolver namespace, from its printed data. */
export function hasBeltAbility(fighterId: string) {
  const namespace = DEFINITION.progression.greenAbility?.resolverNamespace;
  return Boolean(namespace) && (EFFECTS[fighterId]?.effects ?? []).some((effect) => String(effect.resolver ?? "").startsWith(namespace as string));
}

/** The commendation options this fighter can take (Conditioning, and Fast-tracked or Second Wind). */
export function commendationOptions(fighterId: string): CommendationOption[] {
  const belt = hasBeltAbility(fighterId);
  return UPGRADE_RULES.fighterCommendation.options.filter((option) => !option.requires || (option.requires === "beltAbility") === belt);
}
export const fighterCards = () => CARDS.filter((card) => card.cardType === "Character");
const fighterExists = (fighterId: string) => CARDS.some((card) => card.cardType === "Character" && card.catalogId === fighterId);

/** The option a fighter carries, or null: not opened, or an option the rules no longer offer it. */
export function fighterCommendation(workshop: Workshop, fighterId: string): CommendationOption | null {
  const id = workshop.commendations[fighterId];
  return commendationOptions(fighterId).find((option) => option.id === id) ?? null;
}

// ---------- Cards that can be refined ----------

export type RefinableCard = { card: PrintedCard; option: RefinementOption; stat: number };
const MARKET_DECKS = new Set(DEFINITION.economy.market.decks);
const refinementFor = (card: PrintedCard) => UPGRADE_RULES.cardRefinement.options.find((option) => option.subtype === card.subtype && card.stats?.[option.stat] !== undefined) ?? null;

/** A card's collection key in the printing refinements are made on ("SP:" + catalog ID): what ownership is checked by. */
export const refinementKey = (catalogId: string) => `${REFINABLE.keyPrefix}${catalogId}`;

/**
 * The printed Market cards a refinement may take: Second Printing Attacks and Defenses the engine deals (their whole
 * program runs) that print the stat the option raises. Starter cards, Bad Habits, Locations, bosses and forged cards
 * are never in the Market decks, so they are never offered.
 */
export function refinableCards(): RefinableCard[] {
  if (REFINABLE.edition !== UPGRADE_RULES.cardRefinement.printing) return [];
  return REFINABLE.cards.flatMap((card) => {
    const option = MARKET_DECKS.has(card.deck) && UPGRADE_RULES.cardRefinement.eligible.subtypes.includes(String(card.subtype)) ? refinementFor(card) : null;
    return option ? [{ card, option, stat: Number(card.stats?.[option.stat]) || 0 }] : [];
  });
}
let refinableIndex: Map<string, RefinableCard> | null = null;
const refinableById = () => refinableIndex ??= new Map(refinableCards().map((entry) => [entry.card.catalogId, entry]));
/** The refinable card with this catalog ID, or null. */
export const refinableCard = (catalogId: string) => refinableById().get(catalogId) ?? null;

/** The refinement a card carries, with its card and option, or null when the rules no longer offer it. */
export function cardRefinement(workshop: Workshop, catalogId: string) {
  const record = workshop.refinements.find((entry) => entry.catalogId === catalogId);
  const refinable = record ? refinableById().get(catalogId) : null;
  return record && refinable && refinable.option.id === record.option ? { record, ...refinable } : null;
}

// ---------- The wallet ----------

/** Gold Stars the Clearance Level track has granted this career: one per reward at or below its level (all, when everything is unlocked). */
export function levelStamps(state: CareerState | null): { level: number; quarter: number | null; count: number }[] {
  // Level-ups the career holds and the quarter milestones it has claimed (engine/economy/collection.mjs earnedTrackRewards).
  return economy.earnedTrackRewards(state).filter((reward) => reward.kind === STAMP_REWARD).map((reward) => ({ level: reward.level, quarter: reward.quarter, count: reward.count ?? 1 }));
}

/** Gold Stars completed booster series have granted this career: their `gold-star` completion rewards. */
function seriesStamps(state: CareerState | null): { series: string; name: string; count: number }[] {
  if (!state) return [];
  return economy.seriesStatus(state).filter((series) => series.complete).flatMap((series) => series.rewards
    .filter((reward) => reward.kind === STAMP_REWARD).map((reward) => ({ series: series.id, name: series.name, count: reward.count ?? 1 })));
}

/** The Clearance Levels that grant a Gold Star, in order. */
export const stampLevels = () => economy.levels.flatMap((entry) => entry.rewards.some((reward) => reward.kind === STAMP_REWARD) ? [entry.level] : []);

/** Whether a spend still buys something the rules offer (a retired upgrade is refunded). */
function spendStands(spend: StampSpend) {
  if (spend.kind === "commendation") return fighterExists(spend.target);
  const refinable = refinableById().get(spend.target);
  return Boolean(refinable && refinable.option.id === spend.option);
}

export type Receipt = { label: string; change: number; at: string | null };
/** `unpaid`: spends the Gold Stars earned do not cover (a hand-edited save, or a career with fewer levels than before). */
export type StampWallet = { earned: number; spent: number; refunded: number; unpaid: number; balance: number; receipts: Receipt[] };

const priceOf = (spend: StampSpend) => spend.kind === "commendation" ? UPGRADE_RULES.fighterCommendation.price : UPGRADE_RULES.cardRefinement.price;
const earnedStamps = (workshop: Workshop, state: CareerState | null) =>
  [...levelStamps(state), ...seriesStamps(state)].reduce((sum, entry) => sum + entry.count, 0) + workshop.grants.reduce((sum, grant) => sum + grant.count, 0);

/** The standing spends the Gold Stars earned pay for, oldest first: a spend past what was earned pays for nothing. */
function paidSpends(workshop: Workshop, earned: number) {
  let left = earned;
  return workshop.spends.filter(spendStands).filter((spend) => {
    if (priceOf(spend) > left) return false;
    left -= priceOf(spend);
    return true;
  });
}

/**
 * What the player's matches carry: only the upgrades a Gold Star the career earned paid for. An upgrade whose spend the
 * Gold Stars do not cover sits out (it is kept, and plays again once enough Gold Stars are earned), so a record can never
 * carry more than its Gold Stars bought.
 */
export function paidUpgrades(workshop: Workshop, state: CareerState | null): Pick<Workshop, "commendations" | "refinements" | "upgradesOn"> {
  const paid = paidSpends(workshop, earnedStamps(workshop, state));
  const covered = (kind: StampSpend["kind"], target: string) => paid.some((spend) => spend.kind === kind && spend.target === target);
  return {
    commendations: Object.fromEntries(Object.entries(workshop.commendations).filter(([fighter]) => covered("commendation", fighter))),
    refinements: workshop.refinements.filter((entry) => covered("refinement", entry.catalogId)),
    upgradesOn: workshop.upgradesOn,
  };
}

const fighterName = (fighterId: string) => CARDS.find((card) => card.catalogId === fighterId)?.name ?? fighterId;
const cardName = (catalogId: string) => refinableById().get(catalogId)?.card.name ?? catalogId;
const grantLabel = (source: string) => source.startsWith("story:") ? `Story Mode: ${source.slice("story:".length).replaceAll("-", " ")}` : source;

/** The Gold Stars this career has: earned, spent, what was refunded, the balance, and one receipt per change (newest first). */
export function stampWallet(workshop: Workshop, state: CareerState | null): StampWallet {
  const levels = levelStamps(state);
  const earned = earnedStamps(workshop, state);
  const standing = workshop.spends.filter(spendStands);
  const refunded = workshop.spends.length - standing.length;
  const spent = standing.reduce((sum, spend) => sum + priceOf(spend), 0);
  const unpaid = standing.length - paidSpends(workshop, earned).length;
  const receipts: Receipt[] = [
    ...levels.map((entry) => ({ label: entry.quarter ? `Clearance Level ${entry.level}, ${entry.quarter}% milestone` : `Clearance Level ${entry.level}`, change: entry.count, at: null })),
    ...seriesStamps(state).map((entry) => ({ label: `Series complete: ${entry.name}`, change: entry.count, at: null })),
    ...workshop.grants.map((grant) => ({ label: grantLabel(grant.source), change: grant.count, at: grant.at })),
    ...workshop.spends.map((spend) => ({
      label: `${spend.kind === "commendation" ? `Field Commendation: ${fighterName(spend.target)}` : `Refined: ${cardName(spend.target)}`}${spendStands(spend) ? "" : " (retired, refunded)"}`,
      change: spendStands(spend) ? -priceOf(spend) : 0, at: spend.at,
    })),
    ...(workshop.reprint?.returned ?? []).map((catalogId) => ({ label: `Returned at the reprint: ${cardName(catalogId)} (its new card can't be improved)`, change: 0, at: null })),
  ];
  const when = (receipt: Receipt) => receipt.at ?? "";
  return { earned, spent, refunded, unpaid, balance: Math.max(0, earned - spent), receipts: receipts.sort((left, right) => when(right).localeCompare(when(left))) };
}

// ---------- Changes ----------

export type WorkshopResult = { workshop: Workshop; error: string | null };
const refuse = (workshop: Workshop, error: string): WorkshopResult => ({ workshop, error });

/** Record Gold Stars from a source (a Story Mode chapter or arc): each source pays once, however often it is reported. */
export function grantStamps(workshop: Workshop, source: string, count: number, at: string | null): WorkshopResult {
  if (!isText(source) || !Number.isInteger(count) || count < 1 || count > 10) return refuse(workshop, "That grant is not one the Workshop can file.");
  if (workshop.grants.some((grant) => grant.source === source)) return refuse(workshop, "Already filed.");
  return { workshop: { ...workshop, grants: [...workshop.grants, { source, count, at }] }, error: null };
}

/** Whether this fighter's commendation is open (a Gold Star was spent on it). */
export const commendationOpen = (workshop: Workshop, fighterId: string) => workshop.spends.some((spend) => spend.kind === "commendation" && spend.target === fighterId && spendStands(spend));

/** Spend a Gold Star to open a fighter's Field Commendation with this option. */
export function openCommendation(workshop: Workshop, wallet: StampWallet, fighterId: string, optionId: string, at: string, visit: string): WorkshopResult {
  if (!fighterExists(fighterId)) return refuse(workshop, "No such fighter.");
  if (commendationOpen(workshop, fighterId)) return chooseCommendation(workshop, fighterId, optionId);
  if (!commendationOptions(fighterId).some((option) => option.id === optionId)) return refuse(workshop, "That option is not open to this fighter.");
  if (wallet.balance < UPGRADE_RULES.fighterCommendation.price) return refuse(workshop, "You have no Gold Star to spend.");
  const spend: StampSpend = { kind: "commendation", target: fighterId, option: optionId, at, visit };
  return { workshop: { ...workshop, spends: [...workshop.spends, spend], commendations: { ...workshop.commendations, [fighterId]: optionId } }, error: null };
}

/** Change an open commendation's option: free, between matches (a match in progress keeps the one it started with). */
export function chooseCommendation(workshop: Workshop, fighterId: string, optionId: string): WorkshopResult {
  if (!commendationOpen(workshop, fighterId)) return refuse(workshop, "Open this fighter's Field Commendation first.");
  if (!commendationOptions(fighterId).some((option) => option.id === optionId)) return refuse(workshop, "That option is not open to this fighter.");
  return { workshop: { ...workshop, commendations: { ...workshop.commendations, [fighterId]: optionId } }, error: null };
}

/** Spend a Gold Star to refine a Market card the player owns (`owned` takes its collection key): once per card, for good. */
export function refineCard(workshop: Workshop, wallet: StampWallet, catalogId: string, owned: (key: string) => boolean, at: string, visit: string): WorkshopResult {
  const refinable = refinableById().get(catalogId);
  if (!refinable) return refuse(workshop, "Only Market Attacks and Defenses can be refined.");
  if (!owned(refinementKey(catalogId))) return refuse(workshop, "Collect this card first: only cards you own can be refined.");
  if (workshop.refinements.some((entry) => entry.catalogId === catalogId)) return refuse(workshop, "This card is already refined.");
  if (wallet.balance < UPGRADE_RULES.cardRefinement.price) return refuse(workshop, "You have no Gold Star to spend.");
  return {
    workshop: { ...workshop, spends: [...workshop.spends, { kind: "refinement", target: catalogId, option: refinable.option.id, at, visit }], refinements: [...workshop.refinements, { catalogId, option: refinable.option.id, at }] },
    error: null,
  };
}

/**
 * Carry this refined card first: a match carries refined cards in the record's order, as many as its Market has room
 * for (app/forge/workshop-table.ts), so the one the player picks leads. Free, like changing a commendation.
 */
export function carryFirst(workshop: Workshop, catalogId: string): WorkshopResult {
  const record = workshop.refinements.find((entry) => entry.catalogId === catalogId);
  if (!record) return refuse(workshop, "Refine this card first.");
  return { workshop: { ...workshop, refinements: [record, ...workshop.refinements.filter((entry) => entry !== record)] }, error: null };
}

/** Whether a spend can still be returned: in the same visit to the Workshop (after that it is permanent). */
export const returnable = (workshop: Workshop, kind: StampSpend["kind"], target: string, visit: string) => workshop.spends.some((spend) => spend.kind === kind && spend.target === target && spend.visit === visit);

/** Return a spend made in this visit, Gold Star back: a refinement is undone, a commendation closed. */
export function returnSpend(workshop: Workshop, kind: StampSpend["kind"], target: string, visit: string): WorkshopResult {
  if (!returnable(workshop, kind, target, visit)) return refuse(workshop, "Only a Gold Star spent in this visit can be returned.");
  const spends = workshop.spends.filter((spend) => !(spend.kind === kind && spend.target === target && spend.visit === visit));
  if (kind === "refinement") return { workshop: { ...workshop, spends, refinements: workshop.refinements.filter((entry) => entry.catalogId !== target) }, error: null };
  const { [target]: _closed, ...commendations } = workshop.commendations;
  return { workshop: { ...workshop, spends, commendations }, error: null };
}

/** A stored record keeps a spend's visit only while that visit lasts: on write it is dropped, so a reload makes it permanent. */
export const forStorage = (workshop: Workshop): Workshop => ({ ...workshop, spends: workshop.spends.map(({ visit: _visit, ...spend }) => spend) });

export const setUpgradesOn = (workshop: Workshop, on: boolean): Workshop => ({ ...workshop, upgradesOn: on });
