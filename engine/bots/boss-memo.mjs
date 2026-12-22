/**
 * The `answerMemo` habit (docs/bosses-v3.md §10): a policy that reads a revision 3 Boss's memo (public, as the mat shows
 * it) and, where a legal answer exists, takes it. It wraps any policy and only adjusts what that policy chose:
 *   - an Attack is aimed at an intact armor part (breaking it is an answer);
 *   - while a Guard the Boss put up from its plan stands, an Attack in that Guard's zone is preferred (spending it is an
 *     answer);
 *   - against an answerable posted strike, a Defense is always played (the policy's own pick when it has one, else the
 *     biggest Guard offered), so the Block can answer it.
 * `probability` (0..1) is how often the habit acts, drawn replay-safely from the game state (never advancing the RNG).
 * Outside a revision 3 Boss fight (no `bossV3View`) the wrapped policy plays unchanged. Nothing here branches on a
 * Boss's or a card's name or ID.
 */

/** A number in [0, 1) from the game's seeded state and a salt, without advancing the RNG. */
function stateChance(game, salt) {
  let hash = (Number(game.rng?.state ?? 0) ^ Math.imul((typeof game.decisionLogLength === "function" ? game.decisionLogLength() : game.events?.length ?? 0) + 1, 0x9e3779b1)) >>> 0;
  for (const character of String(salt)) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d); hash ^= hash >>> 12;
  return (hash >>> 0) / 2 ** 32;
}

const memoOf = (game) => (typeof game.bossV3View === "function" ? game.bossV3View() : null);
const handCard = (game, action) => game.players[game.activePlayer]?.hand.find((card) => card.instanceId === action.cardId) ?? null;
const attackZone = (game, action) => action.zone ?? handCard(game, action)?.zone ?? null;

/** The Attack to play instead of `chosen`, when the memo offers an answer for it. */
export function memoAttack(game, legal, chosen) {
  const memo = memoOf(game);
  if (!memo || chosen?.type !== "play-attack" || chosen.part) return chosen;
  const attacks = legal.filter((action) => action.type === "play-attack");
  const part = memo.parts.find((entry) => !entry.broken);
  const aimed = part && attacks.find((action) => action.cardId === chosen.cardId && action.part === part.id);
  if (aimed) return aimed;
  const guardZone = memo.guard?.breakable ? memo.guard.zone : null;
  if (!guardZone || attackZone(game, chosen) === guardZone) return chosen;
  // Only an Attack as strong as the one chosen: breaking the Guard must not cost the turn's damage.
  const power = (action) => Number.parseInt(String(handCard(game, action)?.stats?.["Attack Power"] ?? 0), 10) || 0;
  return attacks.find((action) => !action.part && attackZone(game, action) === guardZone && power(action) >= power(chosen)) ?? chosen;
}

/** Is this Defense window against a strike the memo says a Block answers? */
function answerableStrike(game, pending) {
  const memo = memoOf(game);
  if (!memo || pending?.kind !== "defense" || pending.attackerId !== game.boss?.id) return false;
  const card = game.cardByInstance?.(pending.attackerId, pending.cardId);
  return Boolean(memo.plan?.steps.some((step) => step.verb === "strike" && step.answerable && !step.answered && step.cardId === card?.catalogId));
}

/** The Defense to play instead of `chosen` ("pass" included), against an answerable strike: when the policy would
 * pass, the smallest Defense whose Guard alone covers the strike's announced Power over the defender's DEF. */
export function memoDefense(game, pending, chosen) {
  if (!answerableStrike(game, pending) || (chosen?.optionId && chosen.optionId !== "pass")) return chosen;
  const defender = game.players[pending.playerId];
  const offered = new Set(pending.options.map((option) => option.id));
  const guard = (card) => Number.parseInt(String(card.stats?.Guard ?? 0), 10) || 0;
  const card = game.cardByInstance?.(pending.attackerId, pending.cardId);
  const step = memoOf(game).plan.steps.find((entry) => entry.verb === "strike" && entry.cardId === card?.catalogId);
  const needed = (step?.power ?? 0) - (defender.def ?? 0);
  const blocking = defender.hand.filter((entry) => offered.has(entry.instanceId) && guard(entry) >= needed).sort((left, right) => guard(left) - guard(right));
  return blocking.length ? { optionId: blocking[0].instanceId } : chosen;
}

/** `policy` following the answerMemo habit `probability` of the time. */
export function withAnswerMemo(policy, probability = 1) {
  if (probability <= 0) return policy;
  const acts = (game, salt) => probability >= 1 || stateChance(game, salt) < probability;
  return Object.freeze({
    ...policy,
    chooseAction(game, legal) {
      const chosen = policy.chooseAction(game, legal);
      if (chosen?.type === "resolve-choice") {
        const pending = game.getPendingChoice?.() ?? game.pendingChoice;
        return acts(game, "memo-defense") ? { ...chosen, choice: memoDefense(game, pending, chosen.choice) } : chosen;
      }
      return acts(game, "memo-attack") ? memoAttack(game, legal, chosen) : chosen;
    },
    chooseChoice(game, pending = game.getPendingChoice?.() ?? game.pendingChoice) {
      const chosen = policy.chooseChoice(game, pending);
      return acts(game, "memo-defense") ? memoDefense(game, pending, chosen) : chosen;
    },
  });
}
