// Fight-log lines for app/mat/mat-view.ts that need more than one expression: a Personnel Track perk firing
// (engine/seat-upgrades.mjs runPerkAbility) and the choices each player made for a scene.
import type { EngineEvent } from "./engine-session.ts";

/** A Personnel Track perk firing (engine/seat-upgrades.mjs runPerkAbility), in the fight log's words. */
export function perkLine(event: EngineEvent, name: (seat: unknown) => string, possessive: (seat: unknown) => string, verb: (seat: unknown, you: string, other: string) => string): string | null {
  const whose = possessive(event.player).replace(/^./, (letter) => letter.toUpperCase());
  if (event.action === "heal") return `Personnel Track: ${name(event.player)} ${verb(event.player, "heal", "heals")} ${event.amount}.`;
  if (event.action === "nextAttackPower") return `Personnel Track: ${whose} next Attack gets +${event.amount} Attack Power.`;
  if (event.action === "nextDefenseGuard") return `Personnel Track: ${whose} next Defense gets +${event.amount} Guard.`;
  return null;
}

/** A choice each player made for the scene, revealed together ("each player secretly chooses a zone"). */
export function sceneChoicesLine(place: string, values: unknown, name: (seat: unknown) => string): string | null {
  if (!values || typeof values !== "object") return null;
  const picks = Object.entries(values as Record<string, unknown>).map(([seat, value]) => `${name(Number(seat))} chose ${String(value)}`);
  return picks.length ? `${place}: ${picks.join("; ")}.` : null;
}
