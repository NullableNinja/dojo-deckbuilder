// Host capabilities: Durability, equipment: ready and exhausted items, Hands, equipping, repair and opposing equipment.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { actualCardType } from "../effect-program.mjs";

export function durabilityCapabilities(game) {
  return { ...ownEquipment(game), ...equipmentMoves(game) };
}

/** Ready and exhausted items, equipping from hand. */
function ownEquipment(game) {
  const seat = (id) => game.players[id];
  return {
    sourceReady: (run) => { const card = game.findInstance(seat(run.actorId), run.sourceId); return Boolean(card && seat(run.actorId).equipment.includes(card) && !game.equipmentIsExhausted(seat(run.actorId), card)); },
    exhaustSource: (run) => {
      const player = seat(run.actorId);
      const card = game.findInstance(player, run.sourceId);
      if (!card || !player.equipment.includes(card) || game.equipmentIsExhausted(player, card)) return false;
      // Exhausting is a qualifying use: under the Durability house rule it wears the item
      // (docs/durability-house-rule-plan.md); with the rule off markUse does nothing.
      game.setEquipmentReady(player, card, false); game.markUse(player, card);
      // "Exhaust this: ..." is the item paying its own cost.
      game.queueSceneEvent("equipmentExhaust", player, { eventCard: card, paidCost: true });
      return true;
    },
    equipment: (id) => seat(id)?.equipment ?? [],
    /** An equipped Weapon back to its owner's hand, keeping its instance and condition; how many Hands it took. */
    returnWeaponToHand: (run, instanceId) => {
      const player = seat(run.actorId);
      const card = player.equipment.find((entry) => entry.instanceId === instanceId);
      if (!card) return 0;
      const hands = game.handsOccupiedBy(card);
      game.returnEquipmentToHand(player, card);
      return hands;
    },
    /** Exhausted, unbroken equipped items. */
    // With the Durability house rule off no item is ever broken, so the unbroken filter only matters under it.
    exhaustedItems: (id, type) => (seat(id)?.equipment ?? []).filter((card) => game.equipmentIsExhausted(seat(id), card) && !game.wear.isBroken(game, card) && (!type || card.subtype === type || card.designType === type)),
    /** Ready an exhausted item: its condition and its use limits stay as they are. The scene hears an actual ready once
     * the action is over. */
    readyItem: (id, instanceId) => {
      const card = seat(id)?.equipment.find((entry) => entry.instanceId === instanceId);
      if (!card || !game.equipmentIsExhausted(seat(id), card)) return;
      game.setEquipmentReady(seat(id), card, true);
      game.queueSceneEvent("equipmentReadied", seat(id), { eventCard: card, changedExhaustedToReady: true });
    },
    /** Ready, unbroken equipped items of a type (any type when none is named). */
    readyItems: (id, type, hands) => (seat(id)?.equipment ?? []).filter((card) => !game.equipmentIsExhausted(seat(id), card) && !game.wear.isBroken(game, card) && (!type || card.subtype === type || card.designType === type) && (hands === undefined || game.handsOccupiedBy(card) === hands)),
    /** Exhaust a chosen item as a cost; a "qualifying use" wears it like any use. */
    exhaustItem: (run, instanceId, wears) => {
      const player = seat(run.actorId);
      const card = player.equipment.find((entry) => entry.instanceId === instanceId);
      if (!card || game.equipmentIsExhausted(player, card)) return false;
      game.setEquipmentReady(player, card, false);
      if (wears) game.markUse(player, card);
      game.queueSceneEvent("equipmentExhaust", player, { eventCard: card, paidCost: true });
      return true;
    },
    canEquipFromHand: (id, instanceId) => game.canEquipFromHand(seat(id), seat(id)?.hand.find((card) => card.instanceId === instanceId)),
    /** The ways this hand card can be equipped: the equipped cards each would replace (none when it fits). */
    equipWays: (id, instanceId) => {
      const player = seat(id);
      const card = player?.hand.find((entry) => entry.instanceId === instanceId);
      return card ? game.equipReplacementOptions(player, card).map((ids) => ({ replace: ids, names: ids.map((replaced) => game.findInstance(player, replaced)?.name ?? replaced) })) : [];
    },
  };
}

/** Equipping, returning and discarding equipment, Hands, repair and opposing equipment. */
function equipmentMoves(game) {
  const seat = (id) => game.players[id];
  return {
    /** Equip a hand card as a normal hand equip (its printed Focus, its equip effects; the replaced cards go first). */
    equipFromHand: (run, instanceId, replaceCardIds = []) => {
      const player = seat(run.actorId);
      const card = player.hand.find((entry) => entry.instanceId === instanceId);
      return Boolean(card) && game.canEquipFromHand(player, card) && game.resolvePlayedCard(player, card, { replaceCardIds }) !== null;
    },
    returnEquipmentToHand: (run, instanceId) => { const player = seat(run.actorId); const card = player.equipment.find((entry) => entry.instanceId === instanceId); if (card) { game.withdrawContribution(run, card); game.returnEquipmentToHand(player, card); } },
    /** Discard an equipped item as a payment (what it gave the current strike is taken back first). */
    discardEquipment: (run, instanceId) => {
      const player = seat(run.actorId);
      const card = player.equipment.find((entry) => entry.instanceId === instanceId);
      if (!card) return;
      game.withdrawContribution(run, card);
      game.discardCard(player, card);
    },
    occupiedHands: (id) => game.handsOccupied(seat(id)),
    repair: (run, amount, options) => game.wear.repair(game, seat(run.actorId), amount, options),
    freeHands: (id) => (seat(id) ? game.freeHands(seat(id)) : 0),
    opposingEquipment: (run, ownerId, filter) => game.opposingEquipment(ownerId, filter),
    returnOpposingEquipment: (run, ownerId, ids) => game.returnOpposingEquipment(ownerId, ids),
    discardOpposingEquipment: (run, ownerId, ids) => game.discardOpposingEquipment(ownerId, ids),
    /** The fighter's own equipped cards of a type covering a zone ("your Armor covering that zone"). */
    ownEquipmentCovering: (id, filter, zone) => (seat(id)?.equipment ?? []).filter((card) => actualCardType(card) === filter.actualType && (!filter.coversStrikeZone || game.armorZones(card).includes(zone))),
  };
}
