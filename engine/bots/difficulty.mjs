/**
 * Difficulty policies for the headless engine: Student, Certified and Master.
 *
 * A policy is `{ chooseAction(game, legalActions), chooseChoice(game, pendingChoice) }`.
 * It only ever picks one of the actions or choice options the engine offers, and it never
 * mutates the game. Card knowledge comes from card data (stats, tags, subtypes, zones,
 * structured effects and, for a Second Printing card, its effect program), never from a card ID or name.
 *
 * - Student learns the mat: it attacks in a shuffled order, sometimes forgets to defend,
 *   defends with its biggest card, buys whatever looks expensive and rarely uses Reactions.
 * - Certified is solid: it plays its support cards before attacking (holding those the engine says
 *   pay off only after this turn's Attacks), orders attacks and picks
 *   zones around the defender's open guard, blocks efficiently, uses Reactions when they
 *   matter and buys for a balanced deck.
 * - Master plans: it looks ahead on a copy of the table to choose attack order, targets and
 *   zones, which Defense and Reaction to spend, and buys the best set of cards for its deck.
 *
 * Every chosen option is first tried on a private copy of the table, and one that would break
 * the table's invariants is swapped for a safe alternative.
 *
 * Randomness is deterministic and replay-safe: it is derived from the seeded engine RNG state
 * without advancing it, so a game recorded as setup + decisions replays move for move.
 */
import { attackPower, focus, guard } from "./bots.mjs";
import { cloneGame } from "../game-clone.mjs";
import { DIFFICULTIES } from "./difficulty-levels.mjs";
import { attackScore, cardWorth, defenderFor, drawsCards, isDefenseCard, legalTargets, locksOwnAttacks, maxBy, pickFor, selfDamageAtHide, withPeek, withTarget } from "./difficulty-reading.mjs";
import { choosePurchase, MARKET_FEATURES, MARKET_SCORES } from "./difficulty-market.mjs";
import { bestBySimulation, DEFAULT_EVALUATION, setSimulationJudge } from "./difficulty-lookahead.mjs";
import { chooseChoiceFor, optionIds } from "./difficulty-choices.mjs";

export { DIFFICULTIES, MARKET_FEATURES };

const PROFILES = {
  student: {
    level: "student", skipDefenseChance: 0.28, reactionChance: 0.5, shuffledAttacks: true, readsOpponent: false, peeksAtHand: false,
    defenseStyle: "biggest", market: "sticker-price", activatesEquipment: false, choosesTargets: false, lookahead: false, randomUpkeep: true,
  },
  certified: {
    level: "certified", skipDefenseChance: 0, reactionChance: 1, shuffledAttacks: false, readsOpponent: true, peeksAtHand: false,
    defenseStyle: "efficient", market: "balanced", activatesEquipment: true, choosesTargets: true, lookahead: false,
  },
  master: {
    level: "master", skipDefenseChance: 0, reactionChance: 1, shuffledAttacks: false, readsOpponent: true, peeksAtHand: true,
    defenseStyle: "efficient", market: "planned", activatesEquipment: true, choosesTargets: true, lookahead: true,
  },
};


// ---- Actions -----------------------------------------------------------------------------

const passOrHide = (legal) => legal.find((action) => action.type === "pass" || action.type === "hide") ?? legal[0];
const cardFor = (player, action) => player.hand.find((card) => card.instanceId === action.cardId);

function initiateAction(game, player, legal, profile) {
  const tag = typeof game.chooseTagAction === "function" ? game.chooseTagAction(player, legal) : null;
  if (tag) return tag;
  const equips = legal.filter((action) => action.type === "play-card").map((action) => ({ action, card: cardFor(player, action) })).filter((entry) => entry.card);
  if (equips.length) return profile.shuffledAttacks ? pickFor(profile, game, equips, "equip").action : maxBy(equips, (entry) => cardWorth(game, entry.card)).action;
  const activation = profile.activatesEquipment && legal.find((action) => action.type === "activate-equipment");
  return activation || passOrHide(legal);
}

/** Cards played once attacking is done: lockouts, and plays the engine says pay off only after more Attacks this turn. */
const waitsForAttacks = (game, player, card) => locksOwnAttacks(game, card)
  || (typeof game.cardWantsAttacksFirst === "function" && game.cardWantsAttacksFirst(player, card));

