// Positions: put a freshly dealt game into a described spot (HP, hand, Equipment, Focus, XP, round) before
// anyone moves. Used by Kata Problems (puzzles) and anything else that needs to start mid-fight. A position
// is plain data recorded in the session setup, so saves and replays rebuild exactly the same table.
// It never changes a rule and never names a card in code: cards come from the position's own Catalog IDs.

/**
 * @typedef {{ hp?: number, maxHp?: number, hpBonus?: number, focus?: number, xp?: number, hand?: string[], addHand?: string[], equipment?: string[], deckTop?: string[], discard?: string[], deck?: string[], remove?: string[], redeal?: boolean, combos?: string[], momentum?: number }} SeatPosition
 * @typedef {{ round?: number, scene?: string[], seats?: SeatPosition[] }} Position
 */

function instances(game, ids, label) {
  return (ids ?? []).map((catalogId) => {
    const card = game.data.byId.get(catalogId);
    if (!card) throw new Error(`Position ${label}: unknown card ${catalogId}`);
    return game.cardInstance(card);
  });
}

/** Applies a position to a game that has just been dealt (before the first decision). */
export function applyPosition(game, position = {}) {
  if (Number.isInteger(position.round) && position.round > 0) game.round = position.round;
  stageScene(game, position.scene);
  (position.seats ?? []).forEach((seat, index) => {
    const player = game.players[index];
    if (!player || !seat) return;
    if (Number.isFinite(seat.maxHp)) player.maxHp = seat.maxHp;
    // hpBonus: more (or fewer) HP than the fighter prints, on both the cap and the start (a handicap).
    if (Number.isFinite(seat.hpBonus)) { player.maxHp = Math.max(1, player.maxHp + seat.hpBonus); player.hp = Math.max(1, Math.min(player.maxHp, player.hp + seat.hpBonus)); }
    if (Number.isFinite(seat.hp)) player.hp = Math.max(1, Math.min(seat.hp, player.maxHp));
    if (Number.isFinite(seat.focus)) player.focus = Math.max(0, seat.focus);
    if (Number.isFinite(seat.xp)) player.xp = Math.max(0, seat.xp);
    if (seat.hand) {
      // The dealt hand goes under the deck (the deck draws from its end); the described hand replaces it.
      player.deck.unshift(...player.hand.splice(0));
      player.hand.push(...instances(game, seat.hand, `seat ${index} hand`));
    }
    // remove: one copy of each listed card leaves the dealt deck and hand for good (a Field Test run's shredded cards).
    // An opening pack's card (the Care Package) is not the run's own, so it is never the copy removed.
    for (const catalogId of seat.remove ?? []) {
      for (const zone of [player.deck, player.hand]) { const at = zone.findIndex((card) => card.catalogId === catalogId && !card.openingPack); if (at >= 0) { zone.splice(at, 1); break; } }
    }
    // deck: extra cards shuffled into the deck with the game's own seeded RNG (a Field Test run's purchases).
    if (seat.deck?.length) { player.deck.push(...instances(game, seat.deck, `seat ${index} deck`)); game.rng.shuffle(player.deck); game.reportShuffle(player.id, "setup", player.deck.length); }
    // redeal: the opening hand goes back, the deck is shuffled, and a fresh hand is drawn.
    if (seat.redeal) { player.deck.push(...player.hand.splice(0)); game.rng.shuffle(player.deck); game.reportShuffle(player.id, "setup", player.deck.length); game.draw(player, game.definition.turn.handSize); }
    // deckTop lists the next draws in order: the first is drawn first, so it goes last.
    if (seat.deckTop) player.deck.push(...instances(game, seat.deckTop, `seat ${index} deck`).reverse());
    if (seat.discard) player.discard.push(...instances(game, seat.discard, `seat ${index} discard`));
    // equipment: in play as an equipped card is (game-base.mjs equip), in the seat's played cards and its Equipment.
    if (seat.equipment) { const equipped = instances(game, seat.equipment, `seat ${index} equipment`); player.played.push(...equipped); player.equipment.push(...equipped); }
    // addHand: cards added to the dealt hand (a challenge's card), which is otherwise kept as dealt.
    if (seat.addHand) player.hand.push(...instances(game, seat.addHand, `seat ${index} hand`));
    // combos: Learned Combos the seat starts with in its Combo slot (a printing without Combos ignores them).
    for (const catalogId of seat.combos ?? []) {
      const card = game.data.byId.get(catalogId);
      if (!card) throw new Error(`Position seat ${index} combos: unknown card ${catalogId}`);
      game.slotLearnedCombo?.(index, card);
    }
    // momentum: the Combo meter's starting fill, within its cap (a printing without Combos ignores it).
    if (Number.isFinite(seat.momentum) && seat.momentum > 0) game.gainMomentum?.(player, seat.momentum, "position");
  });
  return game;
}

/** scene: Locations on top of the Location deck in order; the first becomes the scene now (Locations off: ignored). */
function stageScene(game, scene) {
  if (!scene?.length || !game.tableOptions?.locations) return;
  game.locationDeck.push(...instances(game, scene, "scene").reverse());
  game.revealLocation();
}
