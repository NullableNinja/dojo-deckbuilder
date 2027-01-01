// The Forge's Workshop: Gold Stars and what they buy (docs/design/gold-stars-fighter-track.md, docs/card-forge-v5-plan.md
// part B). Framework-free, so Node tests it: every change is a pure function from one workshop record to the next, and
// storage lives in app/forge/workshop-store.ts.
//
// The Gold Star wallet is a ledger, never a bare counter, so a save can be checked and a retired upgrade refunded:
//   - earned: one Gold Star per `gold-star` reward on the Clearance Level track at or below the player's level
//     (content/packs.json; derived from Merit, so a player already past a level has its Gold Star), plus each grant
//     recorded by source (Story Mode v2 files one per completed chapter or arc; a source pays once);
//   - spent: each spend recorded as { kind, target, option, at }; a spend whose upgrade the rules no longer offer is
//     refunded on read.
// What a Gold Star buys is data (content/fighter-upgrades.json): the next level of a fighter's Personnel Track (its own
// ladder of perks and looks, each level gated by the one before, its price and sometimes a Mastery seal) or a
// refinement of one Market card the player owns (+1 Attack Power or +1 Guard on their copies, for good). Refinements
// are Second Printing cards (docs/gold-stars-sp.md): the cards a match deals now, read from
// app/data/refinable-cards.json and owned under their collection key ("SP:" + catalog ID).
import upgradesJson from "../../content/fighter-upgrades.json" with { type: "json" };
import cardsJson from "../data/cards.json" with { type: "json" };
import refinableJson from "../data/refinable-cards.json" with { type: "json" };
import definitionJson from "../data/game-definition.json" with { type: "json" };
import { economy, type CareerState } from "../career/career.ts";
import { choiceIndex, choiceLevels, PICK_RECORDS, playedChoices, rankAt, recordOf, trackLevels, type PickRecord } from "./track-ladder.ts";

export { completesRank, nextRankAt, rankAt, specialtyStats, trackCosmetics, trackLevels, trackPerks, trackRanks, type RankInfo } from "./track-ladder.ts";

// ---------- The rules (content/fighter-upgrades.json) ----------

export type PerkEffect = { kind: string; amount?: number; [key: string]: unknown };
/** A Mastery seal a level asks for (app/career/personnel.ts sealsFor ids). */
export type SealId = "bronze" | "silver" | "gold";
/** One pick of a level that offers a choice (a Specialty): its `stat` ties it to the matching pick a later level doubles. */
export type TrackChoice = { id: string; label: string; stat: string; line: string; effect: PerkEffect };
export type TrackLevel = { level: number; rank: string; id: string; label: string; price: number; line: string; needs?: SealId; informationOnly?: boolean; effect?: PerkEffect; choices?: TrackChoice[]; upgrades?: string; cosmetic?: { slot: string; id: string; label: string; stamp?: boolean } };
/** A promotion rank: two track levels under one office title (docs/design/fighter-ranks-study.md). */
export type TrackRank = { id: string; title: string; line: string };
type RefinementOption = { id: string; subtype: string; stat: string; amount: number; line: string };
/** A seeded probe result: win-rate points gained, its 95% margin, and the seeds it was measured on. */
type Measurement = { seeds: number; change: number; margin: number };
export type UpgradeRules = {
  material: { id: string; name: string; plural: string; summary: string };
  sizeLimit: { refinementWinRatePoints: number; trackCeilingWinRate: number; probe: string };
  fighterTrack: { name: string; summary: string; distinctChoiceStats?: boolean; unranked: { title: string; line: string }; ranks: TrackRank[]; levels: TrackLevel[]; renamed?: Record<string, string> };
  cardRefinement: { name: string; price: number; perCard: number; maxPerMatch: number; printing: string; eligible: { decks: string; subtypes: string[] }; options: RefinementOption[]; openingRow: boolean };
  sources: { kind: string; note: string }[];
  measured: {
    method: string;
    options: Record<string, Record<string, Measurement>>;
  };
};
export const UPGRADE_RULES = upgradesJson as unknown as UpgradeRules;
/** The career reward kind that grants Gold Stars (content/packs.json, and Story Mode v2's own data). */
const STAMP_REWARD = UPGRADE_RULES.material.id;

