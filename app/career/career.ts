// Career store: the player's Merit, Clearance Level, Booster Tickets, Ticket Stubs and opened
// cards, kept in this browser (docs/packs-and-progression-plan.md, "Storage").
//
// Framework-free. The rules of the economy live in engine/economy/collection.mjs and read content/packs.json;
// this module only stores, backs up, exports and imports the state, and answers the questions the
// pages ask ("what may this table play with?", "what did that match pay?").
//
// Storage contract:
//   - `paper-fu-career-v1` holds { checksum, data } and `paper-fu-career-v1-backup` the previous good record.
//   - Every read and write is wrapped in try/catch; blocked storage means no career, never a crash.
//   - A corrupt primary is restored from the backup. A record from a newer schema is never overwritten:
//     the career opens read-only so it can still be exported.
import packsJson from "../../content/packs.json" with { type: "json" };
import { FIGHTER_CARDS, SECOND_PRINTING_COLLECTIBLE, SHELL_BOSS_CARDS } from "../cards/card-index.ts";
import cardStamps from "../../content/card-stamps.json" with { type: "json" };
import { CAREER_SCHEMA, createEconomy, economyCards } from "../../engine/economy/collection.mjs";
import { readTimesheet, timesheetReceipt } from "../../engine/economy/timesheet.mjs";
import { STREAK_BASELINE as economyStreakBaseline } from "../../engine/economy/career-schema.mjs";
import { readPaidTimeOff } from "../../engine/economy/paid-time-off.mjs";
import { EVENT_CARD, ideaPay } from "../../engine/economy/earn-rules.mjs";
import { saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { registerReadable, writeGuarded, type KeptOutcome } from "../platform/unreadable-saves.ts";
import { recordSaveOutcome } from "../platform/save-health.ts";
export { onSaveTrouble, recordSaveOutcome, retryAllSaves, saveTroubles, type SaveTrouble } from "../platform/save-health.ts";
import { calendarDay, filedDate, laterDay } from "./filed-day.ts";
// Save health and the filed-day rules travel with the career (one shell chunk): other modules read them from here.
export { calendarDay, dayStart, filedDate, laterDay } from "./filed-day.ts";
import { idWasPaid, readPaidIds, withPaidIds, writePaidIds } from "../../engine/economy/paid-ids.mjs";
import { canCompress, codeWithinLimit, crc32, decodeCardSet, encodeCardSet, fromBase64Url, LIMITS, pipeBytes, toBase64Url } from "./career-codec.ts";
import { modesEvidenced } from "../play/mode-unlocks.ts";
import { eventOffClock } from "../result/match-events.ts";
import { SAVE_PREFIX, saveKey } from "../platform/save-manifest.ts";
import secondPrintingSeries from "../../content/editions/second-printing/series.json" with { type: "json" };
import collectionMigration from "../../content/editions/second-printing/migration.json" with { type: "json" };
import reprints from "../../content/editions/second-printing/reprints.json" with { type: "json" };

export const CAREER_KEY = saveKey("paper-fu-career-v1");
export const CAREER_BACKUP_KEY = saveKey("paper-fu-career-v1-backup");
/** The career as it was before the one-collection migration (cut-over M11), kept once and carried in the save file. */
/** This device's wallet ledger source (engine/economy/collection.mjs "The wallet ledger"): never exported or synced. */
const CAREER_SOURCE_KEY = saveKey("paper-fu-career-v1-source");
export const CAREER_BEFORE_ONE_COLLECTION_KEY = saveKey("paper-fu-career-v1-before-one-collection");
const CODE_PREFIX = "PFC1";

export type Wallet = Record<string, number>;
/** Per source (a device, the starter grant, a career saved before the ledger): each currency earned and spent. */
type WalletLedger = Record<string, { earned: Wallet; spent: Wallet }>;
/** `kind`: a foil drawn with a Foil Sheet ("foil-draw"); the retired foil packs and orders ("foil-reprint", "foil-order") stay in old histories. */
export type PackRecord = { serial: number; series: string; cards: string[]; foils?: string[]; kind?: "foil-draw" | "foil-reprint" | "foil-order"; at: string | null };
export type CareerState = {
  schema: number;
  profileId: string;
  createdAt: string;
  packsRevision: string;
  rngSeed: number;
  packSerial: number;
  /** The Starter Kits an older career chose (retired at cut-over M12): kept for its record and the one-collection migration; owns nothing now. */
  starterKits: string[];
  opened: string[];
  /** Cards also held in foil (packs.json boosterRules.foil, and a card's Gold Seal). Gold Seal foils of Second Printing cards are "SP:" keys. */
  foils?: string[];
  /** Card stamps (content/card-stamps.json): plays and wins per card, by usage key. */
  usage?: Record<string, { plays: number; wins: number }>;
  /** Set once the one-collection migration ran (engine/economy/collection.mjs COLLECTION_MIGRATION): it never runs twice. */
  collectionMigration?: { version: number; added: number; foils: number; renamed: number };
  packHistory: PackRecord[];
  /** The balance `ledger` holds: what the pages read. */
  wallet: Wallet;
  /** How the wallet was earned and spent, by source, so copies merge without minting or losing currency. */
  ledger?: WalletLedger;
  /** The device this copy books its wallet changes to: stamped by the career store, never saved. */
  ledgerSource?: string;
  /** Merit that counted toward the Clearance Level (packs.json earnRules.clearance): the level is read from this. */
  merit: number;
  /** Merit paid that did not count toward the level (time away, Auto finished unwatched): still the player's, in Petty Cash. */
  meritOnly?: number;
  claimedLevels: number[];
  /** Series whose one-time completion rewards (wallet kinds such as Foil Sheets) were paid. */
  claimedSeries?: string[];
  /** Supply Cabinet receipts (engine/economy/shop.mjs): the spendable balance is lifetime Merit less what these spent. */
  purchases?: Purchase[];
  /** Quarter milestones paid, as "<level>:<25|50|75>" (content/packs.json levelTrack quarters). */
  claimedQuarters?: string[];
  /** The track revision this career's Merit is on (levelTrack.curveRevision); an older one moves once (engine migrateCurve). */ curveRevision?: number;
  /** Schema 4: milestone rewards on their own ledger sources; without it they move once (engine migrateMilestoneLedger). */ milestoneLedger?: boolean;
  /** The highest Clearance Level held: the level never drops below it (no demotion). */
  levelFloor?: number;
  /** Fighters and Bosses kept from an earlier track (a retuned table never takes one away). */
  keptRoster?: string[];
  /** Modes this career has played: they stay open whatever the table says (content/modes.json, app/play/mode-unlocks.ts). */
  modesUsed?: string[];
  bonusRewards: number;
  streak: { current: number; best: number; lastWinDay: string | null; lastFirstWinBonusDay?: string | null; lastResult: string };
  stats: { wins: number; losses: number; byMode: Record<string, { wins: number; losses: number }> };
  /** `source`: the Timesheet source the receipt was charged to (engine/economy/timesheet.mjs), when any of it was. */
  /** Paid-once grant ids (Quarterly Review milestones, Orientation, contracts, events): kept after the receipts move on. */
  claimedGrants?: string[];
  /** Story chapter finishes by "<event>:<chapter>" (earnRules.storyReplay): the replay Merit share reads them. */
  storyFinishes?: Record<string, number>;
  /** Story fight pays by "<event>:<chapter>:<slot>" (earnRules.storyReplay.slotShares): each fight pays in full once. */
  storySlots?: Record<string, number>;
  receipts: { matchId: string; mode: string; result: string; merit: number; tickets: number; stubs: number; at: string | null; counted?: number; event?: string; control?: TurnControl; source?: TimesheetSource; /** The Ladder run it was filed for. */ runId?: string }[];
  /** The player's Open Dojo switch: play with the full catalog, earn nothing. */
  openDojo: boolean;
  /** Before the Timesheet: Merit paid today by the auto-battle table. Read once as today's use, with no carry. */
  capped?: Record<string, { day: string | null; merit: number }>;
  /** The Timesheet (engine/economy/timesheet.mjs): one daily ledger for Merit earned without the player. */
  timesheet?: TimesheetLedger;
  /** Paid Time Off (engine/economy/paid-time-off.mjs): Merit banked by hours away, spent only on hand-played matches. */
  pto?: { bank: number };
  /** The latest local day anything was filed on ("YYYY-MM-DD"): it only moves forward, so a clock set back never reopens a day. */
  latestDay?: string;
  /** Every receipt id paid, as compact hashes (engine/economy/paid-ids.mjs): one reward per id, long after `receipts` moves on. */
  paidIds?: string;
};
export type Purchase = { id: string; item: string; kind: string; price: number; count: number; at: string | null };
/** Who played a match: its turns, those Auto played, and those Auto finished while nobody watched (Skip, away). */
type TurnControl = { turns: number; autoTurns: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number> };
/** Where unattended Merit came from (content/packs.json earnRules.timesheet.sources). */
export type TimesheetSource = "ladder-auto" | "ladder-watched" | "auto-continue-watched" | "quarterly-review" | "auto-continue" | "offline" | "unwatched";
/** Who earned a result: its player by hand, or (earned without them) the Timesheet source it is charged to. */
export type ResultSource = "hand" | TimesheetSource;
type TimesheetLedger = { day: string | null; used: number; carried: number; bySource: Partial<Record<TimesheetSource, number>> };
/** A sheet of offline sparring reports to file (engine/economy/away.mjs): its id, and each report's result. */
export type SparringSheetFiling = { sheetId: string; reports: { won: boolean }[]; difficulty?: string };
/** The Paid Time Off bank: what is banked, the cap, what an hour away adds, and the bonus on hand-played Merit. */
export type PaidTimeOffStatus = { bank: number; cap: number; perHour: number; bonus: number };
/** The brass meter's numbers: "Timesheet 310 / 750 today (+2 days banked)". */
export type TimesheetStatus = { day: string | null; allowance: number; used: number; leftToday: number; carried: number; bankedDays: number; bankCap: number; available: number; full: boolean; bySource: Partial<Record<TimesheetSource, number>> };
/** The reward kind that grants a Gold Star (content/packs.json; the Workshop reads it as content/fighter-upgrades.json material.id). */
export const GOLD_STAR_REWARD = "gold-star";
export type Reward = { kind: string; count?: number; pack?: string; catalogId?: string; name?: string; id?: string; choiceGroup?: string; edition?: string; slot?: number; mode?: string; comingSoon?: boolean };
/** A track milestone: a level-up (`quarter` null) or a quarter of the way to the next level. */
export type Milestone = { key: string; level: number; quarter: number | null; merit: number; rewards: Reward[] };
type QuarterMark = { quarter: number; merit: number; claimed: boolean; rewards: Reward[] };
/**
 * `turns`, `autoTurns`, `unwatchedTurns` and `rate`: the "auto-share" line, how much of the match Auto played and the
 * Merit rate it set. `source`, `charged`, `asked`, `short`, `unpaid`, `used`, `allowance` and `carried`: the
 * "timesheet" line, what was charged to the Timesheet, what did not fit, and the meter after it. `bank`: the
 * "paid-time-off" line, what Paid Time Off is left after this match drew its bonus.
 */
export type PayrollLine = { id: string; merit: number; counted?: number; tickets: number; stubs: number; times?: number; cap?: number; tier?: string; dispatched?: boolean; multiplier?: { kind: "difficulty" | "stage" | "effort"; key: string; value: number } | null; turns?: number; autoTurns?: number; unwatchedTurns?: number; watchedSpeeds?: Record<string, number>; rate?: number; asHand?: boolean; share?: number; slotPays?: number; finishes?: number; source?: TimesheetSource; charged?: number; asked?: number; short?: number; unpaid?: boolean; used?: number; allowance?: number; carried?: number; bank?: number; wins?: number };
type StampEarned = { key: string; stamp: string; unlocks: string };
export type StampRung = { id: string; name: string; plays: number; wins: number; unlocks: string };
export type Payroll = {
  /** Card stamps reached in this match (content/card-stamps.json). */
  stamps?: StampEarned[];
  eligible: boolean;
  reason: "unlock-everything" | "open-dojo" | "too-short" | "already-paid" | "no-career" | "forge" | "off-the-clock" | "rule-off" | null;
  lines: PayrollLine[];
  merit: number; tickets: number; stubs: number;
  /** Of `merit`, what counted toward the Clearance Level and what was filed as Spare Merit (absent: all of it counted). */
  counted?: number; meritOnly?: number;
  /** The career could not be written (storage full or blocked): shown, but a reload loses it until a retry saves it. */
  unsaved?: boolean;
  levelBefore: number; levelAfter: number;
  levels: { level: number; bonus?: number; quarter?: number; rewards: Reward[] }[];
  stubsExchanged: number; ticketsConverted: number; meritFromTickets: number;
  unlocked: { characters: string[]; bosses: string[] };
};
/**
 * `control`: the player handed their seat to Auto for some turns (docs/auto-battle-plan.md §3.8); pay is split by it, and
 * the share earned by turns finished unwatched is charged to the Timesheet. `timesheet`: the match was played wholly
 * without its player (auto-continue, a sparring report): all its Merit is charged to `source`, and `unpaid` ("Keep
 * going unpaid") files it for no Merit at all. A table with its own source (the Ladder's auto-battle) needs neither.
 */
/** How a match was played, as the reward door files it: unpaid, a watched reel's speed, seconds on screen and beats. */
export type FilingOptions = { unpaid?: boolean; speed?: number; watchedSeconds?: number; reelBeats?: number; reelSeconds?: number };
export type MatchReceipt = { matchId: string; mode: string; table: string; result: "win" | "loss"; rounds: number; difficulty?: string; promotions: number; opponents: number; bossStage?: string; day: string; at: string; played?: Record<string, number>; event?: string; /** The Ladder run the bout was fought in. */ runId?: string; chapter?: string; finishes?: boolean; finishedBefore?: number; slot?: string; assist?: string; control?: TurnControl; timesheet?: { source: TimesheetSource; unpaid?: boolean; speed?: number; watchedSeconds?: number; reelBeats?: number; reelSeconds?: number } };
/** `retired`: a First Printing booster no longer opened (migration data), listed for the careers that completed it before the switch. */
export type SeriesStatus = { id: string; name: string; edition: string; retired?: boolean; /** A retired booster's: the series it became. */ successor?: string; unlockLevel: number | null; unlocked: boolean; owned: number; total: number; complete: boolean; rewards: Reward[]; completionReward: Reward | null; foils: number; gilded: boolean; cardsPerPack: number; look: SeriesLook | null };
/** A series' bag colours (content/editions/second-printing/series.json `look`): a printed object, the same in both themes. */
export type SeriesLook = { tape: string; ink: string; stamp: string };
export type Teaser = { when: string; glow: "prismatic" | "brass"; stamp: string };
export type RevealPlan = { order: { key: string; teaser: Teaser | null }[]; completesSeries: boolean; flipMs: { plain?: number; teased?: number; hold?: number; shimmer?: number } };
type CollectionScore = { total: number; parts: Record<"card" | "foil" | "seriesComplete" | "seriesGilded" | "fighter", number> };
type UnlockSourceInfo =
  | { kind: "starting" } | { kind: "standard" }
  | { kind: "level"; level: number }
  | { kind: "series"; series: string; seriesName: string }
  | { kind: "booster"; series: string; seriesName: string; level: number | null }
  | { kind: "every-profile"; pack: string; packName: string };
type LevelProgress = { level: number; maxed: boolean; floor: number; next: number | null; into: number; span: number };
export type CareerProgress = LevelProgress & { quarters: QuarterMark[] };
type Manifest = { cards: string[]; bosses: string[] };
type Diploma = { id: string; name: string; belt: string; fromLevel: number };
type PackDefinition = { id: string; kind: string; name: string; tagline: string; grant?: string; themeBuildPaths: string[]; cards: { catalogId: string; name: string }[]; completionReward?: Reward; completionRewards?: Reward[]; edition?: string; unlockLevel?: number; look?: SeriesLook };

/** The economy bound to content/packs.json and the card catalog (engine/economy/collection.mjs). */
type Economy = {
  packs: typeof packsJson;
  stampLadder: StampRung[];
  unlockEverything: boolean;
  cardsPerPack: number;
  boosters: PackDefinition[];
  everyProfile: PackDefinition[];
  levels: { level: number; meritTotal: number; rewards: Reward[]; quarters?: Partial<Record<"25" | "50" | "75", Reward[]>> }[];
  levelFor(merit: number): number;
  /** A career's level: what its Merit reaches, never below its floor (nobody is demoted). */
  levelOf(state: CareerState | null): number;
  levelProgress(merit: number): LevelProgress;
  progressOf(state: CareerState | null): CareerProgress;
  quarterThreshold(level: number, quarter: number): number | null;
  /** Level plus the claimed quarters of it (7.75), for collectibles placed on a quarter. */
  trackPosition(state: CareerState | null): number;
  earnedTrackRewards(state: CareerState | null): (Reward & { level: number; quarter: number | null })[];
  upcomingMilestones(state: CareerState | null, count?: number): Milestone[];
  modeUnlockLevel(mode: string): number | null;
  curveRevision: number;
  diplomaFor(level: number): Diploma;
  ownedCards(state: CareerState): Set<string>;
  /** The one-collection migration (cut-over M10): written and tested, run by the switch (M11). Idempotent. */
  migrateToOneCollection(state: CareerState): { state: CareerState; summary: { already: boolean; added: string[]; foils: string[]; stamps: string[]; series: string[]; renamed: { catalogId: string; from: string; to: string }[] } };
  seriesStatus(state: CareerState): SeriesStatus[];
  unlockedRoster(state: CareerState): { characters: Set<string>; bosses: Set<string> };
  editionUnlockLevel(edition: string): number | null;
  /** The Clearance Level each Forge Five slot opens at, in slot order ("forge-slot" rewards). */
  forgeSlotLevels: number[];
  forgeSlotsOpen(state: CareerState | null): number;
  unlockSource(catalogId: string): UnlockSourceInfo;
  collectionComplete(state: CareerState): boolean;
  seriesRewards(pack: PackDefinition): Reward[];
  revealPlan(state: CareerState, pack: { series?: string; cards: string[]; foils?: string[] }): RevealPlan;
  collectionScore(state: CareerState): CollectionScore;
  settle(state: CareerState): { state: CareerState; report: { series: { series: string; rewards: Reward[] }[] } };
  newCareer(seed: { profileId: string; createdAt: string; rngSeed: number }): CareerState;
  boosterBlocker(state: CareerState, seriesId: string): "unknown-series" | "locked" | "complete" | "no-ticket" | null;
  openBooster(state: CareerState, seriesId: string, at?: string | null, options?: { grantId?: string | null }): { state: CareerState; cards: string[]; foils: string[]; error: string | null };
  firstPackOffer(state: CareerState | null | undefined): { seriesId: string; grantId: string } | null;
  foilRules: { chance: number; draw?: { currency: string; cost: number; weights: { base: number; owned: number; played: number } } } | null;
  /** The wallet currency a foil draw spends (Foil Sheets), or null without foil rules. */
  foilCurrency: string | null;
  foilPool(state: CareerState): string[];
  foilDrawBlocker(state: CareerState): "no-foils" | "no-sheet" | "all-foil" | null;
  drawFoil(state: CareerState, at?: string | null): { state: CareerState; cards: string[]; foils: string[]; error: string | null };
  ticketUse(state: CareerState): "merit" | "packs" | "wait";
  foilTally(state: CareerState): { held: number; total: number; gilded: number; series: number };
  nothingLeftToCollect(state: CareerState): boolean;
  ownedFoils(state: CareerState): Set<string>;
  foilsComplete(state: CareerState): boolean;
  migrateCurve(state: CareerState): CareerState;
  isCollectible(catalogId: string): boolean;
  claimCard(state: CareerState, catalogId: string, options?: { grantId?: string | null }): { state: CareerState; cards: string[]; error: "not-collectible" | "owned" | "claimed" | null };
  applyMatchResult(state: CareerState, receipt: MatchReceipt): { state: CareerState; payroll: Payroll };
  applyWeeklyBoss(state: CareerState, result: { week: string; damage: number; bossRevision?: number | null; at?: string | null }): { state: CareerState; payroll: Payroll };
  applyJobBoard(state: CareerState, result: { day: string; contractId: string; tier: string; dispatched?: boolean; at?: string | null }): { state: CareerState; payroll: Payroll };
  applyPunchCard(state: CareerState, result: { card: number; at?: string | null }): { state: CareerState; payroll: Payroll };
  grantRewards(state: CareerState, grant: { receiptId: string; mode: string; rewards: Reward[]; at?: string | null }): { state: CareerState; payroll: Payroll };
  applyFieldTestRun(state: CareerState, run: FieldRunFiling & { day?: string | null; at?: string | null }): { state: CareerState; payroll: Payroll };
  /** The Timesheet on `day` ("YYYY-MM-DD"), or null without Timesheet rules. */
  timesheet(state: CareerState, day: string | null, source?: TimesheetSource | null): TimesheetStatus | null;
  /** Every Merit a career has been paid: counted toward the level plus Spare Merit. */
  lifetimeMerit(state: CareerState | null): number;
  /** The share of a source's Merit that counts toward the Clearance Level. */
  clearanceWeight(source: string): number;
  /** The share of hand pay a match of this event kind pays with every turn on Auto (1 where Auto pays as by hand). */
  autoMeritShare(event: string | null | undefined): number;
  timesheetRules: { dailyMerit: number; carryDays: number; sources: Record<string, { label: string; dayShare?: number; dayMerit?: number; room?: string; free?: boolean }> } | null;
  /** The Paid Time Off bank and its rules, or null without them. */
  paidTimeOff(state: CareerState): PaidTimeOffStatus | null;
  /** Bank whole hours away as Paid Time Off, up to the cap. */
  applyPaidTimeOffHours(state: CareerState, hours: number): { state: CareerState; credited: number };
  /** File a sheet of offline sparring reports once, charged to the Timesheet's offline share. */
  applySparringSheet(state: CareerState, sheet: SparringSheetFiling & { day?: string | null; at?: string | null }): { state: CareerState; payroll: Payroll; perReport: number[] };
  manifest(state: CareerState): Manifest;
  poolIsPlayable(catalogIds: string[]): boolean;
  resolveMatchPool(manifests: Manifest[]): string[] | null;
  mergeCareers(local: CareerState, imported: CareerState, options?: { source?: string }): CareerState;
  /** Book the wallet's unbooked change to `source` (default: the copy's own) in its ledger. */
  bookWallet(state: CareerState, source?: string): CareerState;
  /** The Merit share a story chapter's bouts pay now (earnRules.storyReplay): 1, then 0.5 for the first replay, then 0. */
  chapterReplayShare(state: CareerState, event: string, chapter: string, finishedBefore?: number, slot?: string): number;
};

/** A finished Corporate Ladder run's commendation. `timesheetSource`: who played its auto bouts (default the one-tap auto-battle); `unpaid`: Keep going unpaid. */
type FieldRunFiling = { runId: string; floorsCleared: number; passed: boolean; firstPassWithFighter?: boolean; foughtShare?: number; watchedShare?: number; watchedPace?: number; timesheetSource?: TimesheetSource; unpaid?: boolean };

// The economy reads no First Printing card but the shared fighters: the collectible cards are the Second Printing's
// ("SP:" keys), its Boss Profiles come from the cards the browser deals, and the series, the migration's lists and the
// renamed cards' names are their own files.
// The economy files only the runtime cards that are Boss Profiles, which the shell slice holds in full.
const ECONOMY_CARDS = economyCards(packsJson, { fighters: FIGHTER_CARDS, printed: SHELL_BOSS_CARDS, collectible: SECOND_PRINTING_COLLECTIBLE });
export const economy = createEconomy(packsJson, ECONOMY_CARDS, cardStamps, { secondPrintingSeries, migration: collectionMigration, reprints }) as Economy;
export const TICKET = "booster-ticket";
export const STUB = "ticket-stub";

// ---- Checksums and codes --------------------------------------------------------------------

export { canCompress, codeWithinLimit, crc32, decodeCardSet, encodeCardSet, fromBase64Url, LIMITS, pipeBytes, toBase64Url };

/** A copyable Dojo Record code: PFC1.<z|j>.<base64url payload>.<crc32>. */
export async function exportCode(state: CareerState) {
  const payload = JSON.stringify({
    v: state.schema, id: state.profileId, c: state.createdAt, r: state.packsRevision, s: state.rngSeed, n: state.packSerial,
    k: state.starterKits, o: encodeCardSet(state.opened), w: state.wallet, m: state.merit, ...(state.meritOnly ? { mo: state.meritOnly } : {}), l: state.claimedLevels,
    b: state.bonusRewards, st: state.streak, x: state.stats,
    ...(state.foils?.length ? { f: state.foils } : {}), ...(state.usage && Object.keys(state.usage).length ? { u: state.usage } : {}),
    ...(state.claimedSeries?.length ? { cs: state.claimedSeries } : {}), ...(state.purchases?.length ? { pu: state.purchases } : {}),
    ...(state.claimedQuarters?.length ? { q: state.claimedQuarters } : {}), ...(state.curveRevision ? { cv: state.curveRevision } : {}),
    ...(state.milestoneLedger ? { ml: 1 } : {}), ...(state.levelFloor ? { lf: state.levelFloor } : {}), ...(state.keptRoster?.length ? { kr: state.keptRoster } : {}), ...(state.modesUsed?.length ? { mu: state.modesUsed } : {}),
    ...(state.collectionMigration ? { cm: state.collectionMigration } : {}),
    ...(state.ledger ? { lg: state.ledger } : {}), ...(state.claimedGrants?.length ? { cg: state.claimedGrants } : {}),
    ...(state.storyFinishes && Object.keys(state.storyFinishes).length ? { sf: state.storyFinishes } : {}), ...(state.storySlots && Object.keys(state.storySlots).length ? { ss: state.storySlots } : {}), ...(state.timesheet ? { ts: state.timesheet } : {}), ...(state.pto ? { pt: state.pto } : {}),
    ...(state.latestDay ? { ld: state.latestDay } : {}), ...(state.paidIds ? { pi: state.paidIds } : {}),
  });
  const bytes = new TextEncoder().encode(payload);
  const [mode, body] = canCompress() ? ["z", await pipeBytes(bytes, new CompressionStream("deflate-raw"))] : ["j", bytes];
  return `${CODE_PREFIX}.${mode}.${toBase64Url(body)}.${crc32(payload)}`;
}

const asNumber = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const asStrings = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);
const asObject = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null);
/** A { key: whole number from 0 } record; anything else is dropped. */
const asCounts = (value: unknown): Record<string, number> => Object.fromEntries(Object.entries(asObject(value) ?? {})
  .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 0).map(([key, count]) => [key, Math.floor(count)]));
