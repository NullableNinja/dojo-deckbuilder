// The recap after a Fundamentals exam: which of the examiner's checks the learner really did, read from the bout's
// event log for the learner's seat.
import type { EngineEvent } from "../mat/engine-session.ts";
import type { Examiner } from "./fundamentals.ts";

/** Attempts can pass without these checks. The recap only credits events that actually happened for the learner. */
export function examFeedback(examiner: Examiner, events: readonly EngineEvent[], seat: number) {
  const observed = new Set<string>();
  const hitZones = new Set<string>();
  let yellAttacks = 0;
  let attackWasBlocked = false;
  for (const event of events) {
    if (event.player === seat) {
      if (event.type === "hide") { yellAttacks = 0; attackWasBlocked = false; }
      if (event.type === "purchase" && Number(event.cost) > 0) observed.add("buy-card");
      if (event.type === "combo-activated") observed.add("activate-combo");
    }
    if (event.type !== "attack") continue;
    if (event.defender === seat && event.defense && event.damage === 0) observed.add("block-attack");
    if (event.attacker !== seat) continue;
    if (!event.reversal && ++yellAttacks >= 2) observed.add("attack-twice");
    if (Number(event.damage) > 0) {
      observed.add("land-hit");
      if (event.defense) observed.add("hit-through-defense");
      if (typeof event.zone === "string") hitZones.add(event.zone);
      if (!event.reversal && attackWasBlocked) observed.add("hit-after-block");
    } else if (!event.reversal && event.defense && event.damage === 0) {
      attackWasBlocked = true;
    }
  }
  if (hitZones.size >= 2) observed.add("hit-two-zones");
  return examiner.objectives.map((objective) => ({ ...objective, demonstrated: observed.has(objective.id) }));
}