type PrintedCard = { catalogId: string; name: string; cardType: string; subtype?: string; deck: string; fpCost?: number | string; zone?: string; stats?: Record<string, string>; rulesText?: string | null };
const CARDS = (cardsJson as unknown as { cards: PrintedCard[] }).cards;
/** The Second Printing's dealt Market cards of a refinable subtype (scripts/build/build-refinable-cards.mjs). */
const REFINABLE = refinableJson as unknown as { edition: string; keyPrefix: string; cards: PrintedCard[] };
const DEFINITION = definitionJson as unknown as { economy: { market: { decks: string[] } } };

// ---------- The record ----------

/** A grant from a source (a Story Mode chapter or arc). `fighter`: earmarked for that fighter's track only. */
type StampGrant = { source: string; count: number; at: string | null; fighter?: string };
/**
 * A Gold Star spend: a track level (`target` the fighter's catalog ID, `option` the level's id), a refinement, or a
 * Field Commendation from before the Personnel Track (retired: refunded on read).
 */
type StampSpend = { kind: "track" | "refinement" | "commendation"; target: string; option: string; at: string; visit?: string };
type Refinement = { catalogId: string; option: string; at: string };
/**
 * A spend returned in its visit (`at` the returned spend's own time): kept so a cloud merge never brings back a copy of
 * that spend another device still holds (the save manifest's Workshop tombstones). A later purchase of the same level or
 * card is a new spend and stands.
 */
type ReturnedSpend = { kind: StampSpend["kind"]; target: string; option: string; at: string };
/**
 * `specialties`: the Specialty each fighter plays (a choice's `stat`), by catalog ID; `crossTraining`: the same for the
 * track's second level with choices (GS-26: more max HP, or a stat the Specialty does not cover). `upgradesOn`: the Play setup's
 * "My upgrades" switch (off: a printed-stat match). `v`: 1, refinements filed on First Printing cards; 2, on Second
 * Printing cards (reprintRefinements has run). `reprint`: what that one-time check kept and returned, for the receipts.
 */
export type Workshop = { v: WorkshopVersion; grants: StampGrant[]; spends: StampSpend[]; returned: ReturnedSpend[]; specialties: Record<string, string>; crossTraining: Record<string, string>; refinements: Refinement[]; upgradesOn: boolean; reprint?: Reprint };
type WorkshopVersion = 1 | 2;
/** The Workshop version whose refinements name Second Printing cards. */
export const REPRINTED: WorkshopVersion = 2;
type Reprint = { kept: string[]; returned: string[] };

export const emptyWorkshop = (): Workshop => ({ v: REPRINTED, grants: [], spends: [], returned: [], specialties: {}, crossTraining: {}, refinements: [], upgradesOn: true });

const isText = (value: unknown, max = 96): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
const MAX_ENTRIES = 512;
/** The most Gold Stars one grant may carry (a Story case pays 8 and its arc 6). */
export const MAX_GRANT = 20;

type Dated = { at: string | null };
/**
 * At most MAX_ENTRIES of a list, in their stored order: the newest by `at` (an entry with no readable time counts as the
 * oldest). The newest, never the first: a merged list is not in time order, and the newest spend or returned spend is
 * the one a cap must not lose (a dropped tombstone would let another device's copy of its spend come back).
 */
function newestEntries<T extends Dated>(entries: T[]): T[] {
  if (entries.length <= MAX_ENTRIES) return entries;
  const timeOf = (entry: T) => { const time = Date.parse(entry.at ?? ""); return Number.isFinite(time) ? time : -Infinity; };
  const byAge = entries.map((entry, index) => ({ index, time: timeOf(entry) })).sort((left, right) => left.time - right.time || left.index - right.index);
  const kept = new Set(byAge.slice(-MAX_ENTRIES).map((entry) => entry.index));
  return entries.filter((_, index) => kept.has(index));
}

