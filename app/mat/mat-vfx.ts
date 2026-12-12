// The mat's combat moments read from the engine's event log: the cue word, the impact, the promotion banner.

import type { EngineCard } from "./clash-engine.ts";
import { sessionCardName, type CardNameSource } from "./session-card-name.ts";
import { type EngineGame } from "./engine-session.ts";
import { type Impact } from "./hit-feedback";
import { statusTakesOverAttack, statusVfx, type StatusVfx } from "./status-cues";
import { type Vfx, type VfxKind } from "./mat-parts";

export const IMPACT_WORDS = [
  { min: 7, scale: 1.55, words: ["HIYAH!!", "KA-BLAM!", "OVERTIME!"] },
  { min: 5, scale: 1.32, words: ["WHAM!", "KRAK!", "STAMPED!"] },
  { min: 3, scale: 1.14, words: ["POW!", "THWAP!", "FILED!"] },
  { min: 1, scale: 1, words: ["BONK!", "BOP!", "TAP!"] },
];

/** How long the mat holds the match's last strike before the result's K.O. beat: long enough to see it land. */

export const ids = (cards: EngineCard[]) => cards.map((card) => card.id ?? card.catalogId);

/** A card's printed name in the session's printing (app/mat/session-card-name.ts). */
export const findCardName = (game: EngineGame, catalogId: string) => sessionCardName(game as unknown as CardNameSource, catalogId);

/** Status moments (engine `arena-effect` events) as mat cues: app/mat/status-cues.ts reads each status's polarity from its
 *  data. The prop itself plays on the fighter's card (app/mat/arena-card-fx.tsx) or, on a phone, as the fighter's own
 *  moment (app/mat/phone-mat.tsx). */
export function statusMomentVfx(status: StatusVfx): Omit<Vfx, "id"> {
  return { screen: status.shake ? "impact" : undefined, cue: status.cue, cueScale: status.cueScale, tone: status.tone, announcement: status.announcement, accent: status.accent, ...(status.status ? { status: status.status } : {}) };
}

/** Where and how hard the latest Attack landed, for the marks on the defender's portrait. */
export function impactOf(attack: { [key: string]: unknown }, side: "human" | "computer", ko: boolean): Impact {
  return { side, zone: typeof attack.zone === "string" ? attack.zone : null, damage: Math.max(0, Number(attack.damage) || 0), ko, reversal: Boolean(attack.reversal) };
}

export function vfxFor(events: { type: string; [key: string]: unknown }[], game: EngineGame, belts: EngineGame["definition"]["progression"]["belts"], HUMAN: number): Omit<Vfx, "id"> | null {
  const knockout = events.find((event) => event.type === "knockout");
  const attack = [...events].reverse().find((event) => event.type === "attack");
  const promotion = events.find((event) => event.type === "promotion");
  const side = (id: unknown): "human" | "computer" => id === HUMAN ? "human" : "computer";
  const arena = statusVfx(events, side);
  if (attack && arena && statusTakesOverAttack(arena, side(attack.defender))) {
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    return { impact: impactOf(attack, defender, Boolean(knockout)), [attacker]: "attack" as VfxKind, [defender]: knockout ? "ko" as VfxKind : "hit" as VfxKind, screen: "impact", cue: knockout ? "K.O.!" : arena.cue, cueScale: knockout ? 1.7 : arena.cueScale ?? 1.4, tone: "damage", announcement: arena.announcement, accent: knockout ? undefined : arena.accent, ...(arena.status ? { status: arena.status } : {}) };
  }
  if (!attack && arena) return statusMomentVfx(arena);
  // A status that helps (or one landing on the striker) leaves the exchange's own look and plays on its fighter.
  const gained = attack && arena?.status ? { status: arena.status } : {};
  if (attack) {
    const damage = Number(attack.damage);
    const blocked = damage <= 0;
    const tier = IMPACT_WORDS.find((entry) => damage >= entry.min) ?? IMPACT_WORDS[IMPACT_WORDS.length - 1];
    const word = tier.words[game.events.length % tier.words.length];
    const attacker = side(attack.attacker); const defender = side(attack.defender);
    const kinds: Partial<Record<"human" | "computer", VfxKind>> = { [attacker]: "attack", [defender]: knockout ? "ko" : blocked ? "block" : "hit" };
    return {
      ...kinds, ...gained, impact: impactOf(attack, defender, Boolean(knockout)), screen: blocked ? undefined : "impact", cue: knockout ? "K.O.!" : blocked ? "BLOCK!" : word, cueScale: knockout ? 1.7 : blocked ? 1.1 : tier.scale,
      tone: blocked ? "block" : "damage",
      announcement: knockout ? "The field test has reached a conclusive impact." : blocked ? "Defense filed. The hit has been redirected to the paperwork." : `${damage} damage certified.`,
    };
  }
  if (promotion) {
    const who = side(promotion.player);
    const previous = belts[Number(promotion.from)]?.name ?? "Previous";
    return { [who]: "promotion", screen: "scene", cue: who === "human" ? "BELT UP!" : "RANK SHIFT!", tone: "promotion", announcement: `${previous} to ${promotion.belt}. Certification approved.`, promotion: { side: who, belt: String(promotion.belt), previous } };
  }
  if (events.some((event) => event.type === "scene-change")) return { screen: "scene", cue: "SCENE CHANGE", tone: "summary", announcement: `Scene changed to ${game.currentLocation?.name ?? "the next location"}.` };
  return null;
}


/** Starts a card drag the combat stage accepts as "use this card". */
