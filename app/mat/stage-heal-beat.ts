// The between-stage heal of a Boss Blitz fight as a moment on the mat (owner decision Dec 21): the latest heal or
// coach's Patch up in the engine's event log (boss-stage-heal, boss-stage-patch), shown once for BEAT_MS. The hook is mounted for the whole fight, from its
// first render (app/mat/boss-telegraph.tsx, beside the V3 announcer), so a heal that happens while the Boss's header is
// down between stages still shows, and a saved fight that reopens does not replay the heal already in its log.
import { useEffect, useRef, useState } from "react";

export const BEAT_MS = 2600;
type Beat = { key: number; line: string };
type HealEvent = { type: string; amount?: unknown; name?: unknown; hp?: unknown; othersHeal?: unknown };
const BEAT_EVENTS = new Set(["boss-stage-heal", "boss-stage-patch"]);

/** What the beat says: the team heal, or who the coach's call brought back. */
export const stageBeatLine = (event: HealEvent) => event.type === "boss-stage-patch"
  ? `Between stages: ${String(event.name ?? "your fighter")} is back in at ${Number(event.hp) || 0} HP; everyone else heals up to ${Number(event.othersHeal) || 0}`
  : `Between stages: your team heals up to ${Number(event.amount) || 0}`;

/** The latest between-stage heal: its place in the event log (a key, so each heal shows once) and its line; null
 * before the first. "Up to": a fighter is never healed past max HP, and a K.O.'d one is not healed at all. */
export function stageHealBeat(game: unknown): Beat | null {
  const events = (game as { events?: HealEvent[] }).events ?? [];
  let at = events.length - 1;
  while (at >= 0 && !BEAT_EVENTS.has(events[at].type)) at -= 1;
  return at < 0 ? null : { key: at, line: stageBeatLine(events[at]) };
}

/** The heal to show now, or null: a new heal for its moment, then nothing until the next. */
export function useStageHealBeat(game: unknown): Beat | null {
  const beat = stageHealBeat(game);
  const seen = useRef(beat?.key ?? null);
  const [shown, setShown] = useState<Beat | null>(null);
  useEffect(() => {
    if (!beat || beat.key === seen.current) return;
    seen.current = beat.key;
    setShown(beat);
    const timer = setTimeout(() => setShown((current) => (current?.key === beat.key ? null : current)), BEAT_MS);
    return () => clearTimeout(timer);
  }, [beat?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  return shown;
}