/** Support cards are played before attacks so their bonuses land; cards that wait for attacks are played after. */
function supportCardAction(game, player, legal, { afterAttacks }) {
  const options = legal.filter((action) => action.type === "play-card").map((action) => ({ action, card: cardFor(player, action) }))
    .filter(({ card }) => card && waitsForAttacks(game, player, card) === afterAttacks && player.hp > selfDamageAtHide(game, card) + 3);
  if (!options.length) return null;
  return maxBy(options, ({ card }) => (drawsCards(game, card) ? 10 : 0) + (card.subtype === "Kata" ? 2 : 0) + focus(card)).action;
}

/**
 * Turning a Defense into Focus in Yell. `practice`: "eager" (the default) any Defense, the one richest in Focus;
 * "spare" only a Defense beyond the best one in hand; "never" keeps them all.
 */
function practiceAction(game, player, legal, profile) {
  if (profile.practice === "never") return null;
  let options = legal.filter((action) => action.type === "practice").map((action) => ({ action, card: cardFor(player, action) })).filter((entry) => entry.card);
  if (profile.practice === "spare") {
    const best = maxBy(player.hand.filter(isDefenseCard), (card) => guard(card));
    options = options.filter(({ card }) => card !== best);
  }
  return maxBy(options, ({ card }) => focus(card) * 10 - guard(card))?.action ?? null;
}

function attackAction(game, player, legal, profile) {
  const attacks = legal.filter((action) => action.type === "play-attack" && cardFor(player, action));
  if (!attacks.length) return null;
  if (profile.shuffledAttacks) return pickFor(profile, game, attacks, "attack");
  if (profile.lookahead) {
    const candidates = attackCandidates(game, player, attacks, profile);
    const planned = bestBySimulation(game, player.id, candidates, (sim, action) => sim.applyAction(action), profile);
    if (planned) return planned;
  }
  const defender = defenderFor(game, player);
  if (!defender || !profile.readsOpponent) return maxBy(attacks, (action) => attackPower(cardFor(player, action)));
  return maxBy(attacks, (action) => attackScore(game, player, defender, cardFor(player, action)));
}

/** Every attack, aimed at each plausible target when there are more than two seats. */
function attackCandidates(game, player, attacks, profile) {
  const targets = game.players.length >= 3 ? legalTargets(game, player) : [];
  if (targets.length < 2) return attacks.map((action) => withTarget(game, action, profile));
  const shortlist = [...targets].sort((left, right) => left.hp - right.hp).slice(0, 3);
  return attacks.flatMap((action) => shortlist.map((target) => ({ ...action, targetId: target.id })));
}

/** A slotted Learned Combo (Second Printing): used whenever the engine offers it (it is offered only when it can finish). */
const comboAction = (legal) => legal.find((action) => action.type === "activate-combo") ?? null;

/** A standing Combo offer (a Second Printing Breakthrough): learned at once, forgetting the Combo known longest. */
const comboOfferAction = (legal) => legal.find((action) => action.type === "answer-combo-offer" && !action.decline) ?? null;

/** The current Location's action (Second Printing): taken while the fighter is healthy, since some cost HP. */
const sceneAction = (player, legal) => player.hp * 2 > player.maxHp ? legal.find((action) => action.type === "use-location") ?? null : null;

function yellAction(game, player, legal, profile) {
  // Cashing a Bad Habit (when the engine offers it) turns a dead card into Focus.
  return legal.find((action) => action.type === "bad-habit-focus")
    ?? sceneAction(player, legal)
    ?? comboAction(legal)
    ?? supportCardAction(game, player, legal, { afterAttacks: false })
    ?? practiceAction(game, player, legal, profile)
    ?? attackAction(game, player, legal, profile)
    ?? supportCardAction(game, player, legal, { afterAttacks: true })
    ?? passOrHide(legal);
}

function ascendAction(game, player, legal, profile) {
  const promote = legal.find((action) => action.type === "promote");
  if (promote) return promote;
  // Ascend-timed Consumables (purchase discounts, a Market reveal) are used before buying.
  const ascendCard = legal.find((action) => action.type === "play-card");
  if (ascendCard) return ascendCard;
  const recover = legal.find((action) => action.type === "recover-training-stripe");
  if (recover) return recover;
  // A Learned Combo of the Ascend window (Second Printing): `useCombos: "always"` cashes it before buying.
  const ascendCombo = profile.useCombos === "always" ? comboAction(legal) : null;
  if (ascendCombo) return ascendCombo;
  return choosePurchase(game, player, legal, profile) ?? passOrHide(legal);
}

