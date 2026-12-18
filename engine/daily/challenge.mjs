// The Daily Bout's challenge (docs/design/daily-bout-v2.md): one bout a day built around one card. The challenge types
// are data (content/daily-bout.json); this module turns a type into a starting position (engine/positions.mjs), checks
// a finished game against its goal, and plays the challenge-seeking side for the rotation's proof. It reads only the
// card's own printed type and the engine's own records, so no card or fighter is ever named in code.
//
// Framework-free and deterministic: seeds come from text (engine/run/seeds.mjs), never from the clock.
import { hashText, textRng } from "../run/seeds.mjs";

/** Where a card goes at the start of its bout: a Location is the scene, a Learned Combo is slotted, the rest is held. */
export function placementOf(card) {
  if (card.cardType === "Location" || card.subtype === "Location") return "scene";
  if (card.subtype === "Learned Combo") return "combo";
  return "hand";
}

/** Whether a challenge type fits a card (its `fits`: subtypes and placements; left out, every card fits). */
export function typeFits(type, card) {
  const { subtypes, placements } = type.fits ?? {};
  if (subtypes && !subtypes.includes(card.subtype)) return false;
  return !placements || placements.includes(placementOf(card));
}

const copies = (catalogId, count = 0) => Array.from({ length: Math.max(0, count) }, () => catalogId);

/**
 * The position a challenge's bout starts from: the card where its placement puts it for `seat`, and the other seat's
 * HP as the type sets it. `sceneCopies`: how many copies of a Location go on top of the Location deck.
 */
export function challengePosition(type, card, { seat = 0, sceneCopies = 3 } = {}) {
  const setup = type.setup ?? {};
  const own = {};
  const position = {};
  const placement = placementOf(card);
  if (placement === "scene") position.scene = copies(card.catalogId, sceneCopies);
  else if (placement === "combo") own.combos = [card.catalogId];
  else {
    if (setup.inHand) own.addHand = copies(card.catalogId, setup.inHand);
    if (setup.onDeck) own.deckTop = copies(card.catalogId, setup.onDeck);
  }
  const other = {};
  if (Number.isFinite(setup.opponentHpBonus)) other.hpBonus = setup.opponentHpBonus;
  if (Number.isFinite(setup.opponentHp)) other.hp = setup.opponentHp;
  const seats = [{}, {}];
  seats[seat] = own;
  seats[1 - seat] = other;
  return { ...position, seats };
}

/** The house rules a challenge's table plays (its `setup.houseRules`), in addition to the shared table's. */
export const challengeHouseRules = (type) => [...(type.setup?.houseRules ?? [])];

// ---------- Checking a finished game ----------

const COMBO_USES = new Set(["combo-activated", "combo-completed"]);

/**
 * How many times `seat` used the card: its plays (the engine's per-seat tally), a Learned Combo's activations, or the
 * times a Location acted for that seat.
 */
export function challengeUses(game, seat, card) {
  const placement = placementOf(card);
  if (placement === "scene") return game.events.filter((event) => event.type === "scene-effect" && event.location === card.catalogId && event.player === seat).length;
  if (placement === "combo") return game.events.filter((event) => COMBO_USES.has(event.type) && event.combo === card.catalogId && event.player === seat).length;
  return game.players[seat]?.cardUses?.[card.catalogId] ?? 0;
}

const strikesBy = (game, seat) => game.events.filter((event) => event.type === "attack" && event.attacker === seat);

/**
 * The seat won by knockout, and the strike that took the opponent's last HP was this card's (the engine marks the
 * defender `knockedOutBy` { player, card } when a strike takes it to 0). A hit that left HP standing, followed by a
 * status (Ink Blot, Scorch) or other direct HP loss, is not the finishing blow.
 */
export function landedFinishingBlow(game, seat, catalogId) {
  const opponent = game.players.find((player) => player.id !== seat);
  if (game.winner !== seat || !opponent || opponent.hp > 0) return false;
  return opponent.knockedOutBy?.player === seat && opponent.knockedOutBy.card === catalogId;
}

/** Every Attack the seat played was this card (and it played at least one). */
export function onlyStruckWith(game, seat, catalogId) {
  const strikes = strikesBy(game, seat);
  return strikes.length > 0 && strikes.every((event) => event.card === catalogId);
}

/**
 * How a finished game did against a challenge, goal by goal: `parts` lists each goal the type sets with whether it
 * was done (and the use count beside the uses goal), and `met` is every part done.
 */
