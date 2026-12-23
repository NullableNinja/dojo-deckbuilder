// A one-shot hand-off from any page to the #play mat: "start this exact match". Pages that launch a special
// match (the Daily Bout, Orientation Day, puzzles, Case Files, the Field Test) queue a request, then navigate
// to #play; the play page takes it once on arrival. Kept in sessionStorage so a refresh does not relaunch it.
import type { EventContext, SavedSession, SessionMode, SessionSetup, TableOptions } from "../mat/engine-session.ts";
import type { FriendMeta } from "./friend-duel.ts";
import { saveStorage, tryRemove, tryWrite, visitStorage } from "../platform/save-store.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { DIFFICULTIES } from "../../engine/bots/difficulty-levels.mjs";

import { saveKey } from "../platform/save-manifest.ts";
/**
 * A launch's say over Auto battle (docs/auto-battle-plan.md §3.9). `offer: false` hides Auto for this bout (a mode that
 * needs its player); `offer: true` states that the mode offers it (the default for a match against the computer);
 * `start` begins the bout with the player's seat on Auto, in `style` or the player's last style (Story Mode's "Watch").
 * A launch can only narrow who may have Auto (the seats and the event kind decide first), never widen it.
 */
export type AutoLaunch = { offer?: boolean; start?: { style?: string } };

/** What kind of special match this is. The mat and the payroll read it; the engine never does. */
type MatchEvent = { kind: "daily"; day: number } | { kind: string; id?: string; attemptId?: string; day?: number; carbon?: boolean; context?: EventContext; chapter?: string; finishes?: boolean; finishedBefore?: number; practice?: true; from?: string };

export type LaunchRequest = {
  /** Open a completed bout's result without taking the active match slot. */
  resultOnly?: true;
  mode?: SessionMode;
  fighterId: string;
  opponentId: string;
  team?: string[];
  opponentTeam?: string[];
  seed: number;
  table: TableOptions;
  difficulty: string;
  /** The seat this device plays (a postcard), or the first seat to show (pass-and-play). */
  viewSeat?: number;
  /** Boss Blitz: the Bosses to face, in ladder order (a Case File). */
  bossProfiles?: string[];
  /** Boss Blitz: the stages to play (a Story Mode act elite plays one) and a personal encounter per stage. */
  bossStages?: SessionSetup["bossStages"];
  encounters?: SessionSetup["encounters"];
  /** Boss Blitz: the Boss rules revision to deal (the "Try the new Bosses" preview ladder). */
  bossRevision?: SessionSetup["bossRevision"];
  /** Bosses V3: the encounters to face (engine/bosses/v3/content.mjs) and the setting they are played at. */
  bossEncounters?: SessionSetup["bossEncounters"];
  bossTier?: SessionSetup["bossTier"];
  /** A match between friends: pass-and-play or a postcard duel. */
  friends?: FriendMeta;
  /** An explicitly approved prior same-phone save. Null means the slot was empty. */
  hotseatExpectedId?: string | null;
  /** Start mid-run (a Field Test bout): the run's HP, deck changes, Focus and Equipment (engine/positions.mjs). */
  position?: SessionSetup["position"];
  /** Fighters not in the catalog (The Fundamentals' examiners), carried in the setup so saves rebuild them. */
  characterCards?: SessionSetup["characterCards"];
  /** Auto battle for this bout: offered (the default against the computer), hidden, or started on Auto. */
  auto?: AutoLaunch;
} & ({ event: MatchEvent; restore?: SavedSession } | { event?: undefined; restore: SavedSession });

/** The launch option every mode that offers Auto battle sends (docs/auto-battle-plan.md §3.9). */
export const OFFERS_AUTO: AutoLaunch = { offer: true };
/** The launch option of a mode that needs its player at the table (a puzzle, an exam, a lesson). */
export const NEEDS_THE_PLAYER: AutoLaunch = { offer: false };

const KEY = saveKey("paper-fu-launch-v1");
/** Where the #play mat keeps the engine duel in progress (app/mat/match-table.tsx), so a page can tell one is waiting. */
export const ENGINE_DUEL_STORAGE_KEY = saveKey("ddb-engine-duel");