/** A stored wallet ledger, each source's totals checked; null when the record has none (saved before the ledger). */
function asLedger(value: unknown): WalletLedger | null {
  const ledger = asObject(value);
  return ledger && Object.fromEntries(Object.entries(ledger).map(([source, entry]) => [source, { earned: asCounts(asObject(entry)?.earned), spent: asCounts(asObject(entry)?.spent) }]));
}

/** Shop receipts with a usable shape, once each by receipt id; anything else is dropped. */
function asPurchases(value: unknown): Purchase[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter((entry): entry is Purchase => Boolean(entry) && typeof entry.id === "string" && typeof entry.item === "string" && typeof entry.kind === "string"
    && Number.isInteger(entry.price) && entry.price >= 0 && Number.isInteger(entry.count) && entry.count > 0);
  return [...new Map(valid.map((entry) => [entry.id, { id: entry.id, item: entry.item, kind: entry.kind, price: entry.price, count: entry.count, at: typeof entry.at === "string" ? entry.at : null }])).values()];
}

/** A career as stored on a device: { checksum, data }, never with this device's `ledgerSource` (kept in memory only). */
export const careerRecordText = ({ ledgerSource: _device, ...state }: CareerState) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });

/** A career in the cloud merge's own form (economy.mergeCareers of it with itself: defaults filled, the merge's key order), so
    a career this device writes never reads as changed to the next sync (app/platform/cloud-sync.ts). */
