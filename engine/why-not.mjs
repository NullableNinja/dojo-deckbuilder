/**
 * Why a card in hand cannot be played right now (docs/card-faces-plan.md, step 6): a read-only query beside
 * getLegalActions, for the why-chips on the card faces.
 *
 * - Legality is the engine's own: a card is playable exactly when it answers the hand window its seat must answer
 *   (a Defense, Reaction or Reversal choice), or when getLegalActions offers an action for it. Then the reason is null.
 * - Otherwise the reason is read from the same checks the engine makes (the game's playWindows, handPlayBlock,
 *   cardPlayBlock and defenseCovers) and from card data. It never names a card.
 * - Nothing is changed: no state is written, no choice is offered, and the random-number generator never advances.
 *
 * A reason is `{ kind }` from the fixed vocabulary WHY_NOT_KINDS, with `incoming` (the strike's zone) for "zone" and
 * `window` (where the card is used) for "timing", `zone` for "stapled", and the restricting card's `source` and `until`
 * for "restricted" when a card set it. The words for each live in content/why-chips.json.
 */

export const WHY_NOT_KINDS = /* @__PURE__ */ Object.freeze([
  "their-turn", // another seat's turn
  "waiting", // your turn, but another seat is answering a choice
  "answer-first", // an open choice of yours must be answered first
  "react-first", // a Reaction Window is open: play a Reaction or pass before a Defense
  "zone", // the incoming strike's zone is one this Defense does not cover
  "timing", // the card is used in another phase (Initiate, Yell, Ascend) or on Defense
  "no-target", // no fighter can be targeted
  "restricted", // an effect forbids it right now (with `source`, `until` and `action` when a card set the restriction)
  "stapled", // Stapled: an Attack must use the stapled `zone`, and nothing is left to discard to pull the staple
  "cost", // a mandatory cost cannot be paid
  "condition", // its "play only if" does not hold
  "used", // its once-per-turn use is spent
  "focus", // not enough Focus (the Market's price)
  "not-now", // anything else
]);

/** The pending choices a seat answers with a card from hand. */
export const HAND_WINDOWS = /* @__PURE__ */ Object.freeze(["defense", "reaction", "reversal"]);

/** The phases of a turn in which a card from hand is played, in turn order. */
const TURN_WINDOWS = ["Initiate", "Yell", "Ascend"];

const reason = (kind, extra = {}) => ({ kind, ...extra });

/**
 * Why each card in this seat's hand cannot be played now, by instance ID: a reason, or null for a playable card.
 * The legal actions are read once for the whole hand.
 */
export function whyNotPlayableHand(game, seatId) {
  const seat = game.players[seatId];
  const reasons = new Map();
  if (!seat) return reasons;
  const scene = readScene(game, seatId);
  for (const card of seat.hand) reasons.set(card.instanceId, explain(game, seat, card, scene));
  return reasons;
}

/** Why this card in the seat's hand cannot be played now, or null when it can. */
export function whyNotPlayable(game, seatId, card) {
  const seat = game.players[seatId];
  if (!seat || !card) return reason("not-now");
  return explain(game, seat, card, readScene(game, seatId));
}

/** What the whole hand shares: the open choice, whose turn it is, and the cards the legal actions use. */
function readScene(game, seatId) {
  const over = game.winner !== null || game.status !== "active";
  const pending = over ? null : game.pendingChoice;
  const active = game.activePlayer === seatId;
  const acting = !over && !pending && active && game.phase !== "Honor";
  const offered = new Set(acting ? game.getLegalActions(seatId).map((action) => action.cardId).filter(Boolean) : []);
  return { over, pending, active, offered };
}

function explain(game, seat, card, scene) {
  if (scene.over) return reason("not-now");
  if (scene.pending) return explainDuringChoice(game, seat, card, scene);
  if (!scene.active) return reason("their-turn");
  if (scene.offered.has(card.instanceId)) return null;
  const windows = game.playWindows(card);
  if (!windows.includes(game.phase)) return timing(game.phase, windows);
  const block = game.handPlayBlock(seat, card);
  return block === "restricted" ? game.playRestrictionCause?.(seat, card) ?? reason(block) : reason(block);
}

/** A choice is open: the seat's own hand window, the seat's other choice, or another seat's. */
function explainDuringChoice(game, seat, card, { pending, active }) {
  if (pending.playerId !== seat.id) return reason(active ? "waiting" : "their-turn");
  if (!HAND_WINDOWS.includes(pending.kind)) return reason("answer-first");
  if (pending.options.some((option) => option.id === card.instanceId)) return null;
  const strike = pending.kind === "defense" || (pending.kind === "reaction" && Array.isArray(pending.defenseOptions));
  if (strike && pending.zone && game.defendsWith(card, pending)) {
    if (!game.defenseCovers(seat, card, pending.zone)) return reason("zone", { incoming: pending.zone });
    if (pending.defenseOptions?.some((option) => option.id === card.instanceId)) return reason("react-first");
  }
  // A card that does not answer this strike waits: on your own turn (a Reversal coming back at you) until it is answered.
  return reason(active ? "answer-first" : "their-turn");
}

/** Used in another phase: the next one of its turn windows from here, else on Defense; "not-now" when it has none. */
function timing(phase, windows) {
  const turn = windows.filter((window) => TURN_WINDOWS.includes(window));
  const from = TURN_WINDOWS.indexOf(phase);
  const next = turn.find((window) => TURN_WINDOWS.indexOf(window) > from) ?? turn[0] ?? (windows.includes("Defense") ? "Defense" : null);
  return next ? reason("timing", { window: next }) : reason("not-now");
}