/** A stored record made safe: anything malformed is dropped, never guessed. */
export function cleanWorkshop(raw: unknown): Workshop {
  const source = (raw && typeof raw === "object" ? raw : {}) as Partial<Workshop>;
  const list = <T extends Dated>(value: unknown, keep: (entry: Record<string, unknown>) => T | null) => newestEntries((Array.isArray(value) ? value : []).flatMap((entry) => {
    const kept = entry && typeof entry === "object" ? keep(entry as Record<string, unknown>) : null;
    return kept ? [kept] : [];
  }));
  const grants = list(source.grants, (entry) => isText(entry.source) && Number.isInteger(entry.count) && Number(entry.count) > 0 && Number(entry.count) <= MAX_GRANT
    ? { source: entry.source as string, count: entry.count as number, at: isText(entry.at, 40) ? entry.at as string : null, ...(isText(entry.fighter) ? { fighter: entry.fighter as string } : {}) } : null);
  const spendOf = (entry: Record<string, unknown>) => (entry.kind === "track" || entry.kind === "refinement" || entry.kind === "commendation") && isText(entry.target) && isText(entry.option, 40) && isText(entry.at, 40)
    ? { kind: entry.kind, target: entry.target as string, option: renamedLevel(entry.kind, entry.option as string), at: entry.at as string } as StampSpend : null;
  // One spend per level or card, after renamed levels are read under their new id: a merge of an older build's copy
  // (the old id) with a newer one's (the new id) holds both, and the level is charged once.
  const spends = uniqueBy(list(source.spends, spendOf), (spend) => `${spend.kind}:${spend.target}:${spend.option}`);
  const returned = list(source.returned, spendOf);
  const refinements = list(source.refinements, (entry) => isText(entry.catalogId) && isText(entry.option, 40) && isText(entry.at, 40)
    ? { catalogId: entry.catalogId as string, option: entry.option as string, at: entry.at as string } : null);
  // An upgrade stands only on a Gold Star spent for it: a record that lists one without its spend loses it, never gains
  // it. A pick stands only while the fighter's track reaches its level (returnSpend's own rule), so a merge that
  // removes a returned level drops its pick too.
  const paidFor = (kind: StampSpend["kind"], target: string) => spends.some((spend) => spend.kind === kind && spend.target === target);
  const pickLevel = (record: PickRecord) => choiceLevels().find((level) => recordOf(level) === record)?.level ?? Infinity;
  const reaches = (fighter: string, level: number) => trackLevel({ spends }, fighter) >= level;
  const picks = (record: PickRecord) => Object.fromEntries(Object.entries(source[record] && typeof source[record] === "object" ? source[record] : {})
    .filter(([fighter, stat]) => isText(fighter) && isText(stat, 40) && reaches(fighter, pickLevel(record))));
  const paidRefinements = refinements.filter((entry) => paidFor("refinement", entry.catalogId));
  const ids = (value: unknown) => (Array.isArray(value) ? value : []).filter((id): id is string => isText(id)).slice(0, MAX_ENTRIES);
  const reprint = source.reprint && typeof source.reprint === "object" ? { kept: ids(source.reprint.kept), returned: ids(source.reprint.returned) } : undefined;
  const cleaned: Workshop = { v: source.v === REPRINTED ? REPRINTED : 1, grants: uniqueBy(grants, (grant) => grant.source), spends, returned, specialties: picks("specialties"), crossTraining: picks("crossTraining"), refinements: uniqueBy(paidRefinements, (entry) => entry.catalogId), upgradesOn: source.upgradesOn !== false, ...(reprint ? { reprint } : {}) };
  return reprintRefinements(cleaned);
}

/**
 * The one-time move of a First Printing Workshop onto the Second Printing (content/fighter-upgrades.json
 * `cardRefinement.reprint`): each refinement is checked against the Second Printing card with the same catalog ID. It is
 * kept when that card is a dealt Market card of the same subtype printing the same stat (the same option); otherwise its
 * spend is removed, so its Gold Star is back in the wallet, and it is listed under `returned`. Nothing else changes:
 * Gold Stars earned, track levels and the switch are untouched. Idempotent: a version 2 record is returned as it is.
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

// ---------- Fighters and their Personnel Track ----------

export const fighterCards = () => CARDS.filter((card) => card.cardType === "Character");
const fighterExists = (fighterId: string) => CARDS.some((card) => card.cardType === "Character" && card.catalogId === fighterId);

const levelById = (id: string) => trackLevels().find((level) => level.id === id) ?? null;
/**
 * A track spend filed under a level's old id is read under its new one (`fighterTrack.renamed`), so a fighter keeps
 * every level they bought when a level is redesigned in place: level N stays level N (the owner's rebuild, Dec 18).
 */