export function canonicalCareer({ ledgerSource, ...stored }: CareerState, source = ledgerSource): CareerState {
  const normal = normalizeState(stored as Record<string, unknown>);
  return economy.mergeCareers(normal, normal, { source });
}
/** Its stored text; the career as it is should the merge ever fail (a write is never lost). */
function canonicalRecordText(state: CareerState): string {
  try { return careerRecordText(canonicalCareer(state)); } catch (error) { softFailure("career-canonical-form", error); return careerRecordText(state); }
}

/**
 * The one guard for blocked storage and unreadable records: `fallback` when `work` throws. Blocked storage (private
 * mode, quota) and a damaged record are expected here, so they stay silent (app/platform/soft-failure.ts).
 */
function orWhenStorageFails<T>(work: () => T, fallback: T): T {
  try { return work(); } catch { /* storage blocked or the record unreadable: use the fallback */ return fallback; }
}

/** A career as stored on a device ({ checksum, data }); null when missing or damaged. */
export function parseStoredRecord(text: string | null | undefined): CareerState | null {
  if (!text) return null;
  return orWhenStorageFails(() => {
    const record = JSON.parse(text) as { checksum?: string; data?: Record<string, unknown> };
    if (!record?.data || record.checksum !== crc32(JSON.stringify(record.data))) return null;
    return asNumber(record.data.schema) > CAREER_SCHEMA ? null : normalizeState(record.data);
  }, null);
}

