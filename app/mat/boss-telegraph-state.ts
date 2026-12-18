// What the mat can show of a Boss encounter (docs/boss-encounter-contract.md, "Events the mat can show"): the phase
// the Boss is in and the Attack it has telegraphed, read from the engine's encounter state (engine/bosses/boss-seat.mjs),
// and where the player aims their Attacks on a Boss with parts (Bosses V3's header sets it: app/mat/boss-v3-strip.tsx).
// Pure and framework-free, so Node tests read a real session with it, and reading never advances the engine's RNG.
// Presentation only: nothing here changes a rule.

type Intent = { id: string; name: string; telegraph: string; power?: number; target?: string | null };
type EncounterGame = {
  encounter?: () => { id: string; title?: string | null; phases: { id: string; name: string; transition?: string | null }[] } | null;
  encounterState?: { phase: number; telegraphed: { intent: Intent; card: { zone?: string; name?: string } } | null } | null;
  boss?: { defeated?: boolean; hp?: number } | null;
};

type BossTelegraph = {
  encounter: string; title: string | null;
  phase: { index: number; count: number; name: string; transition: string | null };
  /** The Attack the Boss has announced for its next turn, or null when nothing is telegraphed. */
  intent: { name: string; telegraph: string; zone: string | null } | null;
};

/** The encounter on the mat now, or null in a game without one (every match but an encounter's Boss stage). */
export function bossTelegraph(game: unknown): BossTelegraph | null {
  const boss = game as EncounterGame;
  const encounter = typeof boss.encounter === "function" ? boss.encounter() : null;
  const state = boss.encounterState;
  if (!encounter || !state || boss.boss?.defeated) return null;
  const phase = encounter.phases[state.phase];
  if (!phase) return null;
  const telegraphed = state.telegraphed;
  return {
    encounter: encounter.id, title: encounter.title ?? null,
    phase: { index: state.phase, count: encounter.phases.length, name: phase.name, transition: phase.transition ?? null },
    intent: telegraphed ? { name: telegraphed.intent.name, telegraph: telegraphed.intent.telegraph, zone: telegraphed.card.zone ?? null } : null,
  };
}

type ActionLike = { type: string; playerId?: number; cardId?: string; part?: string };
/** Where the player aims their Attacks in each game (the core when unset). Presentation state only. */
const aims = new WeakMap<object, string | null>();
export const bossAimOf = (game: unknown) => (game && typeof game === "object" ? aims.get(game) ?? null : null);
export function setBossAim(game: unknown, part: string | null) { if (game && typeof game === "object") aims.set(game, part); }

/**
 * A play-attack aimed where the player chose on the Boss header: the engine's legal action for the same card aimed at
 * that part, when there is one; otherwise the action unchanged (the core).
 */
export function aimedAction<T extends ActionLike>(game: unknown, action: T, part: string | null = bossAimOf(game)): T {
  if (!part || action.type !== "play-attack" || action.part) return action;
  const legal = (game as { getLegalActions?: (seat?: number) => T[] }).getLegalActions?.(action.playerId) ?? [];
  return legal.find((entry) => entry.type === "play-attack" && entry.cardId === action.cardId && entry.part === part) ?? action;
}