function renamedLevel(kind: unknown, option: string): string {
  return kind === "track" ? UPGRADE_RULES.fighterTrack.renamed?.[option] ?? option : option;
}

/** The highest level filed for a fighter: levels count only in order, each on a standing spend. 0 when none. */
export function trackLevel(workshop: Pick<Workshop, "spends">, fighterId: string) {
  const filed = new Set(workshop.spends.filter((spend) => spend.kind === "track" && spend.target === fighterId && spendStands(spend)).map((spend) => spend.option));
  let reached = 0;
  for (const level of trackLevels()) { if (!filed.has(level.id)) break; reached = level.level; }
  return reached;
}

/** The next level a fighter can file, or null at the top of the track. */
export const nextTrackLevel = (workshop: Workshop, fighterId: string) => trackLevels().find((level) => level.level === trackLevel(workshop, fighterId) + 1) ?? null;

const storedPicks = (workshop: Workshop, fighterId: string) => PICK_RECORDS.map((record) => workshop[record]?.[fighterId]);
const playedStat = (workshop: Workshop, fighterId: string, index: number) => playedChoices(storedPicks(workshop, fighterId))[index]?.stat ?? null;

/** The Specialty a fighter plays: the stat picked, or the first choice's until one is picked. */
export const specialtyOf = (workshop: Workshop, fighterId: string) => playedStat(workshop, fighterId, 0);

/** The Cross-Training a fighter plays: the stat picked, or more max HP until one is picked (GS-26). */
export const crossTrainingOf = (workshop: Workshop, fighterId: string) => playedStat(workshop, fighterId, 1);

/** The choices a level offers this fighter now: all of them, less any stat an earlier level with choices plays. */
export function openChoices(workshop: Workshop, fighterId: string, level: TrackLevel): TrackChoice[] {
  const index = choiceIndex(level);
  const earlier = new Set(playedChoices(storedPicks(workshop, fighterId)).slice(0, Math.max(0, index)).map((choice) => choice.stat));
  return (level.choices ?? []).filter((choice) => !earlier.has(choice.stat));
}

/** The pick a filed level with choices plays for this fighter. */
export const playedChoice = (workshop: Workshop, fighterId: string, level: TrackLevel) => playedChoices(storedPicks(workshop, fighterId))[choiceIndex(level)] ?? null;

/** What a filed level gives, as one line: its pick's label when it offers a choice. */
export function filedLabel(workshop: Workshop, fighterId: string, level: TrackLevel) {
  const choice = level.choices ? playedChoice(workshop, fighterId, level) : null;
  return choice ? `${level.label}: ${choice.label}` : level.label;
}

/** What a filed level does, as one line: its pick's line when it offers a choice. */
export function filedLine(workshop: Workshop, fighterId: string, level: TrackLevel) {
  return level.choices ? playedChoice(workshop, fighterId, level)?.line ?? level.line : level.line;
}

/** A fighter's rank, from their filed levels. */
export const rankOf = (workshop: Workshop, fighterId: string) => rankAt(trackLevel(workshop, fighterId));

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

/** Whether a spend still buys something the rules offer (a retired upgrade, a Field Commendation among them, is refunded). */
function spendStands(spend: StampSpend) {
  if (spend.kind === "commendation") return false;
  if (spend.kind === "track") return fighterExists(spend.target) && Boolean(levelById(spend.option));
  const refinable = refinableById().get(spend.target);
  return Boolean(refinable && refinable.option.id === spend.option);
}

export type Receipt = { label: string; change: number; at: string | null };
/** `unpaid`: spends the Gold Stars earned do not cover (a hand-edited save, or a career with fewer levels than before). */
/**
 * `balance`: Gold Stars spendable on anything. `earmarked`: Gold Stars left that only a fighter's own track can take,
 * by catalog ID (Story Mode pays them for that fighter's case: you master the fighters you play).
 */
export type StampWallet = { earned: number; spent: number; refunded: number; unpaid: number; balance: number; earmarked: Record<string, number>; receipts: Receipt[] };