/** Read a Dojo Record code. Throws with a player-readable message when the code is damaged. */
export async function parseCode(code: string): Promise<CareerState> {
  if (!codeWithinLimit(code)) throw new Error("That code is too long to be a Dojo Record code.");
  const [prefix, mode, body, checksum] = code.trim().replace(/\s+/g, "").split(".");
  if (prefix !== CODE_PREFIX || !body || !checksum || !["z", "j"].includes(mode)) throw new Error("That is not a Dojo Record code.");
  let payload: string;
  try {
    const bytes = fromBase64Url(body);
    payload = new TextDecoder().decode(mode === "z" ? await pipeBytes(bytes, new DecompressionStream("deflate-raw")) : bytes);
  } catch {
    throw new Error("The code is damaged. Copy it again in one piece.");
  }
  if (crc32(payload) !== checksum) throw new Error("The code failed its checksum. Copy it again in one piece.");
  const data = JSON.parse(payload) as Record<string, unknown>;
  if (asNumber(data.v) > CAREER_SCHEMA) throw new Error("This code comes from a newer version of Dojo Deckbuilder.");
  return normalizeState({
    schema: CAREER_SCHEMA, profileId: data.id, createdAt: data.c, packsRevision: data.r, rngSeed: data.s, packSerial: data.n,
    starterKits: data.k, opened: decodeCardSet((data.o ?? {}) as { bits?: Record<string, string>; loose?: string[] }), wallet: data.w,
    merit: data.m, meritOnly: data.mo, claimedLevels: data.l, bonusRewards: data.b, streak: data.st, stats: data.x, foils: data.f, usage: data.u,
    claimedSeries: data.cs, purchases: data.pu,
    claimedQuarters: data.q, curveRevision: data.cv, milestoneLedger: data.ml === 1, levelFloor: data.lf, keptRoster: data.kr, modesUsed: data.mu, collectionMigration: data.cm,
    ledger: data.lg, claimedGrants: data.cg, storyFinishes: data.sf, storySlots: data.ss, timesheet: data.ts, pto: data.pt, latestDay: data.ld, paidIds: data.pi,
  });
}

