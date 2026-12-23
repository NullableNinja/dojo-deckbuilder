// Host capabilities: Zones, cards in hand, deck, discard and play, the card a program runs from, and the Market.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { SELECT_ZONES, cardSelectAccepts, selectPiles } from "../../combos/combo-programs.mjs";

export function zonesCapabilities(game) {
  return { ...sourceAndPiles(game), ...cardMoves(game), ...asideAndMarket(game), ...handMoves(game) };
}

/** The card a program runs from, discards, bottom-decks, Junk, looks at the deck and reserved cards. */
/** The cards in the controller's order, the first named first (deepest when put under the deck); unnamed ones after, as seen. */
function inChosenOrder(cards, order = []) {
  const named = order.map((instanceId) => cards.find((card) => card.instanceId === instanceId)).filter(Boolean);
  return [...named, ...cards.filter((card) => !named.includes(card))];
}

function sourceAndPiles(game) {
  const seat = (id) => game.players[id];
  return {
    cards: (id, zone) => seat(id)?.[zone] ?? [],
    // The deck draws from its end, so its bottom card is the first one.
    takeDeckBottom: (run) => { const player = seat(run.actorId); if (!player.deck.length) return false; player.hand.push(player.deck.shift()); return true; },
    /** One of the player's own cards, from play or discard, to hand or the top of the deck. */
    moveOwnCard: (run, instanceId, destination) => {
      const player = seat(run.actorId);
      const zone = ["played", "discard"].find((name) => player[name].some((card) => card.instanceId === instanceId));
      if (!zone) return;
      const card = player[zone].find((entry) => entry.instanceId === instanceId);
      player[zone].splice(player[zone].indexOf(card), 1);
      if (destination === "hand") player.hand.push(card); else player.deck.push(card);
    },
    sourceInPlay: (run) => { const card = game.findInstance(seat(run.actorId), run.sourceId); return Boolean(card && (seat(run.actorId).equipment.includes(card) || seat(run.actorId).played.includes(card))); },
    // discardSource and destroySource take back what the card gave the strike in progress before it leaves play.
    discardSource: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card) { game.withdrawContribution(run, card); player.equipment = player.equipment.filter((entry) => entry !== card); game.discardCard(player, card); } },
    // Only while still in play: a one-use card its own effect already moved stays put (as finishOneUseCard).
    returnSourceToSupply: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card && player.played.includes(card)) game.returnToBox(player, card); },
    shuffleDeck: (id, options) => game.shuffleDeck(seat(id), options),
    destroySource: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card) { game.withdrawContribution(run, card); player.equipment = player.equipment.filter((entry) => entry !== card); game.destroyCard(player, card); } },
    discard: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.hand.find((entry) => entry.instanceId === instanceId); if (card) game.discardCard(player, card); } },
    bottomDeck: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.hand.find((entry) => entry.instanceId === instanceId); if (card) { player.hand.splice(player.hand.indexOf(card), 1); player.deck.unshift(card); } } },
    destroyJunk: (id, ids) => {
      const player = seat(id);
      const cards = ids.map((instanceId) => game.findInstance(player, instanceId)).filter(Boolean);
      for (const card of cards) game.destroyCard(player, card);
      if (cards.length) game.locationEvent("junkDestroyed", player, { junkCount: cards.length });
    },
    lookAtTop: (id, amount) => {
      // The deck draws from its end: the top card is the last one.
      const player = seat(id);
      const seen = player.deck.slice(-amount).reverse();
      player.spLooked = seen;
      return seen;
    },
    settleLook: (id, seenIds, takenIds, remainder) => {
      const player = seat(id);
      const seen = seenIds.map((instanceId) => player.deck.find((card) => card.instanceId === instanceId)).filter(Boolean);
      player.deck = player.deck.filter((card) => !seen.includes(card));
      const taken = seen.filter((card) => takenIds.includes(card.instanceId));
      const rest = seen.filter((card) => !takenIds.includes(card.instanceId));
      player.hand.push(...taken);
      if (remainder?.destination === "splitTopBottom") {
        const top = rest.filter((card) => remainder.top.includes(card.instanceId));
        player.deck.unshift(...rest.filter((card) => !top.includes(card)));
        // Pushed in reverse so the cards go back in the order they were seen: the first one seen is on top again.
        player.deck.push(...top.reverse());
      } else if (remainder === "deckBottom" || remainder?.destination === "deckBottom") player.deck.unshift(...inChosenOrder(rest, remainder.order));
      else if (remainder === "discard") player.discard.push(...rest);
      // By default the unchosen cards go back on top, in the order they were seen.
      else player.deck.push(...rest.reverse());
      player.spLooked = null;
    },
    isReserved: (instanceId) => (game.sp().reserved ?? []).includes(instanceId),
    reserve: (run, ids) => { game.sp().reserved = [...(game.sp().reserved ?? []), ...ids]; game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.cardByInstance(run.actorId, id)?.catalogId ?? id), source: run.catalogId }); },
    findCard: (id, instanceId) => game.findInstance(seat(id), instanceId),
  };
}