/** What a fighter's next track level can draw on: their own earmarked Gold Stars and the rest. */
export const availableFor = (wallet: StampWallet, fighterId: string) => wallet.balance + (wallet.earmarked[fighterId] ?? 0);

const priceOf = (spend: StampSpend) => spend.kind === "track" ? levelById(spend.option)?.price ?? 0 : UPGRADE_RULES.cardRefinement.price;
/** Gold Stars earned: `general` (levels, series, grants for no one in particular) and `earmarked`, by fighter. */
function earnedStamps(workshop: Workshop, state: CareerState | null) {
  const earmarked: Record<string, number> = {};
  for (const grant of workshop.grants) if (grant.fighter) earmarked[grant.fighter] = (earmarked[grant.fighter] ?? 0) + grant.count;
  const general = [...levelStamps(state), ...seriesStamps(state)].reduce((sum, entry) => sum + entry.count, 0) + workshop.grants.filter((grant) => !grant.fighter).reduce((sum, grant) => sum + grant.count, 0);
  return { general, earmarked };
}
type Earned = ReturnType<typeof earnedStamps>;

/**
 * The standing spends the Gold Stars earned pay for, oldest first, and what is left. A fighter's track level draws on
 * that fighter's earmarked Gold Stars first, then the general ones; anything else draws on the general ones only. A
 * spend past what was earned pays for nothing.
 */
function settleSpends(workshop: Workshop, earned: Earned) {
  let general = earned.general;
  const earmarked = { ...earned.earmarked };
  const paid = workshop.spends.filter(spendStands).filter((spend) => {
    const price = priceOf(spend);
    const own = spend.kind === "track" ? Math.min(price, earmarked[spend.target] ?? 0) : 0;
    if (price - own > general) return false;
    if (own) earmarked[spend.target] -= own;
    general -= price - own;
    return true;
  });
  return { paid, general, earmarked };
}

/** What a match may bring: each fighter's paid track level and Specialty, the refinements, and the switch. */
export type PaidUpgrades = { tracks: Record<string, { level: number; specialty: string | null; crossTraining: string | null }>; refinements: Refinement[]; upgradesOn: boolean };

/**
 * What the player's matches carry: only the upgrades a Gold Star the career earned paid for. An upgrade whose spend the
 * Gold Stars do not cover sits out (it is kept, and plays again once enough Gold Stars are earned), so a record can never
 * carry more than its Gold Stars bought; a track counts up to its first unpaid level.
 */
export function paidUpgrades(workshop: Workshop, state: CareerState | null): PaidUpgrades {
  const { paid } = settleSpends(workshop, earnedStamps(workshop, state));
  const covered = (kind: StampSpend["kind"], target: string) => paid.some((spend) => spend.kind === kind && spend.target === target);
  const paidRecord = { ...workshop, spends: paid };
  const tracks = Object.fromEntries(fighterCards().flatMap((fighter) => {
    const level = trackLevel(paidRecord, fighter.catalogId);
    return level ? [[fighter.catalogId, { level, specialty: specialtyOf(workshop, fighter.catalogId), crossTraining: crossTrainingOf(workshop, fighter.catalogId) }]] : [];
  }));
  return { tracks, refinements: workshop.refinements.filter((entry) => covered("refinement", entry.catalogId)), upgradesOn: workshop.upgradesOn };
}

const fighterName = (fighterId: string) => CARDS.find((card) => card.catalogId === fighterId)?.name ?? fighterId;
const cardName = (catalogId: string) => refinableById().get(catalogId)?.card.name ?? catalogId;
const spendLabel = (spend: StampSpend) => {
  if (spend.kind === "refinement") return `Refined: ${cardName(spend.target)}`;
  if (spend.kind === "commendation") return `Field Commendation: ${fighterName(spend.target)}`;
  const level = levelById(spend.option);
  return `${UPGRADE_RULES.fighterTrack.name}: ${fighterName(spend.target)}, ${level ? `level ${level.level}, ${level.label}` : spend.option}`;
};
const grantLabel = (grant: StampGrant) => {
  if (!grant.source.startsWith("story:")) return grant.source;
  return grant.fighter ? `Story Mode: ${fighterName(grant.fighter)}'s case (for ${fighterName(grant.fighter)}'s track)` : `Story Mode: ${grant.source.slice("story:".length).replaceAll("-", " ")}`;
};

