// Lost & Found (docs/cleanup/plan.md 2.7, idea 6): once a local day, a coworker leaves an opened pack in their locker.
// The pack comes from the REAL pack opener (engine/economy/collection.mjs openBooster, run on a throwaway copy of the
// career so nothing is spent or filed), seeded by the day plus a salt kept on this install, so two players never share
// one answer key. The cards go face down in a shuffled tray and the player takes one blind; that card is filed through
// the one outside-a-booster door (claimCard). No new currency.
//
// Whether it is on is data: the `lost-and-found` rule in content/packs.json earnRules.ideas (read through the one
// earn-rule reader, engine/economy/earn-rules.mjs). Off (`enabled: false`) shows nothing; on, `freeClaimsPerDay` (1)
// free blind picks a day, which wait until the player has filed a match that day (owner, Dec 17). The rule's `cost` (a
// Ticket Stub for a further claim) is not offered yet: one pick a day.
import { ideaRule } from "../../engine/economy/earn-rules.mjs";
import { Rng } from "../../engine/rng.mjs";
import livingIndex from "../data/living-dojo/index.json" with { type: "json" };
import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { writeGuarded } from "../platform/unreadable-saves.ts";

export const LOST_AND_FOUND_KEY = saveKey("paper-fu-lost-and-found-v1");
const TICKET = "booster-ticket";

type SeriesView = { id: string; unlocked: boolean; complete: boolean };
/** The slice of the career economy Lost & Found uses: the series list and the real pack opener. */
export type LostAndFoundEconomy<S> = {
  seriesStatus(state: S): SeriesView[];
  openBooster(state: S, seriesId: string): { cards: string[]; error: string | null };
};
type CareerLike = { rngSeed: number; packSerial: number; wallet: Record<string, number> };

/** A day's tray: whose locker, which series, and the cards in their face-down order. */
type FoundPack = { day: string; owner: string; seriesId: string; cards: string[] };
/** What this install keeps: its salt and the last day's claim (the tray as it was, and the slot taken). */
type LostAndFoundRecord = { version: 1; salt: number; claimed: { day: string; owner: string; seriesId: string; cards: string[]; picked: number } | null };
type Store = Pick<Storage, "getItem" | "setItem">;

/** Free picks a day from packs.json earnRules.ideas `lost-and-found`: 0 while the rule is missing or off. */
export function picksPerDay(earnRules: unknown): number {
  const rule = ideaRule(earnRules, "lost-and-found") as { freeClaimsPerDay?: unknown } | null;
  const picks = Number(rule?.freeClaimsPerDay ?? 0);
  return Number.isFinite(picks) && picks > 0 ? Math.floor(picks) : 0;
}

/** The player's local calendar day, "2026-12-12": one "today" for every daily. */
export const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** One 32-bit seed from the day and the install's salt (FNV-1a over the text, then the salt mixed in). */
export function daySeed(day: string, salt: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${day}:${salt >>> 0}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return (hash ^ Math.imul(salt >>> 0, 0x9e3779b1)) >>> 0 || 1;
}

/** The coworkers whose lockers turn things up: the Living Dojo's people (app/data/living-dojo/index.json). */
const COWORKERS = (livingIndex as { fighters: { name: string }[] }).fighters.map((entry) => entry.name.split(",")[0].trim()).filter(Boolean);

/**
 * The tray for `day`: a series the career can still collect, a pack from the real opener under the day's seed, and the
 * cards shuffled face down. Null when nothing is left to find (every open series complete) or the opener refuses.
 */
export function foundPack<S extends CareerLike>(economy: LostAndFoundEconomy<S>, state: S, day: string, salt: number): FoundPack | null {
  const seed = daySeed(day, salt);
  const rng = new Rng(seed);
  const open = economy.seriesStatus(state).filter((series) => series.unlocked && !series.complete);
  const series = rng.pick(open);
  if (!series) return null;
  const copy = { ...state, rngSeed: seed, packSerial: 0, wallet: { ...state.wallet, [TICKET]: 1 } };
  const opened = economy.openBooster(copy, series.id);
  if (opened.error || !opened.cards.length) return null;
  return { day, owner: rng.pick(COWORKERS) ?? "a coworker", seriesId: series.id, cards: rng.shuffle([...opened.cards]) };
}

/** This install's record. A missing or unreadable one starts fresh with a new salt (nothing to lose: one day's claim). */
export function readRecord(storage: Store, newSalt: () => number = randomSalt): LostAndFoundRecord {
  const kept = peekRecord(storage);
  if (kept) return kept;
  const fresh: LostAndFoundRecord = { version: 1, salt: newSalt() >>> 0, claimed: null };
  writeRecord(storage, fresh);
  return fresh;
}