/** Moving cards between piles, bound cards and the source. */
function cardMoves(game) {
  const seat = (id) => game.players[id];
  return {
    moveCard: (run, ownerId, instanceId, from, to) => {
      const owner = seat(ownerId);
      const zones = from === "source" ? ["played", "discard", "hand"] : from === "play" ? ["played"] : [from];
      for (const zone of zones) {
        const index = (owner[zone] ?? []).findIndex((card) => card.instanceId === instanceId);
        if (index < 0) continue;
        const [card] = owner[zone].splice(index, 1);
        if (to === "sourceEscrow") game.sp().escrow.push({ player: ownerId, card });
        else if (to === "deckBottom") owner.deck.unshift(card);
        else owner.deck.push(card); // the deck draws from its end: that end is the top
        return;
      }
    },
    /** A Learned Combo's choice of your own cards: from the piles it prints, the ones its filter accepts. */
    selectableCards: (run, options) => {
      const player = seat(run.actorId);
      const piles = selectPiles(options.from).map((pile) => SELECT_ZONES[pile]);
      // Equipping puts a card in `played` as well as `equipment`; a choice from play means cards played,
      // not items worn.
      const cards = piles.flatMap((pile) => (player[pile] ?? []).filter((card) => pile !== "played" || !player.equipment.includes(card)));
      // A filter may want the exact Defense whose Block enabled the current Reversal (rules glossary: Reversal).
      const enabling = run.ctx?.defenseCard?.instanceId;
      return cards.filter((card) => cardSelectAccepts(card, options.filter, { ...game.selectFacts(player, card), enablingDefense: Boolean(enabling) && card.instanceId === enabling }));
    },
    /** The chosen cards, wherever they are among your own piles, to Destroyed, your hand, your discard pile, or the top
     * or bottom of your deck. A Weapon leaving play takes back the ATK it gave a strike in progress. */
    moveBoundCards: (run, ids, to) => {
      const player = seat(run.actorId);
      for (const instanceId of ids) {
        const card = game.findInstance(player, instanceId);
        if (!card) continue;
        if (player.equipment.includes(card)) game.withdrawContribution(run, card);
        if (to === "destroyed") game.destroyCard(player, card);
        else if (to === "discard") game.discardCard(player, card);
        else if (to === "hand") game.moveCard(player, card, "hand");
        else { game.removeFromPlayerZones(player, card); if (to === "deckBottom") player.deck.unshift(card); else player.deck.push(card); }
      }
    },
    /** Move the card itself (wherever it went after resolving) to the bottom of its owner's deck. */
    moveSourceTo: (run, destination) => {
      const player = seat(run.actorId);
      const zone = ["played", "discard", "hand"].find((name) => player[name].some((card) => card.instanceId === run.sourceId));
      if (!zone || zone === destination) return false;
      const card = player[zone].find((entry) => entry.instanceId === run.sourceId);
      player[zone].splice(player[zone].indexOf(card), 1);
      if (destination === "hand") player.hand.push(card); else player.deck.unshift(card);
      return true;
    },
  };
}