/** A stored one-collection migration stamp, or null when there is none or it is unreadable. */
function collectionMigrationOf(value: unknown): CareerState["collectionMigration"] | null {
  const stamp = (value && typeof value === "object" ? value : null) as Record<string, unknown> | null;
  const version = Math.floor(asNumber(stamp?.version));
  if (!stamp || version < 1) return null;
  return { version, added: Math.max(0, Math.floor(asNumber(stamp.added))), foils: Math.max(0, Math.floor(asNumber(stamp.foils))), renamed: Math.max(0, Math.floor(asNumber(stamp.renamed))) };
}

/** Fill in defaults so a stored or imported record always has the full shape. */
export function normalizeState(raw: Record<string, unknown>): CareerState {
  const wallet = (raw.wallet && typeof raw.wallet === "object" ? raw.wallet : {}) as Record<string, unknown>;
  const streak = (raw.streak ?? {}) as Record<string, unknown>;
  const stats = (raw.stats ?? {}) as Record<string, unknown>;
  const byMode = (stats.byMode && typeof stats.byMode === "object" ? stats.byMode : {}) as Record<string, { wins?: number; losses?: number }>;
  return {
    schema: CAREER_SCHEMA,
    profileId: typeof raw.profileId === "string" && raw.profileId ? raw.profileId : "imported",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : new Date(0).toISOString(),
    packsRevision: typeof raw.packsRevision === "string" ? raw.packsRevision : economy.packs.packsRevision,
    rngSeed: asNumber(raw.rngSeed, 1) >>> 0 || 1,
    packSerial: Math.max(0, Math.floor(asNumber(raw.packSerial))),
    starterKits: asStrings(raw.starterKits),
    opened: [...new Set(asStrings(raw.opened))],
    packHistory: Array.isArray(raw.packHistory) ? (raw.packHistory as PackRecord[]) : [],
    wallet: Object.fromEntries(Object.entries(wallet).map(([currency, amount]) => [currency, Math.max(0, Math.floor(asNumber(amount)))])),
    merit: Math.max(0, Math.floor(asNumber(raw.merit))),
    // A career from before the Clearance weights had every Merit counted toward its level: none is Spare Merit.
    meritOnly: Math.max(0, Math.floor(asNumber(raw.meritOnly))),
    claimedLevels: Array.isArray(raw.claimedLevels) ? raw.claimedLevels.filter((level): level is number => Number.isInteger(level)) : [],
    claimedSeries: [...new Set(asStrings(raw.claimedSeries))].sort(),
    purchases: asPurchases(raw.purchases),
    claimedQuarters: [...new Set(asStrings(raw.claimedQuarters).filter((key) => /^\d+:(25|50|75)$/.test(key)))],
    // No revision stays none: the engine reads it as this track's and marks held milestones claimed, unpaid (migrateCurve).
    ...(raw.curveRevision === undefined || raw.curveRevision === null ? {} : { curveRevision: Math.max(1, Math.floor(asNumber(raw.curveRevision, economy.curveRevision))) }), ...(raw.milestoneLedger === true ? { milestoneLedger: true } : {}),
    levelFloor: Math.max(1, Math.floor(asNumber(raw.levelFloor, 1))),
    keptRoster: [...new Set(asStrings(raw.keptRoster))],
    modesUsed: [...new Set(asStrings(raw.modesUsed))],
    bonusRewards: Math.max(0, Math.floor(asNumber(raw.bonusRewards))),
    streak: { current: Math.max(0, asNumber(streak.current)), best: Math.max(0, asNumber(streak.best)), lastWinDay: typeof streak.lastWinDay === "string" ? streak.lastWinDay : null,
      ...(typeof streak.lastFirstWinBonusDay === "string" || streak.lastFirstWinBonusDay === null ? { lastFirstWinBonusDay: streak.lastFirstWinBonusDay } : {}),
      // The paid result that last set the streak, so a sync keeps the later copy's streak (engine mergeStreaks).
      // A record saved before stamps existed reads as the baseline (sequence 0): it loses to any stamped result.
      lastResult: typeof streak.lastResult === "string" ? streak.lastResult : economyStreakBaseline,
    },
    stats: { wins: Math.max(0, asNumber(stats.wins)), losses: Math.max(0, asNumber(stats.losses)), byMode: Object.fromEntries(Object.entries(byMode).map(([mode, entry]) => [mode, { wins: asNumber(entry?.wins), losses: asNumber(entry?.losses) }])) },
    receipts: Array.isArray(raw.receipts) ? (raw.receipts as CareerState["receipts"]) : [],
    foils: [...new Set(asStrings(raw.foils))],
    usage: Object.fromEntries(Object.entries((raw.usage && typeof raw.usage === "object" ? raw.usage : {}) as Record<string, { plays?: unknown; wins?: unknown }>).map(([key, entry]) => [key, { plays: Math.max(0, Math.floor(asNumber(entry?.plays))), wins: Math.max(0, Math.floor(asNumber(entry?.wins))) }])),
    openDojo: raw.openDojo === true,
    // A career from before the Timesheet has only the old auto-battle cap: it reads as today's use, with no carry.
    timesheet: readTimesheet(raw.timesheet, raw.capped) as TimesheetLedger,
    // A career from before Paid Time Off has nothing banked.
    ...(raw.pto ? { pto: readPaidTimeOff(raw.pto) } : {}),
    // A career saved before the ledger has none: the engine books its balance once, the same way on every copy.
    ...(asLedger(raw.ledger) ? { ledger: asLedger(raw.ledger)! } : {}),
    ...(asStrings(raw.claimedGrants).length ? { claimedGrants: [...new Set(asStrings(raw.claimedGrants))].sort() } : {}),
    ...(Object.keys(asCounts(raw.storyFinishes)).length ? { storyFinishes: asCounts(raw.storyFinishes) } : {}),
    ...(Object.keys(asCounts(raw.storySlots)).length ? { storySlots: asCounts(raw.storySlots) } : {}),
    // The one-collection migration's stamp survives every reload, so it never runs twice (it would add stamps again).
    ...(collectionMigrationOf(raw.collectionMigration) ? { collectionMigration: collectionMigrationOf(raw.collectionMigration)! } : {}),
    ...(laterDay(raw.latestDay as string, null) ? { latestDay: raw.latestDay as string } : {}),
    ...(raw.paidIds === undefined ? {} : { paidIds: writePaidIds(readPaidIds(raw.paidIds)) }),
  };
}

// ---- The store ------------------------------------------------------------------------------

/**
 * What the pages see. "career": a working profile. "read-only": a newer schema is stored, so it is
 * shown and exportable but never written. "unavailable": this browser keeps no records (storage is
 * blocked), so the site falls back to Open Dojo. "everything": packs.json unlocks everything.
 */
export type CareerSnapshot = {
  status: "career" | "read-only" | "unavailable" | "everything"; state: CareerState | null; restoredFromBackup: boolean;
  /** "import": the last change merged another copy of the career (a save file or code), not something played here. */
  changedBy?: "import";
  /** The last change is held in memory only: its write failed (storage full or blocked) and waits for a retry. */
  unsaved?: boolean;
};
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type StoreOptions = { storage: () => StorageLike | null; now?: () => Date; random?: () => number; earnRules?: unknown };
/**
 * How much of an idea's pay rule one event uses (engine/economy/earn-rules.mjs ideaPay): `units` paid now, `unitsToday`
 * already paid today (the rule's unitsPerDay cap), `fullPaidToday` full-pay events already today (fullPayPerDay), and
 * `practice` (a Redo the Meeting bout: pays nothing).
 */
export type IdeaUsage = { units?: number; unitsToday?: number; fullPaidToday?: number; practice?: boolean; /** The card the event names (a collection key), for a rule with `eventCard`: the Daily Bout's card. */ card?: string };

/** The day a change is filed on: the clock's, never before the career's latest day filed (app/today/local-day.ts). */
const filedDay = (state: CareerState, date: Date) => calendarDay(filedDate(date, state.latestDay));