/** The Gold Stars this career has: earned, spent, what was refunded, the balance, and one receipt per change (newest first). */
export function stampWallet(workshop: Workshop, state: CareerState | null): StampWallet {
  const levels = levelStamps(state);
  const earned = earnedStamps(workshop, state);
  const standing = workshop.spends.filter(spendStands);
  const refunded = workshop.spends.length - standing.length;
  const settled = settleSpends(workshop, earned);
  const spent = settled.paid.reduce((sum, spend) => sum + priceOf(spend), 0);
  const unpaid = standing.length - settled.paid.length;
  const receipts: Receipt[] = [
    ...levels.map((entry) => ({ label: entry.quarter ? `Clearance Level ${entry.level}, ${entry.quarter}% milestone` : `Clearance Level ${entry.level}`, change: entry.count, at: null })),
    ...seriesStamps(state).map((entry) => ({ label: `Series complete: ${entry.name}`, change: entry.count, at: null })),
    ...workshop.grants.map((grant) => ({ label: grantLabel(grant), change: grant.count, at: grant.at })),
    ...workshop.spends.map((spend) => ({
      label: `${spendLabel(spend)}${spendStands(spend) ? "" : " (retired, refunded)"}`,
      change: spendStands(spend) ? -priceOf(spend) : 0, at: spend.at,
    })),
    ...(workshop.reprint?.returned ?? []).map((catalogId) => ({ label: `Returned at the reprint: ${cardName(catalogId)} (its new card can't be improved)`, change: 0, at: null })),
  ];
  const when = (receipt: Receipt) => receipt.at ?? "";
  const earmarked = Object.fromEntries(Object.entries(settled.earmarked).filter(([, count]) => count > 0));
  const total = earned.general + Object.values(earned.earmarked).reduce((sum, count) => sum + count, 0);
  return { earned: total, spent, refunded, unpaid, balance: Math.max(0, settled.general), earmarked, receipts: receipts.sort((left, right) => when(right).localeCompare(when(left))) };
}

// ---------- Changes ----------

export type WorkshopResult = { workshop: Workshop; error: string | null };
const refuse = (workshop: Workshop, error: string): WorkshopResult => ({ workshop, error });

/**
 * Record Gold Stars from a source (a Story Mode chapter or arc): each source pays once, however often it is reported.
 * `fighter` earmarks them for that fighter's track (Story pays them for the fighter whose case it was).
 */
export function grantStamps(workshop: Workshop, source: string, count: number, at: string | null, fighter: string | null = null): WorkshopResult {
  if (!isText(source) || !Number.isInteger(count) || count < 1 || count > MAX_GRANT || (fighter !== null && !fighterExists(fighter))) return refuse(workshop, "That grant is not one the Workshop can file.");
  if (workshop.grants.some((grant) => grant.source === source)) return refuse(workshop, "Already filed.");
  return { workshop: { ...workshop, grants: [...workshop.grants, { source, count, at, ...(fighter ? { fighter } : {}) }] }, error: null };
}

/**
 * Spend Gold Stars on a fighter's next track level. `seals`: the Mastery seals the fighter has earned (app/career/
 * personnel.ts sealsFor), since a level may ask for one. `stat`: the Specialty to play, when the level offers a choice.
 */
/** Why a fighter's next level cannot be filed now (one sentence), or null when it can: their seals, their Gold Stars. */
export function fileBlocker(workshop: Workshop, wallet: StampWallet, fighterId: string, seals: ReadonlySet<string>): string | null {
  if (!fighterExists(fighterId)) return "No such fighter.";
  const next = nextTrackLevel(workshop, fighterId);
  if (!next) return "This fighter's track is complete.";
  if (next.needs && !seals.has(next.needs)) return `Earn this fighter's ${sealName(next.needs)} first.`;
  if (availableFor(wallet, fighterId) < next.price) return `This level costs ${next.price} Gold ${next.price === 1 ? "Star" : "Stars"}; you have ${availableFor(wallet, fighterId)} for this fighter.`;
  return null;
}

