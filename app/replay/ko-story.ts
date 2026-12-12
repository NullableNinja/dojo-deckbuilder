// The final exchange of a match that ended on a knockout, for the K.O. Comic Strip. Pure: read from the engine log.
import type { EngineEvent, EngineGame } from "../mat/engine-session.ts";

export type KoStory = { attacker: number; defender: number; card: string; damage: number; zone: string | null; round: number };

/**
 * The last strike before the knockout, or null when the K.O. did not come from an Attack. Quick Duel ends on the
 * K.O. without a separate knockout event, so the strike is the last Attack that left its defender at 0 HP.
 */
export function koStory(game: EngineGame): KoStory | null {
  if (game.winner === null) return null;
  const events = game.events as EngineEvent[];
  const ko = [...events].reverse().find((event) => event.type === "knockout");
  const fallen = ko ? Number(ko.player) : game.players.find((seat) => seat.id !== game.winner && seat.hp <= 0)?.id;
  if (fallen === undefined) return null;
  const until = ko ? events.lastIndexOf(ko) : events.length;
  const strike = [...events.slice(0, until)].reverse().find((event) => event.type === "attack" && Number(event.defender) === fallen);
  if (!strike || Number(strike.damage) <= 0) return null;
  return { attacker: Number(strike.attacker), defender: fallen, card: String(strike.card), damage: Number(strike.damage), zone: typeof strike.zone === "string" ? strike.zone : null, round: Number(strike.round) || game.round };
}
