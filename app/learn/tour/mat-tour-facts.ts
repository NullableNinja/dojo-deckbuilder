// The mat's facts for a spotlight tour (docs/spotlight-tutorial-plan.md §3.1): what a tour step may ask about the match
// and the mat's own view (which card stands up, whether the Upgrade desk is open). Read from the engine state and its
// event log; pure, so Node plays a whole tour through EngineSession. It names no card: cards come from the tour file.
import type { EngineEvent, EngineGame } from "../../mat/engine-session.ts";
import { matPhase } from "../../mat/mat-view.ts";
import type { Facts } from "./tour-script.ts";

type MatTourView = {
  /** The hand card standing up (selected), or null. */
  standingCardId: string | null;
  deskOpen: boolean;
};

type AttackEvent = EngineEvent & { attacker: number; defender: number; damage: number; breakdown?: { attackParts?: { label: string; value: number }[]; blockParts?: { label: string; value: number }[] } };

const attacks = (game: EngineGame) => game.events.filter((event): event is AttackEvent => event.type === "attack");
const sum = (parts: { value: number }[] | undefined) => (parts ?? []).reduce((total, part) => total + (Number(part.value) || 0), 0);
// Labels are the engine's own breakdown parts (engine/game-base.mjs attackParts), so the lesson matches the clash log.
const part = (parts: { label: string; value: number }[] | undefined, label: string) => sum((parts ?? []).filter((entry) => entry.label === label));

/** The latest Attack the player threw, as the damage lesson reads it: card + ATK − DEF = damage. */
function lastAttack(game: EngineGame, seat: number) {
  const latest = attacks(game).filter((event) => event.attacker === seat).at(-1);
  if (!latest) return null;
  const { attackParts, blockParts } = latest.breakdown ?? {};
  return { card: part(attackParts, "Card"), atk: part(attackParts, "ATK"), power: sum(attackParts), def: sum(blockParts), damage: Number(latest.damage) || 0 };
}

/** Windows the player answers from the hand; any other choice (an Attack's zone) belongs to the turn it is made in. */
const ANSWERS = new Set(["defense", "reaction", "reversal"]);

/** The mat's phase, where a choice made inside your own turn (a zone) still counts as that turn's phase. */
function turnPhase(game: EngineGame, seat: number) {
  const pending = game.pendingChoice;
  const insideTurn = pending?.playerId === seat && !ANSWERS.has(pending.kind) && game.activePlayer === seat;
  return matPhase(insideTurn ? { ...game, pendingChoice: null } as EngineGame : game, seat);
}

/** Everything a mat tour step may ask, for the seat at this device. */
export function matTourFacts(game: EngineGame, seat: number, view: MatTourView): Facts {
  const me = game.players[seat];
  const them = game.players.find((player) => player.id !== seat) ?? me;
  const pending = game.pendingChoice?.playerId === seat ? game.pendingChoice : null;
  const standing = view.standingCardId ? me.hand.find((card) => card.instanceId === view.standingCardId) ?? null : null;
  const mine = (type: string) => game.events.filter((event) => event.type === type && event.player === seat).length;
  return {
    phase: turnPhase(game, seat),
    round: game.round,
    over: game.winner !== null,
    winner: game.winner === null ? null : game.winner === seat ? "me" : "them",
    pendingKind: pending?.kind ?? null,
    standingCard: standing?.catalogId ?? null,
    hand: me.hand.map((card) => card.catalogId),
    deskOpen: view.deskOpen,
    attacksThisTurn: me.attackCount ?? 0,
    // From the event log, not attackCount (reset every round), so a tour can wait for the match's second Attack.
    attacksThrown: attacks(game).filter((event) => event.attacker === seat).length,
    attacksTaken: attacks(game).filter((event) => event.defender === seat).length,
    practiced: Boolean(me.practiceUsed),
    focus: me.focus,
    purchases: mine("purchase"),
    xp: me.xp,
    hp: { me: me.hp, them: them.hp },
    maxHp: { me: me.maxHp, them: them.maxHp },
    lastAttack: lastAttack(game, seat),
  };
}
