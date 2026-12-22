// What the table mat (app/mat/match-table.tsx) reads off the game for one render: which opponent the big panel shows,
// whose turn the mat names, how the stage is dressed and what its heading says.
// Pure reads of the engine's state; no rules and no React.
import { hasLocationBackdrop, locationBackdropUrl, locationVariant } from "../cards/card-art";
import { matchLabel } from "../result/match-events";
import { currentWorldVariant } from "../story/world-state.ts";
import type { EngineGame, EngineSession } from "./engine-session.ts";
import type { MatCard } from "./mat-parts";

type Declared = { playerId: number } | null | undefined;

/**
 * The seats the mat faces. A Free-for-All has several opponents: the big panel shows whoever is attacking you, else the
 * fighter you target (your pick while they stand, else the first one standing).
 */
export function seatsInView(game: EngineGame, viewSeat: number, targetPick: number | null) {
  const crowd = game.players.length > 2;
  const living = (seat: number) => seat !== viewSeat && !game.players[seat].eliminated && game.players[seat].hp > 0;
  const declared = (game as EngineGame & { declaredAttack?: Declared }).declaredAttack;
  const targetSeat = targetPick !== null && living(targetPick) ? targetPick : game.players.findIndex((_, seat) => living(seat));
  const opponent = !crowd ? 1 - viewSeat
    : declared && declared.playerId !== viewSeat && game.pendingChoice?.playerId === viewSeat ? declared.playerId
    : Math.max(0, targetSeat === -1 ? (viewSeat === 0 ? 1 : 0) : targetSeat);
  return { crowd, declared, targetSeat, opponent };
}

/** Who the mat says is acting, and the waiting line while it is not the player's move. */
export function turnWords(session: EngineSession, viewSeat: number, opponentTitle: string | undefined, phase: string, over: boolean) {
  const game = session.game;
  const actingSeat = game.pendingChoice?.playerId ?? game.activePlayer;
  const controller = session.controllerOf(actingSeat);
  const humanTurn = controller.kind === "person";
  const actor = humanTurn ? (opponentTitle ?? "Your opponent") : controller.kind === "auto" ? "Auto" : "The computer";
  const yourTurn = humanTurn && actingSeat === viewSeat;
  const waiting = yourTurn ? "Choose an option to continue." : `${actor} is taking their turn.`;
  const waitingForActor = humanTurn ? `Waiting for ${actor}` : game.pendingChoice ? `${actor} is deciding` : "Clipboard thinking";
  const thinking = phase === "ai-ready" && !over && !yourTurn ? waitingForActor : null;
  return { actor, yourTurn, waiting, thinking };
}

/** The stage behind the fighters: a Story Mode World Change may have changed this place (framework §1.3), so its variant
 * backdrop and a taped note. Phones draw the place in the arena instead. */
export function stageDress(location: MatCard | null, phone: boolean) {
  return {
    worldVariant: locationVariant(location, currentWorldVariant),
    backdropUrl: phone ? undefined : locationBackdropUrl(location, currentWorldVariant),
    illustrated: !phone && hasLocationBackdrop(location),
  };
}

/** The mat's heading for screen readers (focus lands here after a bout is started over). */
export const matHeading = (setup: EngineSession["setup"], round: number) => `${matchLabel(setup.mode, setup.event?.kind)} mat, round ${round}`;