type PaidChange = (state: CareerState, day: string, at: string) => { state: CareerState; payroll: Payroll };
const notACareer = (status: CareerSnapshot["status"]) => emptyPayroll(status === "everything" ? "unlock-everything" : "no-career");
export function createCareerStore({ storage, now = () => new Date(), random = Math.random, earnRules = packsJson.earnRules }: StoreOptions) {
  let snapshot: CareerSnapshot | null = null;
  const listeners = new Set<() => void>();

  /** A stored career: `future` when a newer build wrote it, `older` when it carries an older schema than this one. */
  const readRecord = (key: string): { state: CareerState | null; future: boolean; older: boolean } => orWhenStorageFails(() => {
    const text = storage()?.getItem(key);
    if (!text) return { state: null, future: false, older: false };
    const record = JSON.parse(text) as { checksum?: string; data?: Record<string, unknown> };
    if (!record?.data || record.checksum !== crc32(JSON.stringify(record.data))) return { state: null, future: false, older: false };
    const schema = asNumber(record.data.schema);
    return { state: normalizeState(record.data), future: schema > CAREER_SCHEMA, older: schema < CAREER_SCHEMA };
  }, { state: null, future: false, older: false });

  // A readable career becomes the backup; one this build can't read is kept aside, never written over unseen (unreadable-saves.ts).
  const writeRecord = (state: CareerState, outcome: KeptOutcome = "fresh") => orWhenStorageFails(() => {
    const target = storage(), previous = target?.getItem(CAREER_KEY);
    if (previous && readRecord(CAREER_KEY).state) target?.setItem(CAREER_BACKUP_KEY, previous);
    return writeGuarded(target ?? null, CAREER_KEY, canonicalRecordText(state), "career", (text) => parseStoredRecord(text) !== null, null, outcome);
  }, false);

  /** This device's ledger source: made once and kept on the device (never exported or synced). */
  let deviceSource: string | null = null;
  const ledgerSource = () => {
    if (deviceSource) return deviceSource;
    const made = `device:${Array.from({ length: 2 }, () => Math.floor(random() * 2 ** 32).toString(16).padStart(8, "0")).join("")}`;
    deviceSource = orWhenStorageFails(() => {
      const target = storage();
      const source = target?.getItem(CAREER_SOURCE_KEY) || made;
      target?.setItem(CAREER_SOURCE_KEY, source);
      return source;
    }, made);
    return deviceSource;
  };
  /** A career as this device holds it: its wallet changes booked to this device. */
  const onThisDevice = (state: CareerState) => economy.bookWallet({ ...state, ledgerSource: ledgerSource() });

  const storageWorks = () => orWhenStorageFails(() => {
    const target = storage();
    if (!target) return false;
    target.setItem(`${CAREER_KEY}-probe`, "1");
    target.removeItem(`${CAREER_KEY}-probe`);
    return true;
  }, false);

  /**
   * A career from before mode unlocks (an older track revision) had every mode open: the modes its saves show it has
   * played stay open for good. Runs once, as the career moves to this track.
   */
  const withModeHistory = (state: CareerState): CareerState => {
    if ((state.curveRevision ?? economy.curveRevision) >= economy.curveRevision) return state;
    const hasRecord = (name: string) => orWhenStorageFails(() => storage()?.getItem(`${SAVE_PREFIX}${name}`) != null, false);
    const played = modesEvidenced(state, hasRecord);
    return { ...state, modesUsed: [...new Set([...(state.modesUsed ?? []), ...played])].sort() };
  };

  /**
   * A stored career brought to rest on today's track. A career moved from an older track is written back at once, so
   * the move (and what it paid) happens only once.
   */
  /** Keeps the career as it was before the one-collection migration, once (the save file carries it; app/platform/save-manifest.ts). */
  const keepBeforeOneCollection = (stored: CareerState) => {
    // Storage full or blocked: the migration still runs; the ordinary backup keeps the last save.
    orWhenStorageFails(() => {
      const target = storage();
      if (target && !target.getItem(CAREER_BEFORE_ONE_COLLECTION_KEY)) target.setItem(CAREER_BEFORE_ONE_COLLECTION_KEY, JSON.stringify({ checksum: crc32(JSON.stringify(stored)), data: stored }));
    }, undefined);
  };

  /**
   * `olderSchema`: the stored record carries an older schema. It is written back at once under this one (a ledger
   * career stored as schema 2 must read as newer to a pre-ledger build before it next changes).
   */
  function settleStored(stored: CareerState, olderSchema = false, outcome: KeptOutcome = "fresh"): CareerState {
    const moved = stored.curveRevision === undefined || stored.curveRevision < economy.curveRevision;
    // One collection (cut-over M11): every owned First Printing card, foil and stamp moves onto its Second Printing
    // twin once. Versioned and idempotent; the save before it stays as the backup record (writeRecord).
    const migrated = economy.migrateToOneCollection(stored);
    if (!migrated.summary.already) keepBeforeOneCollection(stored);
    const state = economy.settle(withModeHistory({ ...migrated.state, ledgerSource: ledgerSource() })).state;
    if (moved || olderSchema || !migrated.summary.already || !stored.ledger) writeRecord(state, outcome);
    return state;
  }

  function load(): CareerSnapshot {
    if (economy.unlockEverything) return { status: "everything", state: null, restoredFromBackup: false };
    const primary = readRecord(CAREER_KEY);
    if (primary.future) return { status: "read-only", state: primary.state, restoredFromBackup: false };
    if (primary.state) return { status: "career", state: settleStored(primary.state, primary.older), restoredFromBackup: false };
    if (!storageWorks()) return { status: "unavailable", state: null, restoredFromBackup: false };
    const hadPrimary = orWhenStorageFails(() => Boolean(storage()?.getItem(CAREER_KEY)), false);
    const backup = readRecord(CAREER_BACKUP_KEY);
    if (hadPrimary && backup.state && !backup.future) {
      const restored = settleStored(backup.state, false, "restored");
      writeRecord(restored, "restored");
      return { status: "career", state: restored, restoredFromBackup: true };
    }
    // A new career starts on one collection: the migration has nothing to move and is stamped done.
    const created = onThisDevice(economy.migrateToOneCollection(economy.newCareer({ profileId: Array.from({ length: 4 }, () => Math.floor(random() * 2 ** 32).toString(16).padStart(8, "0")).join(""), createdAt: now().toISOString(), rngSeed: Math.floor(random() * 2 ** 32) || 1 })).state);
    writeRecord(created);
    return { status: "career", state: created, restoredFromBackup: false };
  }

  const notify = () => listeners.forEach((listener) => listener());

  function get(): CareerSnapshot {
    if (!snapshot) snapshot = load();
    return snapshot;
  }

  /** Apply a change to a working career, save it (write-ahead, before any animation) and tell subscribers. */
  function update(change: (state: CareerState) => CareerState, changedBy?: CareerSnapshot["changedBy"]) {
    const current = get();
    if (current.status !== "career" || !current.state) return current.state;
    const changed = change(current.state);
    if (changed === current.state) return changed;
    const next = onThisDevice({ ...changed, latestDay: laterDay(changed.latestDay, filedDay(changed, now()))! });
    const saved = writeRecord(next);
    snapshot = { status: "career", state: next, restoredFromBackup: false, ...(changedBy ? { changedBy } : {}), ...(saved ? {} : { unsaved: true }) };
    recordSaveOutcome(saved, saveTrouble);
    notify();
    return next;
  }

  /** Write a career held in memory only (its last write failed) again; true once it is stored. */
  function retrySave(): boolean {
    const current = snapshot;
    if (!current?.unsaved || !current.state) return recordSaveOutcome(true, saveTrouble);
    const saved = recordSaveOutcome(writeRecord(current.state), saveTrouble);
    if (saved) { snapshot = { status: current.status, state: current.state, restoredFromBackup: current.restoredFromBackup, ...(current.changedBy ? { changedBy: current.changedBy } : {}) }; notify(); }
    return saved;
  }
  const saveTrouble = { area: "career", label: "Your career", retry: retrySave };

  /** A paying change as the door settles it, unwritten: dated by the filing day, and paid once per receipt id, for good. */
  function settlePaid(state: CareerState, apply: PaidChange, date: Date): { state: CareerState; payroll: Payroll } {
    const paid = apply(state, filedDay(state, date), date.toISOString());
    const listed = new Set(state.receipts.map((entry) => entry.matchId));
    const fresh = paid.state.receipts.map((entry) => entry.matchId).filter((id) => !listed.has(id));
    if (fresh.some((id) => idWasPaid({ receipts: [], paidIds: state.paidIds }, id))) return { state, payroll: emptyPayroll("already-paid") };
    return { state: fresh.length ? { ...paid.state, paidIds: withPaidIds(state, fresh) } : paid.state, payroll: paid.payroll };
  }
  /** The one path every payer below goes through. No career (or everything unlocked) files nothing; a payroll whose write failed is marked `unsaved`. */
  function filePaid(apply: PaidChange): Payroll {
    const current = get(), date = now();
    if (current.status !== "career" || !current.state) return notACareer(current.status);
    let payroll = emptyPayroll("no-career");
    update((state) => { const paid = settlePaid(state, apply, date); payroll = paid.payroll; return paid.state; });
    return snapshot?.unsaved && payroll.eligible ? { ...payroll, unsaved: true } : payroll;
  }
  /** A match receipt as the door pays it. Off the clock (a Ladder grudge match): no Merit, never charged to the Timesheet. */
  const matchPay = (receipt: Omit<MatchReceipt, "day" | "at">): PaidChange => (state, day, at) =>
    eventOffClock(receipt.event) ? { state, payroll: emptyPayroll("off-the-clock") } : economy.applyMatchResult(state, { ...receipt, day, at });
  /** File a match receipt as it is (fileResult and the deprecated recordMatch both come here). */
  const fileReceipt = (receipt: Omit<MatchReceipt, "day" | "at">): Payroll => filePaid(matchPay(receipt));

  /** An event's rewards, paid once per receipt id: the one grant path behind grantRewards and fileIdeaPay. */
  function grantEventRewards(grant: { receiptId: string; mode: string; rewards: Reward[]; runId?: string }): Payroll {
    return filePaid((state, _day, at) => economy.grantRewards(state, { ...grant, at }));
  }
  return {
    get,
    ledgerSource,
    retrySave,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    /** Drop the cached snapshot (another tab wrote the record) and tell subscribers. */
    reload() { snapshot = null; notify(); },
    setOpenDojo(on: boolean) { return update((state) => (state.openDojo === on ? state : { ...state, openDojo: on })); },
    openBooster(seriesId: string, options: { grantId?: string | null } = {}) {
      let result: { cards: string[]; foils: string[]; error: string | null } = { cards: [], foils: [], error: get().status === "career" ? null : "no-career" };
      update((state) => {
        const opened = economy.openBooster(state, seriesId, now().toISOString(), options);
        result = { cards: opened.cards, foils: opened.foils ?? [], error: opened.error };
        return opened.error ? state : opened.state;
      });
      return result;
    },
    /**
     * A foil earned outside packs (finishing a fighter's campaign: a foil of that fighter's character card). Cosmetic,
     * granted once: a second award of the same card changes nothing. False when there is no career to hold it.
     */
    awardFoil(key: string) {
      let awarded = false;
      update((state) => {
        if ((state.foils ?? []).includes(key)) return state;
        awarded = true;
        return { ...state, foils: [...(state.foils ?? []), key] };
      });
      return awarded;
    },
    /** Spend a Foil Sheet: one foil from every card not yet held in foil, seeded, never a repeat. */
    drawFoil() {
      let result: { foils: string[]; error: string | null } = { foils: [], error: get().status === "career" ? null : "no-career" };
      update((state) => {
        const drawn = economy.drawFoil(state, now().toISOString());
        result = { foils: drawn.foils, error: drawn.error };
        return drawn.error ? state : drawn.state;
      });
      return result;
    },
    /** An event's rewards (Story Mode, the Ladder, ...), paid once per receipt id: Foil Sheets, tickets, Merit. */
    grantRewards: grantEventRewards,
    /**
     * The reward door for an idea's pay (content/packs.json earnRules.ideas, lane 21's F5): what the rule `ruleId` pays
     * for `usage` is worked out here, by the one earn-rule reader, so no caller names an amount. A rule that is off, a
     * practice bout or a used-up daily cap pays nothing ("rule-off"). Paid once per `receiptId` (one ledger entry, the
     * same grant path as every event reward); a second filing of the same receipt is "already-paid".
     */
    /** `runId`: the Ladder run an award was earned in, kept on its receipt (the run end's Merit figure reads it). */
    fileIdeaPay(ruleId: string, receiptId: string, usage: IdeaUsage = {}, { runId }: { runId?: string } = {}): Payroll {
      const grants = ideaPay(earnRules, ruleId, usage) as Record<string, number>;
      const rewards = Object.entries(grants).filter(([kind]) => kind !== EVENT_CARD || usage.card).map(([kind, count]) => (kind === EVENT_CARD ? { kind, count, catalogId: usage.card } : { kind, count }));
      return rewards.length ? grantEventRewards({ receiptId, mode: `idea:${ruleId}`, rewards, ...(runId ? { runId } : {}) }) : emptyPayroll("rule-off");
    },
    /** Note that the player has played a mode, so it stays open for them whatever the table says later. */
    noteModesUsed(modes: string[]) {
      return update((state) => {
        const fresh = modes.filter((mode) => !(state.modesUsed ?? []).includes(mode));
        return fresh.length ? { ...state, modesUsed: [...(state.modesUsed ?? []), ...fresh].sort() } : state;
      });
    },
    /** File one card outside a booster (Lost & Found's pick); a `grantId` makes it once per career. */
    claimCard(catalogId: string, options: { grantId?: string | null } = {}) {
      let result: { cards: string[]; error: string | null } = { cards: [], error: get().status === "career" ? null : "no-career" };
      update((state) => { const claimed = economy.claimCard(state, catalogId, options); result = { cards: claimed.cards, error: claimed.error }; return claimed.error ? state : claimed.state; });
      return result;
    },
    /**
     * The one reward door: every finished match's Merit is filed here, once per match id. It owns the "is this a
     * career?" gate (no career, everything unlocked, or off the clock: nothing is filed and the payroll says why, see
     * `filedInCareer`), the Timesheet/Paid Time Off split (`source`: a match played without its player is charged to that
     * Timesheet source, and `unpaid`, "Keep going unpaid", files it for no Merit; one played by hand may draw Paid Time
     * Off) and the Merit split (what counts toward the Clearance Level and what is Spare Merit, credited by the economy).
     */
    fileResult(receipt: Omit<MatchReceipt, "day" | "at">, source: ResultSource = "hand", options: FilingOptions = {}): Payroll {
      return fileReceipt(timesheetReceipt(receipt, source, options));
    },
    /** What fileResult would pay now, through the same gates (career, off the clock, already paid, filing day), writing nothing. */
    forecastResult(receipt: Omit<MatchReceipt, "day" | "at">, source: ResultSource = "hand", options: FilingOptions = {}): Payroll {
      const current = get();
      return current.status !== "career" || !current.state ? notACareer(current.status) : settlePaid(current.state, matchPay(timesheetReceipt(receipt, source, options)), now()).payroll;
    },
    /** @deprecated The reward door is `fileResult`; this stays until lanes 16, 18 and 23 switch their callers. */
    recordMatch(receipt: Omit<MatchReceipt, "day" | "at">): Payroll {
      return fileReceipt(receipt);
    },
    /** File a finished Field Test run's commendation once (packs.json earnRules.fieldTestRun). */
    recordFieldTestRun(run: FieldRunFiling): Payroll {
      return filePaid((state, day, at) => economy.applyFieldTestRun(state, { ...run, day, at }));
    },
    /** Today's Timesheet (the brass meter), for one source's room when `source` is given, or null without a career. */
    timesheet(source: TimesheetSource | null = null): TimesheetStatus | null {
      const current = get();
      return current.state ? economy.timesheet(current.state, filedDay(current.state, now()), source) : null;
    },
    /** The Paid Time Off bank, or null without a career. */
    paidTimeOff(): PaidTimeOffStatus | null {
      const current = get();
      return current.state ? economy.paidTimeOff(current.state) : null;
    },
    /** Bank whole hours away as Paid Time Off (app/career/away.ts). Returns what was added. */
    creditPaidTimeOff(hours: number): number {
      let credited = 0;
      update((state) => {
        const banked = economy.applyPaidTimeOffHours(state, hours);
        credited = banked.credited;
        return banked.state;
      });
      return credited;
    },
    /** File a sheet of offline sparring reports once (app/career/away.ts). `perReport`: what each report was paid. */
    recordSparringSheet(sheet: SparringSheetFiling): { payroll: Payroll; perReport: number[] } {
      const current = get();
      const none = (reason: Payroll["reason"]) => ({ payroll: emptyPayroll(reason), perReport: sheet.reports.map(() => 0) });
      if (current.status !== "career" || !current.state) return none(current.status === "everything" ? "unlock-everything" : "no-career");
      let perReport = sheet.reports.map(() => 0);
      const payroll = filePaid((state, day, at) => {
        const paid = economy.applySparringSheet(state, { ...sheet, day, at });
        perReport = paid.perReport;
        return paid;
      });
      return { payroll, perReport };
    },
    /** File the Quarterly Review milestones this week's damage reaches, once each (packs.json earnRules.weeklyBoss). */
    recordWeeklyBoss(result: { week: string; damage: number; bossRevision?: number | null }): Payroll {
      return filePaid((state, _day, at) => economy.applyWeeklyBoss(state, { ...result, at }));
    },
    /** File a won Job Board contract's fee, once per contract per day (packs.json earnRules.jobBoard). */
    recordContract(result: { day: string; contractId: string; tier: string; dispatched?: boolean; control?: MatchReceipt["control"] }): Payroll {
      return filePaid((state, _day, at) => economy.applyJobBoard(state, { ...result, at }));
    },
    /** File a filled Job Board punch card's prize, once per card (packs.json earnRules.jobBoard.punchCard). */
    recordPunchCard(card: number): Payroll {
      return filePaid((state, _day, at) => economy.applyPunchCard(state, { card, at }));
    },
    /** Buy one Supply Cabinet item (engine/economy/shop.mjs): the receipt is saved before anything animates. */
    buy(itemId: string, shop: { buy(state: CareerState, itemId: string, receipt: { id: string; at: string | null }): { state: CareerState; error: string | null } }) {
      let error: string | null = get().status === "career" ? null : "no-career";
      update((state) => {
        const at = now().toISOString();
        const bought = shop.buy(state, itemId, { id: `${at}:${itemId}:${Math.floor(random() * 2 ** 32).toString(16)}`, at });
        error = bought.error;
        return bought.error ? state : bought.state;
      });
      return { error };
    },
    async exportCode() { const state = get().state; return state ? exportCode(state) : null; },
    /** Merge another copy of a career (a profile bundle) into this one: nothing is ever removed. */
    importState(imported: CareerState) {
      const before = get().state;
      const merged = update((state) => economy.mergeCareers(state, withModeHistory(imported)), "import");
      return { before, after: merged };
    },
    /** This career merged with another copy of it (a profile bundle), without storing it: nothing is ever removed. */
    mergedWith(imported: CareerState): CareerState | null {
      const current = get();
      return current.status === "career" && current.state ? economy.mergeCareers(current.state, withModeHistory(imported)) : null;
    },
    /** Read the career a loaded save just stored, marked as an import (what was earned elsewhere is not celebrated). */
    adoptImport() { snapshot = null; snapshot = { ...get(), changedBy: "import" }; notify(); },
    async importCode(code: string) {
      const imported = await parseCode(code);
      const before = get().state;
      const merged = update((state) => economy.mergeCareers(state, withModeHistory(imported)), "import");
      return { before, after: merged };
    },
  };
}