/** This install's record as stored, or null before the first visit: never writes (the Today row reads with this). */
export function peekRecord(storage: Store): LostAndFoundRecord | null {
  try {
    const parsed = JSON.parse(storage.getItem(LOST_AND_FOUND_KEY) ?? "null") as Partial<LostAndFoundRecord> | null;
    return parsed?.version === 1 && Number.isInteger(parsed.salt) ? { version: 1, salt: parsed.salt as number, claimed: parsed.claimed ?? null } : null;
  } catch (error) { softFailure("lost-and-found: unreadable record", error); return null; }
}

function writeRecord(storage: Store, record: LostAndFoundRecord) {
  if (!writeGuarded(storage, LOST_AND_FOUND_KEY, JSON.stringify(record), "Lost & Found record", (text) => peekRecord({ getItem: () => text, setItem() {} }) !== null)) softFailure("lost-and-found: record not saved (storage blocked), the salt lasts this visit", new Error("not stored"));
}

function randomSalt(): number {
  const words = new Uint32Array(1);
  globalThis.crypto?.getRandomValues?.(words);
  return words[0] || (Date.now() >>> 0);
}

/** A receipt as the career keeps it: enough to tell a filed match (an engine mode) from a grant, and when it was filed. */
type FiledReceipt = { mode: string; at?: string | null };

/**
 * Whether a match was filed on the local `day`: a receipt of one of the engine's match modes (packs.json earnRules.modes;
 * grants file under "idea:…", "job-board" and the like) whose filing time falls on that day.
 */
export function filedMatchToday(receipts: readonly FiledReceipt[], matchModes: readonly string[], day: string): boolean {
  const modes = new Set(matchModes);
  return receipts.some((receipt) => modes.has(receipt.mode) && typeof receipt.at === "string" && !Number.isNaN(Date.parse(receipt.at)) && localDay(new Date(receipt.at)) === day);
}

/** True once today's pick is taken on this install. */
export const claimedToday = (record: LostAndFoundRecord, day: string) => record.claimed?.day === day;

/** The career's grant id for a day's pick: kept in claimedGrants, so the pick is once a day per career, not per install. */
export const lostAndFoundGrant = (day: string) => `lost-and-found:${day}`;
/** True once the career took `day`'s pick, on this install or another. */
export const pickedInCareer = (claimedGrants: readonly string[] | undefined, day: string) => (claimedGrants ?? []).includes(lostAndFoundGrant(day));

type ClaimError = "off" | "waiting" | "claimed" | "empty" | "bad-slot" | "not-filed";
/**
 * Take the card in face-down `slot` of today's tray, once a match has been filed today (`matchFiledToday`). `file` files
 * it into the career (careerStore.claimCard) and says whether it landed; only then is the day marked, so a refused
 * filing never costs the day's pick.
 */
export function claimSlot(record: LostAndFoundRecord, pack: FoundPack | null, slot: number, options: { storage: Store; picks: number; matchFiledToday: boolean; pickedInCareer?: boolean; file: (catalogId: string) => boolean }): { record: LostAndFoundRecord; card: string | null; error: ClaimError | null } {
  if (options.picks < 1) return { record, card: null, error: "off" };
  if (!options.matchFiledToday) return { record, card: null, error: "waiting" };
  if (!pack) return { record, card: null, error: "empty" };
  if (claimedToday(record, pack.day) || options.pickedInCareer) return { record, card: null, error: "claimed" };
  const card = pack.cards[slot];
  if (!card) return { record, card: null, error: "bad-slot" };
  if (!options.file(card)) return { record, card: null, error: "not-filed" };
  const next: LostAndFoundRecord = { ...record, claimed: { day: pack.day, owner: pack.owner, seriesId: pack.seriesId, cards: pack.cards, picked: slot } };
  writeRecord(options.storage, next);
  return { record: next, card, error: null };
}

/** The locker's line while it waits for the day's first filed match. */
export const WAITING_NOTE = "Opens after today's first match";

/**
 * Today's status for the Today rows registry (app/today/today-rows.ts): shown only when Lost & Found is on and there is
 * something to find or a pick taken. `record` is null before the first visit (no salt yet, so no owner to name).
 * `matchFiledToday`: whether the pick is open yet; until then the note says it waits for the day's first match.
 * `takenInCareer`: the career took today's pick, perhaps on another install.
 */
export function todayStatus(record: LostAndFoundRecord | null, pack: FoundPack | null, day: string, picks: number, matchFiledToday = true, takenInCareer = false): { shown: boolean; done: boolean; label: string; note: string } {
  const done = (record ? claimedToday(record, day) : false) || takenInCareer;
  if (picks < 1 || (!pack && !done)) return { shown: false, done, label: "Lost & Found", note: "" };
  const owner = done ? record?.claimed?.owner : record ? pack?.owner : null;
  const locker = owner ? `${owner}'s locker` : "A coworker's locker";
  const note = done ? `Picked from ${locker.replace(/^A /, "a ")}` : matchFiledToday ? `${locker} · one blind pick` : `${locker} · ${WAITING_NOTE.toLowerCase()}`;
  return { shown: true, done, label: "Lost & Found", note };
}
