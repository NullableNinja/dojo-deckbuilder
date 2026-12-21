// The Highlight Binder (framework §6.2, SM2-159): up to ten Story bouts kept as replay codes, chosen from the bouts this
// device has archived (app/replay/replay-archive.ts: hand-played and taken-over bouts from the mat, and watched ones from
// Ringside), each replayable in Instant Replay. The binder stays within 64 KB; a code that would not fit is refused.
import { defineRecord } from "../platform/save-record.ts";
import type { ArchivedMatch } from "../replay/replay-archive.ts";
import { saveKey } from "../platform/save-manifest.ts";

export type Highlight = { id: string; at: string; keptAt: string; code: string; fighters: string[]; human: number; winner: number | null; rounds: number; label: string };
export const BINDER_KEY = saveKey("paper-fu-highlight-binder-v1");
export const BINDER_LIMIT = 10;
export const BINDER_BYTES = 64 * 1024;
/** The archive's event kinds that are Story bouts (v2 and the Classic boards). */
const STORY_EVENTS: readonly string[] = ["saga", "story", "story-mode"];

const isHighlight = (entry: unknown): entry is Highlight => Boolean(entry) && typeof (entry as Highlight).id === "string" && typeof (entry as Highlight).code === "string";

/** The binder's record: a list of highlights, newest first; anything unreadable is an empty binder. */
const binderRecord = defineRecord<Highlight[]>({ label: "Story binder",
  key: BINDER_KEY,
  version: 1,
  parse: (value) => (Array.isArray(value) ? value.filter(isHighlight) : []),
  empty: () => [],
});

/** The kept highlights, newest first; anything unreadable is an empty binder. */
export const readBinder = (): Highlight[] => binderRecord.read();

const sizeOf = (entries: Highlight[]) => new TextEncoder().encode(JSON.stringify(entries)).length;

/** Why a bout cannot be kept now, or null: already kept, the binder full (ten), or no room under 64 KB. */
export function keepBlocker(binder: Highlight[], match: ArchivedMatch): string | null {
  if (binder.some((entry) => entry.id === match.id)) return "Already in the binder";
  if (binder.length >= BINDER_LIMIT) return `The binder holds ${BINDER_LIMIT}: take one out first`;
  if (sizeOf([toHighlight(match, ""), ...binder]) > BINDER_BYTES) return "No room left in the binder";
  return null;
}

function toHighlight(match: ArchivedMatch, label: string, now = new Date()): Highlight {
  return { id: match.id, at: match.at, keptAt: now.toISOString(), code: match.code, fighters: [...match.fighters], human: match.human, winner: match.winner, rounds: match.rounds, label };
}

/** Keeps an archived bout (refused, unchanged, when keepBlocker says so). Returns the binder now. */
export function keepHighlight(match: ArchivedMatch, label: string, now = new Date()): Highlight[] {
  const binder = readBinder();
  if (keepBlocker(binder, match)) return binder;
  const next = [toHighlight(match, label, now), ...binder];
  return binderRecord.write(next) ? next : binder;
}

/** Takes a highlight out of the binder. */
export function removeHighlight(id: string): Highlight[] {
  const next = readBinder().filter((entry) => entry.id !== id);
  binderRecord.write(next); // storage blocked: kept this visit
  return next;
}

/** The archived Story bouts that could go in the binder (newest first). */
export const storyBouts = (archive: ArchivedMatch[]) => archive.filter((match) => STORY_EVENTS.includes(match.event ?? ""));