export type CareerStore = ReturnType<typeof createCareerStore>;

/** Pay previews by the reward door's own economy (the Ladder's pay chips, the Job Board's fees): never written, not grants. */
export const forecastMatchPay = (state: CareerState, receipt: MatchReceipt): Payroll => economy.applyMatchResult(state, receipt).payroll;
export const forecastContractPay = (state: CareerState, request: Parameters<Economy["applyJobBoard"]>[1]): Payroll => economy.applyJobBoard(state, request).payroll;
/** Whether a payroll was filed in a career: false when there was none to file in (no career, or everything unlocked). */
export const filedInCareer = (payroll: Payroll) => payroll.reason !== "no-career" && payroll.reason !== "unlock-everything";

function emptyPayroll(reason: Payroll["reason"]): Payroll {
  return { eligible: false, reason, lines: [], merit: 0, tickets: 0, stubs: 0, levelBefore: 0, levelAfter: 0, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } };
}

/** The device's save store (app/platform/save-store.ts), or null where storage is blocked or absent. */
const browserStorage = () => (saveStorage.available ? saveStorage : null);

/** The browser's career store. */
export const careerStore = createCareerStore({ storage: browserStorage });
registerReadable(CAREER_KEY, "career", (text) => parseStoredRecord(text) !== null);

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => { if (event.key === CAREER_KEY) careerStore.reload(); });
}

