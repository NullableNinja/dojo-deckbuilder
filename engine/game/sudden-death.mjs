// The Sudden-Death Tiebreaker (rules ch 16): tied players each reveal the top card of their deck and the highest Focus
// Cost wins; on a tie the still-tied players reveal their next card, reshuffling the discard pile when the deck runs out.
// The reveal reads the piles without moving them, so the final table stays as the match left it.

/** How many reveals each player makes before the tie counts as eternal and chance (Rock-Paper-Scissors) decides. */
const MAX_REVEALS = 60;

/**
 * The order a player's cards are revealed in: the deck from its top (the end draw() pops), then the discard pile
 * shuffled, as a reshuffle would; with neither, the cards that left the game, so an eliminated player can still reveal.
 */
function revealOrder(player, rng) {
  const fromTop = [...(player.deck ?? [])].reverse();
  const reshuffled = rng.shuffle([...(player.discard ?? [])]);
  const cards = [...fromTop, ...reshuffled];
  return cards.length ? cards : rng.shuffle([...(player.leftGame ?? [])]);
}

/**
 * The winner among `players` tied on every earlier tiebreaker. `costOf` prices a revealed card (a Junk card costs 0);
 * `rng` is the game's seeded generator. A player who runs out of cards reveals cost 0.
 */
export function suddenDeathWinner(players, { costOf, rng }) {
  const orders = new Map(players.map((player) => [player, revealOrder(player, rng)]));
  let pool = [...players];
  for (let reveal = 0; reveal < MAX_REVEALS && pool.length > 1; reveal += 1) {
    if (pool.every((player) => reveal >= orders.get(player).length)) break;
    const value = (player) => { const card = orders.get(player)[reveal]; return card ? costOf(card) : 0; };
    const top = Math.max(...pool.map(value));
    pool = pool.filter((player) => value(player) === top);
  }
  return pool.length > 1 ? rng.pick(pool) : pool[0];
}