/** The event of the engine duel the mat has saved mid-bout, if any (a mode offers "Back to the bout" for its own). */
export function savedDuelEvent(): SessionSetup["event"] | null {
  try { return (JSON.parse(saveStorage.getItem(ENGINE_DUEL_STORAGE_KEY) ?? "null") as SavedSession | null)?.setup?.event ?? null; } catch { /* storage blocked or the record unreadable: use the fallback */ return null; }
}
/** Fired after a launch is queued, so a #play page that is already open can take it at once. */
export const LAUNCH_EVENT = "paper-fu-launch";
let memory: LaunchRequest | null = null;
// The request last read from storage, by its stored text. React may set #play's first render aside and run it again
// before it shows (an update arrived mid-render), and the mat keeps one seed per launch object (app/mat/mat-session.ts
// launchSeed): the same queued request must read back as the same object, or that rerun deals a different bout.
let lastRead: { raw: string; request: LaunchRequest } | null = null;

export function queueLaunch(request: LaunchRequest) {
  memory = request;
  lastRead = null;
  tryWrite(visitStorage, KEY, JSON.stringify(request)); // storage blocked: the in-memory copy is enough
  window.dispatchEvent(new Event(LAUNCH_EVENT));
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const CATALOG_FIGHTERS = new Set(FIGHTER_CARDS.map((card) => card.catalogId));

/** The fighters a request may name: the catalog's, and any it carries itself (The Fundamentals' examiners). */
function knownFighters(value: Record<string, unknown>): (id: unknown) => boolean {
  const carried = Array.isArray(value.characterCards) ? value.characterCards.filter(isRecord).flatMap((card) => [card.catalogId, card.id]) : [];
  return (id) => typeof id === "string" && (CATALOG_FIGHTERS.has(id) || carried.includes(id));
}

/**
 * Whether a stored request is one #play can start: the right shape, and fighters and a difficulty this build knows (a
 * damaged or hand-edited record, or one an older build queued, may not be).
 */
function isLaunchRequest(value: unknown): value is LaunchRequest {
  if (!isRecord(value) || !Number.isFinite(value.seed) || !isRecord(value.table)) return false;
  const { event, restore } = value;
  const hasEvent = isRecord(event) && typeof event.kind === "string";
  // Ordinary bouts have no special event. An already recorded bout still has a full setup and tape to reopen.
  const savedBout = event === undefined && isRecord(restore) && (restore.format === 1 || restore.format === 2) && isRecord(restore.setup) && Array.isArray(restore.decisions);
  if (!hasEvent && !savedBout) return false;
  const known = knownFighters(value);
  const teams = [value.team, value.opponentTeam].filter((team) => team !== undefined);
  return known(value.fighterId) && known(value.opponentId) && teams.every((team) => Array.isArray(team) && team.every(known))
    && typeof value.difficulty === "string" && DIFFICULTIES.includes(value.difficulty);
}

/**
 * The queued request without taking it (safe in a React state initializer, which may run twice: both runs get the same
 * object). A request this build cannot read is dropped and cleared, so #play opens as usual and a reload does not meet
 * it again; Play then tells the player once (`takeDroppedLaunch`).
 */
export function peekLaunch(): LaunchRequest | null {
  let raw: string | null = null;
  try { raw = visitStorage.getItem(KEY); } catch { /* storage blocked: fall back to memory */ }
  if (!raw) return memory;
  if (lastRead?.raw === raw) return lastRead.request;
  let parsed: unknown = null;
  try { parsed = JSON.parse(raw); } catch { /* unreadable: dropped below */ }
  if (isLaunchRequest(parsed)) { lastRead = { raw, request: parsed }; return parsed; }
  clearLaunch();
  dropped = true;
  return null;
}

let dropped = false;
/** Whether a queued match was dropped because this build couldn't read it, once per drop (Play then says so). */
export function takeDroppedLaunch(): boolean {
  const was = dropped;
  dropped = false;
  return was;
}

/** Forget the queued request once it has started. */
export function clearLaunch() {
  memory = null;
  lastRead = null;
  tryRemove(visitStorage, KEY);
}

/** Takes the queued request (once). */
export function takeLaunch(): LaunchRequest | null {
  const request = peekLaunch();
  clearLaunch();
  return request;
}
