// The action a hand card plays when pressed: its first legal action in HAND_PRIORITY order. A Boss with targetable
// parts makes the engine list each Attack once plain and once per part; the plain one is the pick, so the aim the
// header holds (aimedAction) decides the part, whatever order the engine lists the variants in.
import type { EngineCard } from "./clash-engine.ts";
import type { EngineAction } from "./engine-session.ts";

export const HAND_PRIORITY = ["play-attack", "play-card", "practice", "bad-habit-focus"];

export function primaryAction(legal: EngineAction[], card: EngineCard) {
  const actions = legal.filter((action) => action.cardId === card.instanceId);
  const plain = actions.filter((action) => !action.part);
  const pool = plain.length ? plain : actions;
  return HAND_PRIORITY.map((type) => pool.find((action) => action.type === type)).find(Boolean) ?? pool[0] ?? null;
}