/** Set-aside and reserved groups, reveals, returns to hand, discounts and the Market. */
function asideAndMarket(game) {
  const seat = (id) => game.players[id];
  return {
    /** Set a card (from hand or the play area) aside face down until a later moment: after the next Hide draw, or the
     * next Initiate. A bonus Focus rides along for a card played on that next turn. */
    setAside: (run, instanceId, release, bonusFocus = 0, onReturn = null) => {
      const player = seat(run.actorId);
      // A played Defense has already gone to the discard pile by the time its after-strike effects run.
      const zone = ["hand", "played", "discard"].find((name) => player[name].some((card) => card.instanceId === instanceId));
      if (!zone) return false;
      const card = player[zone].find((entry) => entry.instanceId === instanceId);
      player[zone].splice(player[zone].indexOf(card), 1);
      game.sp().escrow.push({ player: player.id, card, release, ...(bonusFocus ? { bonusFocus } : {}), ...(onReturn ? { onReturn: structuredClone(onReturn), catalogId: run.catalogId } : {}) });
      return true;
    },
    /** Set these cards aside together until a later moment; when they come back, the player keeps `keep` of them in
     * hand and discards the rest. */
    reserveGroup: (run, ids, release, keep) => {
      const player = seat(run.actorId);
      const group = `${run.catalogId}:${game.sp().action}:${ids.join(",")}`;
      for (const instanceId of ids) {
        const card = game.findInstance(player, instanceId);
        if (!card) continue;
        game.removeFromPlayerZones(player, card);
        game.sp().escrow.push({ player: player.id, card, release, group, keep, catalogId: run.catalogId, sourceId: run.sourceId });
      }
    },
    revealCards: (run, ids) => game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.findInstance(seat(run.actorId), id)?.catalogId ?? game.lookedCard(seat(run.actorId), id)?.catalogId ?? id), source: run.catalogId }),
    returnPlayedToHand: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.played.find((entry) => entry.instanceId === instanceId); if (card && !player.equipment.includes(card)) { player.played.splice(player.played.indexOf(card), 1); player.hand.push(card); } } },
    registerDiscount: (run, discount) => {
      if (discount.notStacking && game.sp().discounts.some((entry) => entry.player === run.actorId && entry.catalogId === run.catalogId)) return;
      game.sp().discounts.push({ ...discount, player: run.actorId, catalogId: run.catalogId, sourceId: run.sourceId });
    },
    revealHand: (run, ids) => game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.cardByInstance(run.actorId, id)?.catalogId ?? id), source: run.catalogId }),
    returnToHand: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.discard.find((entry) => entry.instanceId === instanceId); if (card) { player.discard.splice(player.discard.indexOf(card), 1); player.hand.push(card); } } },
    marketCards: () => [...game.market],
    replaceMarketCard: (run, instanceId) => game.replaceRevealedCard(seat(run.actorId), { kind: "market", cardId: instanceId }),
    /** A completed purchase spends the Location discount it was priced with (purchaseDiscount, purchasePrice); the log
     * names it when it lowered that price. */
    notePurchaseDiscount: (run, discount) => {
      const at = (run.ctx.sceneDiscounts ?? []).indexOf(discount.bind ?? null);
      if (at >= 0) game.emitSceneEvent("scene-discount", { player: run.actorId, amount: run.ctx.sceneDiscountSavings?.[at] ?? discount.amount, card: run.ctx.eventCard?.catalogId ?? null });
    },
  };
}

/** Moving hand cards, and swapping Procurement. */
function handMoves(game) {
  const seat = (id) => game.players[id];
  return {
    moveFromHand: (id, ids, destination) => {
      const player = seat(id);
      for (const instanceId of ids) {
        const card = player.hand.find((entry) => entry.instanceId === instanceId);
        if (!card) continue;
        if (destination === "discard") { game.discardCard(player, card); continue; }
        if (destination === "Destroyed") { game.destroyCard(player, card); continue; }
        player.hand.splice(player.hand.indexOf(card), 1);
        // The deck draws from its end: the top is the end of the array.
        if (destination === "deckTop") player.deck.push(card); else player.deck.unshift(card);
      }
    },
    procurementLegal: (run, oldId, newId) => game.procurementLegal(run.actorId, oldId, newId),
    procurementSwap: (run, oldId, newId) => game.procurementSwap(run, oldId, newId),
  };
}