function chooseActionFor(game, legal, profile) {
  if (legal.length === 1 && legal[0].type !== "resolve-choice") return legal[0];
  if (legal[0]?.type === "resolve-choice") return { type: "resolve-choice", playerId: legal[0].playerId, choice: chooseChoiceFor(game, game.getPendingChoice(), profile) };
  const player = game.players[game.activePlayer];
  const offer = comboOfferAction(legal);
  if (offer) return offer;
  if (game.phase === "Initiate") return initiateAction(game, player, legal, profile);
  if (game.phase === "Yell") return withTarget(game, yellAction(game, player, legal, profile), profile);
  if (game.phase === "Ascend") return ascendAction(game, player, legal, profile);
  return passOrHide(legal);
}


// ---- Legality guard ----------------------------------------------------------------------

const sameAction = (left, right) => left.type === right.type && left.cardId === right.cardId && left.fighterIndex === right.fighterIndex;

/** Only actions the engine offered leave the policy (a target is added only if it is legal). */
function legalActionOrDefault(game, legal, action) {
  if (!action) return game.defaultAction(legal);
  const offered = legal.find((candidate) => sameAction(candidate, action));
  if (!offered) return game.defaultAction(legal);
  if (offered.type === "resolve-choice") return isOfferedChoice(game.pendingChoice, action.choice) ? action : { ...offered, choice: game.defaultChoice() };
  if (action.targetId === undefined) return offered;
  const attacker = game.players[game.activePlayer];
  return legalTargets(game, attacker).some((target) => target.id === action.targetId) ? { ...offered, targetId: action.targetId } : offered;
}

const isOfferedChoice = (pending, choice) => Boolean(pending) && pending.options.some((option) => option.id === choice?.optionId);

/**
 * Card-playing options (a Reaction, a Defense, a card to pick) are tried on a private copy
 * first; one that would leave the table in a broken state is swapped for the safest
 * alternative ("pass"/"skip" first). This keeps the policies from tripping engine gaps.
 */
function safeChoice(game, pending, choice) {
  const leavesTableIntact = (optionId) => {
    try {
      const sim = cloneGame(game);
      return sim.resolveChoice({ optionId }) && !sim.checkInvariants().length;
    } catch {
      return false;
    }
  };
  if (leavesTableIntact(choice.optionId)) return choice;
  const fallbacks = [...optionIds(pending)].sort((left, right) => Number(!["pass", "skip"].includes(left)) - Number(!["pass", "skip"].includes(right)));
  const safe = fallbacks.find((optionId) => optionId !== choice.optionId && leavesTableIntact(optionId));
  return safe ? { optionId: safe } : choice;
}

function guarded(choose, fallback) {
  try { return choose(); } catch { return fallback(); }
}

function buildPolicy(profile, { verifyChoices }) {
  return Object.freeze({
    level: profile.level,
    chooseAction(game, legalActions) {
      return withPeek(profile, () => guarded(() => legalActionOrDefault(game, legalActions, chooseActionFor(game, legalActions, profile)), () => game.defaultAction(legalActions)));
    },
    chooseChoice(game, pendingChoice = game.getPendingChoice()) {
      return withPeek(profile, () => {
        const pending = pendingChoice ?? game.pendingChoice;
        const choice = guarded(() => chooseChoiceFor(game, pending, profile), () => null);
        if (!isOfferedChoice(pending, choice)) return game.defaultChoice();
        return verifyChoices && pending.options.length > 1 ? guarded(() => safeChoice(game, pending, choice), () => choice) : choice;
      });
    },
  });
}

/**
 * A policy for one difficulty level: `{ chooseAction(game, legalActions), chooseChoice(game, pendingChoice) }`.
 * `rollKey` deals its rolls anew (engine/bots/difficulty-reading.mjs rollFor); without one it rolls as it always has.
 */
export function difficultyPolicy(level, { rollKey } = {}) {
  const profile = PROFILES[level];
  if (!profile) throw new Error(`Unknown difficulty ${level}. Choose one of: ${DIFFICULTIES.join(", ")}`);
  return buildPolicy(rollKey ? { ...profile, rollKey } : profile, { verifyChoices: true });
}

