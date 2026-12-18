// The two wear policies a Second Printing table plays (engine/game.mjs, SecondPrintingGame.wear): the Durability house
// rule's (engine/durability.mjs: Weapons and Armor wear with use and may break) and the plain table's (items last the
// whole match). Neither holds a game or any state of its own: item wear lives in the game's sp() record, so a cloned
// or saved game carries it.
import { createDurabilityState, settleDurabilityUse } from "../../durability.mjs";

const QUALITY = { Flimsy: "Flimsy", "Office Grade": "OfficeGrade", OfficeGrade: "OfficeGrade", Reinforced: "Reinforced", Industrial: "Industrial" };

/** The quality key an item wears by (engine/durability.mjs), or null for an item that never wears (Gear). */
const wearQuality = (card) => QUALITY[card.quality] ?? null;

/** Durability on: Weapons and Armor wear with each qualifying use and may break (today's seeded combat-v3 rule). */
export const ITEM_WEAR = /* @__PURE__ */ Object.freeze({
  itemState(game, card) {
    const quality = wearQuality(card);
    if (!quality) return null;
    return game.sp().items[card.instanceId] ??= createDurabilityState({ instanceId: card.instanceId, quality, zone: "Equipped" });
  },
  markUse(game, player, card) { if (this.itemState(game, card)) game.sp().used[card.instanceId] = player.id; },
  /** Each item used in the action just resolved wears once and may break: one d100 from the game's RNG per item. */
  settle(game) {
    const used = game.sp().used;
    game.sp().used = {};
    for (const [instanceId, playerId] of Object.entries(used)) {
      const player = game.players[playerId];
      const card = player.equipment.find((entry) => entry.instanceId === instanceId);
      const state = game.sp().items[instanceId];
      if (!card || !state || state.broken) continue;
      const settled = settleDurabilityUse(state, { actionId: `action-${game.sp().action}`, qualifies: true, effectResolved: true }, () => 1 + Math.floor(game.rng.next() * 100));
      game.sp().items[instanceId] = settled.state;
      if (settled.transition?.broke) {
        player.equipment = player.equipment.filter((entry) => entry !== card);
        game.destroyCard(player, card);
        game.emit({ type: "equipment-broke", player: player.id, card: card.catalogId });
        game.withdrawOfferFrom(card);
      }
    }
  },
  isBroken(game, card) { return Boolean(game.sp().items[card.instanceId]?.broken); },
  /** Restore condition to the first worn, unbroken item of the named types; the condition it had, or undefined. */
  repair(game, player, amount, options) {
    const types = options.types ?? ["Weapon", "Defense Equipment"];
    const target = player.equipment.find((card) => types.includes(card.subtype) && game.sp().items[card.instanceId] && !game.sp().items[card.instanceId].broken);
    if (!target) return undefined;
    const state = game.sp().items[target.instanceId];
    game.sp().items[target.instanceId] = Object.freeze({ ...state, condition: Math.min(options.cap ?? 100, state.condition + amount) });
    return state.condition;
  },
});

/** Durability off (the default): items last the whole match. No wear state, no d100, no break. */
export const PERMANENT_ITEMS = /* @__PURE__ */ Object.freeze({
  markUse() {},
  settle() {},
  isBroken() { return false; },
  /** Nothing is worn, so nothing is repaired. */
  repair() { return undefined; },
});
