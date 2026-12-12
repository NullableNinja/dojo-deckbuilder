// What Home's hero leads with (owner, Dec 7: Home should not shout about the Daily Bout). The player's own game comes
// first: a match they left on the mat and kept (app/mat/saved-match.ts), else a Story Mode run in progress, else a calm
// Play preview of the player's own fighter. The Daily Bout is one quiet row in Today (app/today/today-checklist.tsx). Pure,
// for tests.
import type { SagaStatus } from "../story/story-status.ts";
import type { FighterRecord } from "../career/personnel.ts";
import type { SavedMatch } from "../mat/saved-match.ts";

/** Two standees on the stage, or one (`opponentId` null) when there is nobody honest to put opposite: Story Mode. */
export type FaceOff = { fighterId: string; opponentId: string | null };

export type HomeHero =
  | { kind: "match"; match: SavedMatch; faceOff: FaceOff }
  | { kind: "story"; run: NonNullable<SagaStatus["active"]>; faceOff: FaceOff }
  | { kind: "play"; faceOff: FaceOff; lastPlayed: boolean };

/**
 * The player's own fighter: the one played most recently on this device (the Personnel Files' `lastPlayed`), ties
 * going to the one with more matches, then to catalog order. Before any match, the first fighter on the roster.
 * `rosterIds` (the fighters Home has stage art for, in catalog order) must not be empty.
 */
export function homeFighter(records: Readonly<Record<string, FighterRecord>>, rosterIds: readonly string[]): { id: string; lastPlayed: boolean } {
  const played = rosterIds.filter((id) => records[id]?.matches);
  if (!played.length) return { id: rosterIds[0], lastPlayed: false };
  const latest = played.reduce((best, id) => playedLater(records[id], records[best]) ? id : best);
  return { id: latest, lastPlayed: true };
}

const playedLater = (a: FighterRecord, b: FighterRecord) =>
  a.lastPlayed > b.lastPlayed || (a.lastPlayed === b.lastPlayed && a.matches > b.matches);

/** A sparring partner for the preview: the next fighter on the roster after yours, so it never changes by day. */
export function sparringPartner(fighterId: string, rosterIds: readonly string[]): string | null {
  if (rosterIds.length < 2) return null;
  const index = rosterIds.indexOf(fighterId);
  return rosterIds[(index + 1) % rosterIds.length];
}

/** What the hero leads with. `rosterIds` must not be empty; `match` is the match kept on the mat, if any. */
export function homeHero(story: SagaStatus, records: Readonly<Record<string, FighterRecord>>, rosterIds: readonly string[], match: SavedMatch | null = null): HomeHero {
  const own = homeFighter(records, rosterIds);
  if (match) {
    // Fighters without Home stage art (a Forge card, a Boss) fall back to the player's own, and to no opponent.
    const fighterId = rosterIds.includes(match.fighterId) ? match.fighterId : own.id;
    const opponentId = match.opponentId && rosterIds.includes(match.opponentId) && match.opponentId !== fighterId ? match.opponentId : null;
    return { kind: "match", match, faceOff: { fighterId, opponentId } };
  }
  if (story.active) {
    // The run's lead alone: the board's opponents change space by space, so nobody stands opposite.
    const lead = story.active.fighterId;
    return { kind: "story", run: story.active, faceOff: { fighterId: lead && rosterIds.includes(lead) ? lead : own.id, opponentId: null } };
  }
  return { kind: "play", faceOff: { fighterId: own.id, opponentId: sparringPartner(own.id, rosterIds) }, lastPlayed: own.lastPlayed };
}