/**
 * A game plan on top of a difficulty: the same judgement with a few habits changed, so a coach can tell an agent on
 * auto how to fight ("forget the guard", "cover up") without new bot code. Plans are data (for example the Quarterly
 * Review's coaching calls in content/quarterly-review.json); only these habits can change:
 *   skipDefenseChance 0–1 (keep cards for attacking), reactionChance 0–1, defenseStyle "efficient" | "biggest",
 *   market "balanced" | "planned" | "sticker-price" | "power" | "guard".
 */
const isNumberIn = (value, low, high) => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
const isIntegerIn = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const isWeights = (value, keys, low, high) => Boolean(value) && typeof value === "object" && !Array.isArray(value)
  && Object.entries(value).every(([key, weight]) => keys.includes(key) && isNumberIn(weight, low, high));

const GAME_PLAN_HABITS = /* @__PURE__ */ Object.freeze({
  skipDefenseChance: (value) => isNumberIn(value, 0, 1),
  reactionChance: (value) => isNumberIn(value, 0, 1),
  defenseStyle: (value) => value === "efficient" || value === "biggest",
  market: (value) => Object.hasOwn(MARKET_SCORES, value),
  // Auto styles (content/auto-styles.json, docs/auto-battle-plan.md §3.3). Every default is the level's own judgement.
  /** Weights −5..5 on printed features (MARKET_FEATURES), for `market: "weighted"`. */
  marketWeights: (value) => isWeights(value, Object.keys(MARKET_FEATURES), -5, 5),
  /** The smallest expected damage worth a Defense card (0 blocks everything). */
  defendFrom: (value) => isIntegerIn(value, 0, 6),
  /** The smallest threat worth a Reaction or an Equipment activation. */
  reactionFrom: (value) => isIntegerIn(value, 0, 6),
  practice: (value) => ["eager", "spare", "never"].includes(value),
  spendFocus: (value) => ["all", "planned", "save-for-combo"].includes(value),
  learnCombo: (value) => ["always", "leftover", "never"].includes(value),
  /** The deals a blind look-ahead averages each option over (difficulty-lookahead.mjs BLIND_REDEALS by default). */
  redeals: (value) => isIntegerIn(value, 1, 8),
  /** "always" uses every Combo the engine offers, even where the look-ahead would weigh it. */
  useCombos: (value) => ["always", "judged"].includes(value),
  /** Multipliers 0–3 on the look-ahead's table value (DEFAULT_EVALUATION). */
  evaluation: (value) => isWeights(value, Object.keys(DEFAULT_EVALUATION), 0, 3),
});

/** Every reason a game plan's habits cannot be used (empty when they can). */
export function validateGamePlan(habits) {
  if (!habits || typeof habits !== "object") return ["game plan: habits must be an object"];
  return Object.entries(habits).flatMap(([key, value]) => !Object.hasOwn(GAME_PLAN_HABITS, key) ? [`game plan: unknown habit "${key}"`] : GAME_PLAN_HABITS[key](value) ? [] : [`game plan: ${key} cannot be ${JSON.stringify(value)}`]);
}

/**
 * A difficulty policy following a game plan's habits. `peeksAtHand: false` plays the level blind to the opponent's
 * hidden hand (an Auto style sees only what its player sees).
 */
export function coachedPolicy(level, habits = {}, { peeksAtHand, rollKey } = {}) {
  const profile = PROFILES[level];
  if (!profile) throw new Error(`Unknown difficulty ${level}. Choose one of: ${DIFFICULTIES.join(", ")}`);
  const errors = validateGamePlan(habits);
  if (errors.length) throw new Error(errors.join("; "));
  return buildPolicy({ ...profile, ...habits, ...(peeksAtHand === undefined ? {} : { peeksAtHand: Boolean(peeksAtHand) }), ...(rollKey ? { rollKey } : {}) }, { verifyChoices: true });
}

// Look-ahead copies are played forward with Certified judgement (never recursive look-ahead,
// and without re-verifying every choice on a further copy).
const SIMULATION_POLICY = /* @__PURE__ */ buildPolicy(PROFILES.certified, { verifyChoices: false });

setSimulationJudge(SIMULATION_POLICY);