// ---- Questions the pages ask ----------------------------------------------------------------

/** True when the player is using their collection (not Open Dojo, not a record-less browser). */
export function collectionActive(snapshot: CareerSnapshot = careerStore.get()) {
  return snapshot.status !== "everything" && snapshot.status !== "unavailable" && Boolean(snapshot.state) && !snapshot.state!.openDojo;
}

/**
 * The card pool a new table plays with: the player's manifest (the shared-pool model, with one
 * human at the table), or null for the full catalog when Open Dojo is on or there is no career.
 */
export function tableCardPool(_snapshot: CareerSnapshot = careerStore.get()): string[] | null {
  // Every card is playable (owner decision 140): the collection records cards, stamps and foils, never what a table
  // may deal. Fighters and Bosses stay unlockable (playableCharacters, playableBosses).
  return null;
}

/** Characters the player may choose, or null when every Character is available. */
export function playableCharacters(snapshot: CareerSnapshot = careerStore.get()): Set<string> | null {
  return collectionActive(snapshot) ? economy.unlockedRoster(snapshot.state!).characters : null;
}

/** Boss Profiles a Boss Blitz ladder may draw from, or null when every Boss is available. */
export function playableBosses(snapshot: CareerSnapshot = careerStore.get()): Set<string> | null {
  return collectionActive(snapshot) ? economy.unlockedRoster(snapshot.state!).bosses : null;
}

/** A stored career's Clearance Level as it stands on today's track (an older save moves to it first, never demoted). */
export const careerLevel = (state: CareerState) => economy.levelOf(economy.migrateCurve(state));

/** Ticket count, with Ticket Stubs as the partial ticket, and the Foil Sheets held. */
export function walletOf(state: CareerState | null) {
  return { tickets: state?.wallet[TICKET] ?? 0, stubs: state?.wallet[STUB] ?? 0, stubRate: economy.packs.earnRules.currencies.find((currency) => currency.id === STUB)?.exchangeRate ?? 3, sheets: economy.foilCurrency ? state?.wallet[economy.foilCurrency] ?? 0 : 0 };
}

type Currency = { id: string; name: string; plural?: string };
/** A wallet currency's name from data, singular or plural for `count` ("1 Foil Sheet", "3 Foil Sheets"). */
export function currencyName(id: string, count = 1) {
  const currency = (economy.packs.earnRules.currencies as Currency[]).find((entry) => entry.id === id);
  const name = currency?.name ?? id;
  return count === 1 ? name : currency?.plural ?? `${name}s`;
}

export { matchIdFor } from "./match-id.ts";
