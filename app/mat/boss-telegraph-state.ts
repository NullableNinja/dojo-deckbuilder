// What the mat can show of a Boss encounter (docs/boss-encounter-contract.md, "Events the mat can show"): the phase
// the Boss is in and the Attack it has telegraphed, read from the engine's encounter state (engine/bosses/boss-seat.mjs).
// Pure and framework-free, so Node tests read a real session with it. Presentation only: nothing here changes a rule.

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
