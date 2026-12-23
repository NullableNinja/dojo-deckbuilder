// How the difficulty bots buy at the Market (engine/bots/difficulty.mjs): each level's score for a card, and the best
// set of cards a turn's Focus can buy.
import { attackPower, cardScore, cost, focus, guard } from "./bots.mjs";
import { cardWorth, isAttackCard, isDefenseCard, isEquipment, isJunk, lastingAttack, maxBy, ownedCards, permanentDefensePoints, printedAmount, printedAttackBonus, printedGuardBonus, rollFor, sum } from "./difficulty-reading.mjs";

// ---- Market ------------------------------------------------------------------------------

function deckProfile(player) {
  const owned = ownedCards(player);
  return { attacks: owned.filter(isAttackCard).length, defenses: owned.filter(isDefenseCard).length, equipment: owned.filter(isEquipment).length, junk: owned.filter(isJunk).length, size: owned.length };
}

/** Certified mirrors the mat's market score: price, Focus, and filling thin card families. */
function balancedMarketScore(game, player, card) {
  const deck = deckProfile(player);
  const base = cost(card) * 2 + focus(card);
  if (isDefenseCard(card) && deck.defenses < 5) return base + 5;
  if (isAttackCard(card) && deck.attacks < 5) return base + 4;
  if (card.subtype === "Kata" && player.learnedCombos.length) return base + 3;
  if (isEquipment(card)) return base + 2;
  return base;
}

/** Master weighs what a card does for this deck: power, coverage, permanence and family balance. */
function plannedMarketScore(game, player, card) {
  const deck = deckProfile(player);
  let score = cardWorth(game, card) + cost(card) * 0.8;
  if (isAttackCard(card)) score += deck.attacks < 7 ? 3 : 0;
  if (isDefenseCard(card)) score += deck.defenses < 5 ? 3 : deck.defenses > 8 ? -2 : 0;
  if (isEquipment(card)) score += (deck.equipment < 4 ? 3 : 1) + permanentDefensePoints(game, card) * 3;
  if (card.subtype === "Kata" && player.learnedCombos.length) score += 1.5;
  return score;
}

/** Printed Speed a card grants its owner (structured effects only). */
const printedSpeed = (game, card) => printedAmount(game, card, { triggers: ["passive", "onPlay", "onEquip"], actions: ["modifySpeed"] });

/** What a weighted Market (an Auto style, content/auto-styles.json) reads off a card: printed data only. */
export const MARKET_FEATURES = /* @__PURE__ */ Object.freeze({
  attack: (game, card) => attackPower(card) + printedAttackBonus(game, card) + lastingAttack(game, card),
  guard: (game, card) => guard(card) + printedGuardBonus(game, card) + permanentDefensePoints(game, card),
  focus: (game, card) => focus(card),
  speed: (game, card) => printedSpeed(game, card),
  cost: (game, card) => cost(card),
  kata: (game, card) => (card.subtype === "Kata" ? 1 : 0),
  equipment: (game, card) => (isEquipment(card) ? 1 : 0),
});

/** Master's planned score tilted by a style's weights: one generic score instead of a weight triple per style. */
function weightedMarketScore(game, player, card, weights = {}) {
  return plannedMarketScore(game, player, card) + sum(Object.entries(weights).map(([feature, weight]) => weight * MARKET_FEATURES[feature](game, card)));
}

export const MARKET_SCORES = {
  "sticker-price": (game, player, card) => cost(card) + focus(card) * 0.5,
  balanced: balancedMarketScore,
  planned: plannedMarketScore,
  weighted: (game, player, card, profile) => weightedMarketScore(game, player, card, profile.marketWeights),
  // Game plans (coachedPolicy): buy for the plan's job, from printed stats only.
  power: (game, player, card) => cardScore(card, "aggression"),
  guard: (game, player, card) => cardScore(card, "fortress"),
};
/** Added to every card's score when spending all Focus: one more card always beats a better single card. */
const EVERY_CARD_COUNTS = 100;
/** Markets that buy the best set of cards the Focus allows, rather than the single best card. */
const PLANNED_MARKETS = new Set(["planned", "weighted"]);

function purchaseCandidates(game, player, legal) {
  return legal.filter((action) => action.type === "purchase")
    .map((action) => ({ action, card: game.market.find((card) => card.instanceId === action.cardId) }))
    .filter((entry) => entry.card)
    .map((entry) => ({ ...entry, price: game.purchaseCost(player, entry.card) }));
}

/** The best set of affordable cards within this Focus (the market row is small). */
function bestPurchasePlan(candidates, focusAvailable, score) {
  let best = { value: 0, picks: [] };
  const search = (index, budget, value, picks) => {
    if (value > best.value) best = { value, picks: [...picks] };
    for (let next = index; next < candidates.length; next += 1) {
      const candidate = candidates[next];
      if (candidate.price > budget || score(candidate) <= 0) continue;
      picks.push(candidate);
      search(next + 1, budget - candidate.price, value + score(candidate), picks);
      picks.pop();
    }
  };
  search(0, focusAvailable, 0, []);
  return best.picks;
}

export function choosePurchase(game, player, legal, profile) {
  const budget = player.focus;
  const candidates = purchaseCandidates(game, player, legal);
  if (!candidates.length) return null;
  const score = (entry) => MARKET_SCORES[profile.market](game, player, entry.card, profile);
  // "Spend it all": the set that buys the most cards (the best such set first), whatever each adds.
  if (profile.spendFocus === "all") return maxBy(bestPurchasePlan(candidates, budget, (entry) => score(entry) + EVERY_CARD_COUNTS), score)?.action ?? null;
  if (PLANNED_MARKETS.has(profile.market)) return maxBy(bestPurchasePlan(candidates, budget, score), score)?.action ?? null;
  if (profile.market === "sticker-price") return maxBy(candidates, (entry) => score(entry) + rollFor(profile, game, `buy:${entry.card.instanceId}`) * 3).action;
  return maxBy(candidates, score).action;
}
