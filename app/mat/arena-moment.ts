// Arena moments: a presentation-only reading of the engine's arena-effect events (a status effect landing, stacking,
// arming or wearing off on a fighter) for the reel and the arena effects to show. It reads what the engine logged and
// never reconstructs a status rule.
export type ArenaMoment = {
  index: number;
  player: number;
  kind: string;
  effect?: string;
  effectName?: string;
  amount?: number;
  stacks?: number;
  reason?: string;
};

export type ArenaSeatState = {
  effects: { id: string; name?: string; stacks: number; turns: number | null }[];
  armed: { effect: string; stacks: number } | null;
  reimburse: boolean;
  lastZone: string | null;
};

type ArenaEvent = { type: string; [key: string]: unknown };

/** Read a presentation event without reconstructing any of the engine's status rules. */
export function arenaMomentAt(event: ArenaEvent, index: number): ArenaMoment | null {
  if (event.type !== "arena-effect" || typeof event.player !== "number" || typeof event.kind !== "string") return null;
  return {
    index, player: event.player, kind: event.kind,
    effect: typeof event.effect === "string" ? event.effect : undefined,
    effectName: typeof event.effectName === "string" ? event.effectName : undefined,
    amount: typeof event.amount === "number" ? event.amount : undefined,
    stacks: typeof event.stacks === "number" ? event.stacks : undefined,
    reason: typeof event.reason === "string" ? event.reason : undefined,
  };
}

export function arenaMomentsIn(events: ArenaEvent[], firstIndex: number): ArenaMoment[] {
  return events.flatMap((event, offset) => arenaMomentAt(event, firstIndex + offset) ?? []);
}