export function challengeVerdict(game, seat, type, card) {
  const goal = type.goal ?? {};
  const won = game.winner === seat;
  const parts = [];
  if (goal.win) parts.push({ id: "win", done: won });
  if (goal.uses) { const uses = challengeUses(game, seat, card); parts.push({ id: "uses", done: uses >= goal.uses, count: uses, needed: goal.uses }); }
  if (goal.finishingBlow) parts.push({ id: "finishingBlow", done: landedFinishingBlow(game, seat, card.catalogId) });
  if (goal.onlyAttack) parts.push({ id: "onlyAttack", done: onlyStruckWith(game, seat, card.catalogId) });
  if (goal.byRound) parts.push({ id: "byRound", done: won && game.round <= goal.byRound, round: goal.byRound });
  if (goal.standingAtRound) parts.push({ id: "standingAtRound", done: won || game.round >= goal.standingAtRound, round: goal.standingAtRound });
  return { met: parts.length > 0 && parts.every((part) => part.done), parts };
}

// ---------- The rotation ----------

/** A cycle's order of the pool: a seeded shuffle, so every card shows once per cycle. */
export function cycleOrder(pool, cycle) {
  return textRng(`daily-bout:cycle:${cycle}`).shuffle([...pool]);
}

/**
 * The engine seed of one proof attempt of a card's bout in a cycle (a positive 31-bit number). It is keyed by the card,
 * not its place in the cycle, so leaving a card out of the pool never changes another card's proven bout.
 */
export const challengeSeed = (cycle, catalogId, attempt) => (hashText(`daily-bout:${cycle}:${catalogId}:${attempt}`) % 2_147_483_646) + 1;

/** Two different fighters for a seed, from the ordered fighter list. */
export function challengeFighters(seed, fighterIds) {
  const total = fighterIds.length;
  if (total < 2) return [fighterIds[0], fighterIds[0]];
  const left = seed % total;
  const right = (left + 1 + (hashText(`daily-bout:opponent:${seed}`) % (total - 1))) % total;
  return [fighterIds[left], fighterIds[right]];
}

/**
 * The rotation entry for the `dayIndex`-th Daily Bout (0 is the first): the cycles run in order and then start again.
 * `rotation` is content/daily-bout-rotation.json; each entry is [catalogId, typeId, attempt].
 */
export function rotationEntry(rotation, dayIndex) {
  const length = rotation.cycleLength;
  const span = length * rotation.cycles.length;
  const at = ((dayIndex % span) + span) % span;
  const cycle = Math.floor(at / length);
  const index = at % length;
  const [catalogId, typeId, attempt] = rotation.cycles[cycle][index];
  return { cycle, index, catalogId, typeId, attempt, seed: challengeSeed(cycle, catalogId, attempt) };
}

// ---------- The proof's player ----------

const usesCard = (catalogId) => (id) => typeof id === "string" && (id === catalogId || id.startsWith(`${catalogId}#`));

/** Under `finishingBlow`, the card is saved for an opponent at or under this much HP (about one strike's worth). */
const FINISH_HP = 6;
/** The Combo learning questions: a held challenge card (a slotted Combo) is never traded away in them. */
const LEARNING = new Set(["combo-draft", "combo-forget"]);

/**
 * The side that tries to meet a challenge, for the rotation's proof: it takes any legal decision that uses the card
 * (under `finishingBlow`, only once the opponent is low enough to finish), never plays another Attack under
 * `onlyAttack`, keeps a slotted card through Combo learning, and otherwise plays as `fallback` (the Master bot).
 */
export function challengePolicy(type, catalogId, fallback) {
  const mine = usesCard(catalogId);
  const goal = type.goal ?? {};
  const closing = (game) => (game.players.find((player) => player.id !== game.activePlayer)?.hp ?? Infinity) <= FINISH_HP;
  const allowed = (game) => (action) => {
    if (goal.onlyAttack && action.type === "play-attack" && !mine(action.cardId)) return false;
    return !(goal.finishingBlow && action.type === "play-attack" && mine(action.cardId) && !closing(game));
  };
  return {
    chooseAction(game, legal) {
      const kept = legal.filter(allowed(game));
      const options = kept.length ? kept : legal;
      return options.find((action) => mine(action.cardId) || mine(action.choice?.optionId)) ?? pickFallback(fallback, game, options);
    },
    chooseChoice(game, pending) {
      if (LEARNING.has(pending.kind)) { const keep = pending.options?.find((entry) => entry.id === "keep"); if (keep) return { optionId: keep.id }; }
      const option = pending.options?.find((entry) => mine(entry.id) || mine(entry.cardId));
      return option ? { optionId: option.id } : fallback.chooseChoice(game, pending);
    },
  };
}

/** The fallback's pick among the allowed actions: its own pick when that is allowed, else the first allowed one. */
function pickFallback(fallback, game, kept) {
  const pick = fallback.chooseAction(game, kept);
  return kept.includes(pick) ? pick : kept[0];
}