export function fileTrackLevel(workshop: Workshop, wallet: StampWallet, fighterId: string, { seals, stat = null, at, visit }: { seals: ReadonlySet<string>; stat?: string | null; at: string; visit: string }): WorkshopResult {
  const blocked = fileBlocker(workshop, wallet, fighterId, seals);
  if (blocked) return refuse(workshop, blocked);
  const next = nextTrackLevel(workshop, fighterId)!;
  const record = recordOf(next);
  if (record && stat && !openChoices(workshop, fighterId, next).some((choice) => choice.stat === stat)) return refuse(workshop, "That pick is not on offer.");
  const spends = [...workshop.spends, { kind: "track" as const, target: fighterId, option: next.id, at, visit }];
  const picked = record && stat ? { [record]: { ...workshop[record], [fighterId]: stat } } : {};
  return { workshop: { ...workshop, spends, ...picked }, error: null };
}

const sealName = (seal: SealId) => `${seal[0].toUpperCase()}${seal.slice(1)} Seal`;

/**
 * Change a fighter's pick at a level with choices (the Specialty unless `levelId` names another): free, between matches,
 * once that level is filed, and only to a stat no earlier level with choices plays.
 */
export function chooseSpecialty(workshop: Workshop, fighterId: string, stat: string, levelId = choiceLevels()[0]?.id): WorkshopResult {
  const offering = choiceLevels().find((level) => level.id === levelId);
  const record = offering ? recordOf(offering) : null;
  if (!offering || !record || trackLevel(workshop, fighterId) < offering.level) return refuse(workshop, `File this fighter's ${offering?.label ?? "Specialty"} first.`);
  if (!openChoices(workshop, fighterId, offering).some((choice) => choice.stat === stat)) return refuse(workshop, "That pick is not on offer.");
  return { workshop: { ...workshop, [record]: { ...workshop[record], [fighterId]: stat } }, error: null };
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

/** The spend a return would undo: a refinement's, or a fighter's top track level (levels come back from the top). */
function returnableSpend(workshop: Workshop, kind: "track" | "refinement", target: string, visit: string) {
  if (kind === "refinement") return workshop.spends.find((spend) => spend.kind === kind && spend.target === target && spend.visit === visit) ?? null;
  const top = trackLevels().find((level) => level.level === trackLevel(workshop, target));
  return top ? workshop.spends.find((spend) => spend.kind === "track" && spend.target === target && spend.option === top.id && spend.visit === visit) ?? null : null;
}

/** Whether a spend can still be returned: in the same visit to the Workshop (after that it is permanent). */
export const returnable = (workshop: Workshop, kind: "track" | "refinement", target: string, visit: string) => Boolean(returnableSpend(workshop, kind, target, visit));

/** Return a spend made in this visit, Gold Stars back: a refinement is undone, a fighter's top track level unfiled. */
export function returnSpend(workshop: Workshop, kind: "track" | "refinement", target: string, visit: string): WorkshopResult {
  const spend = returnableSpend(workshop, kind, target, visit);
  if (!spend) return refuse(workshop, "Only Gold Stars spent in this visit can be returned.");
  const spends = workshop.spends.filter((entry) => entry !== spend);
  const { visit: _visit, ...tombstone } = spend;
  const returned = [...(workshop.returned ?? []), tombstone];
  if (kind === "refinement") return { workshop: { ...workshop, spends, returned, refinements: workshop.refinements.filter((entry) => entry.catalogId !== target) }, error: null };
  const back = { ...workshop, spends, returned };
  // A level with choices that is no longer filed drops its pick.
  const level = trackLevel(back, target);
  const dropped = choiceLevels().filter((entry) => entry.level > level).map(recordOf).filter((record): record is PickRecord => Boolean(record));
  const picks = Object.fromEntries(dropped.map((record) => { const { [target]: _dropped, ...kept } = back[record]; return [record, kept]; }));
  return { workshop: { ...back, ...picks }, error: null };
}

/** A stored record keeps a spend's visit only while that visit lasts: on write it is dropped, so a reload makes it permanent. */
export const forStorage = (workshop: Workshop): Workshop => ({ ...workshop, spends: workshop.spends.map(({ visit: _visit, ...spend }) => spend) });

export const setUpgradesOn = (workshop: Workshop, on: boolean): Workshop => ({ ...workshop, upgradesOn: on });
