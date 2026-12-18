// A match kept on the mat. "Leave the mat" asks first (outside UX review, point 2): "Leave and keep this match" keeps
// the mat's own save (`ddb-engine-duel`, written after every move), and Home leads with it as the match to resume.
// Opening Play resumes it; "Forfeit" on the mat is the only way to throw it out. This module reads that save for Home:
// pure, so Node tests can call it, with one storage read on top.
// The rules revision alone (a generated slice, scripts/lib/shell-slices.mjs): this module is in Home's first paint.
import rulesRevisionSlice from "../data/rules-revision.json" with { type: "json" };
import { eventLabel } from "../result/match-events.ts";
import { isRetiredSave } from "../play/retired-match.ts";
import { saveKey, saveStorage } from "../platform/save-store.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { isEmptyText } from "../platform/unreadable-saves.ts";

const RULES_REVISION = rulesRevisionSlice.rulesRevision;

const SAVED_MATCH_RECORD = "ddb-engine-duel";

export type SavedMatch = {
  /** The player's fighter (seat 0) and the first opponent, by catalog ID. */
  fighterId: string;
  opponentId: string | null;
  /** What the match is called on Home: the event's name (Daily Bout, Job Board...) or the mode's. */
  label: string;
  /** Decisions filed so far. */
  moves: number;
  /** Names of fighters the save brought with it (a plain card outside the catalog, like Orientation Day's sparring
   *  partner), so Home can name them; null for a fighter the catalog names. */
  fighterName: string | null;
  opponentName: string | null;
};

const MODE_LABELS: Record<string, string> = {
  "quick-duel": "Quick Duel", "tag-team": "Tag Team", "standard-clash": "Free-for-All", "dojo-drama": "Boss Fight",
};

/** What a match is called: the event's name (Daily Bout, Job Board...) or the mode's. */
export const matchLabelOf = (kind: string | undefined, mode: unknown) => eventLabel(kind) ?? MODE_LABELS[String(mode)] ?? "Quick Duel";

type StoredSession = { format?: unknown; unattended?: unknown; reel?: unknown; setup?: { fighters?: unknown; mode?: string; rulesVersion?: unknown; event?: { kind?: unknown; id?: unknown }; characterCards?: unknown }; decisions?: unknown };

/** The name a save's own fighter cards give a catalog ID, or null (malformed cards are skipped). */
function carriedName(cards: unknown, catalogId: unknown): string | null {
  if (!Array.isArray(cards) || typeof catalogId !== "string") return null;
  const card = cards.find((entry) => typeof entry === "object" && entry !== null && (entry as { catalogId?: unknown }).catalogId === catalogId) as { name?: unknown } | undefined;
  return typeof card?.name === "string" ? card.name : null;
}

/**
 * The kept match in a stored save, or null when there is none or the mat would not resume it: unreadable, or saved
 * under another rules revision (the mat discards those, so Home must not offer them), or handed to Auto (marked
 * unattended: Auto finishes and files it, and its result waits in the pop-up instead; or marked reel: it is playing in
 * the pop-up, docs/auto-battle-reel-plan.md §3.6), or a retired match (app/play/retired-match.ts: dealt in the First
 * Printing; Play still opens the mat on it, which shows the retired notice with Remove).
 */
export function savedMatchFrom(raw: string | null, rulesVersion: string): SavedMatch | null {
  if (!raw) return null;
  let saved: StoredSession | null;
  try { saved = JSON.parse(raw) as StoredSession | null; } catch { return null; }
  const setup = saved?.setup;
  if ((saved?.format !== 1 && saved?.format !== 2) || saved.unattended === true || saved.reel === true || !setup || setup.rulesVersion !== rulesVersion || !Array.isArray(setup.fighters) || isRetiredSave(saved)) return null;
  const [fighterId, opponentId] = setup.fighters as unknown[];
  if (typeof fighterId !== "string") return null;
  const kind = typeof setup.event?.kind === "string" ? setup.event.kind : undefined;
  return {
    fighterId,
    opponentId: typeof opponentId === "string" ? opponentId : null,
    label: matchLabelOf(kind, setup.mode),
    moves: Array.isArray(saved.decisions) ? saved.decisions.length : 0,
    fighterName: carriedName(setup.characterCards, fighterId),
    opponentName: carriedName(setup.characterCards, opponentId),
  };
}

/**
 * Whether Play should open the mat on the saved duel: there is one, and it is not playing in the pop-up (a save marked
 * `reel` and not left unattended belongs to the pop-up; Play opens its setup instead, §3.6). A save left unattended is
 * still opened, so the mat can show its result as before. A record that is not a mat save at all (no format 1 and
 * setup: a damaged or foreign copy) is not resumed either; the mat could not restore it, and Play opens its setup.
 */
export function duelSaveToResume(raw: string | null): boolean {
  if (!raw) return false;
  try {
    const saved = JSON.parse(raw) as StoredSession | null;
    if ((saved?.format !== 1 && saved?.format !== 2) || typeof saved.setup !== "object" || saved.setup === null) return false;
    return !(saved.reel === true && saved.unattended !== true);
  } catch { return true; }
}

/** A stored slot text that is a mat save in shape (format 1 or 2, with a setup); the mat's full check is resumable-save.ts. */
export function isMatSave(text: string): boolean {
  try { const saved = JSON.parse(text); return (saved?.format === 1 || saved?.format === 2) && typeof saved.setup === "object" && saved.setup !== null; } catch (error) { softFailure("duel-save-not-json", error); return false; }
}

/**
 * Whether the mat's save slot holds anything a new match would replace: a match Play would resume, or a record this
 * build can't read (it counts as occupied, so starting a new match asks first; it is never replaced unasked).
 */
export function duelSlotOccupied(): boolean {
  let raw: string | null = null;
  try { raw = saveStorage.getItem(saveKey(SAVED_MATCH_RECORD)); } catch (error) { softFailure("duel-slot-read", error); return false; }
  return duelSaveToResume(raw) || (!isEmptyText(raw) && !isMatSave(raw!));
}

/** Whether the duel saved on this device is one Play should resume (see duelSaveToResume). */
export function storedDuelToResume(): boolean {
  try { return duelSaveToResume(saveStorage.getItem(saveKey(SAVED_MATCH_RECORD))); } catch { /* storage blocked or the record unreadable: use the fallback */ return false; }
}

/** The match kept on this device, if the mat would resume it. */
export function readSavedMatch(): SavedMatch | null {
  let raw: string | null = null;
  try { raw = saveStorage.getItem(saveKey(SAVED_MATCH_RECORD)); } catch { /* storage blocked: nothing was kept */ }
  return savedMatchFrom(raw, RULES_REVISION);
}
