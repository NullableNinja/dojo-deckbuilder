// Choices over equipment, the discard pile and the Market.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function setSourceAside(run, task, op, kit) {
  const { host } = run;
  if (!host.setAside(run, run.sourceId, op.options.release, 0, op.options.onReturn)) return HALT;
}

function discardSource(run, task, op, kit) {
  const { host } = run;
  host.discardSource(run);
}

function returnWeaponForGuard(run, task, op, kit) {
  const { host } = run;
  const { after, ask, isType } = kit;
  const weapons = host.equipment(run.actorId).filter((card) => isType(card, "Weapon"));
  if (!weapons.length) return HALT;
  const answer = weapons.length === 1 ? [weapons[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Take which Weapon back?", min: 1, max: 1, cards: weapons.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const weapon = weapons.find((card) => [].concat(answer).includes(card.instanceId));
  if (!weapon) return HALT;
  // "+1 Guard per Hand it required, to a maximum of +2": a Defense-window effect, so the Guard lasts this strike only.
  const hands = host.returnWeaponToHand(run, weapon.instanceId);
  after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: Math.min(op.options.cap, hands * op.options.guardPerHand), options: { duration: "currentStrike" } } }]);
}

function topdeckFromDiscard(run, task, op, kit) {
  const { host } = run;
  const { ask } = kit;
  // "Put 1 other card from your discard pile on top of your deck. If its printed Focus Value is 0, draw 1."
  const candidates = host.cards(run.actorId, "discard").filter((card) => card.instanceId !== run.sourceId);
  if (!candidates.length) return HALT;
  const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put which card on top of your deck?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked) return HALT;
  host.moveCard(run, run.actorId, picked.instanceId, "discard", "deckTop");
  if (Number(picked.focusValue) === op.options.drawIfPrintedFocus && Number.isFinite(Number(picked.focusValue))) host.draw(run.actorId, 1);
}

function setHandCardAside(run, task, op, kit) {
  const { host } = run;
  const { ask, isType } = kit;
  const candidates = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !host.isReserved(card.instanceId) && (!op.options.type || isType(card, op.options.type)));
  if (!candidates.length) return HALT;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Set aside which card?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
  // bonusFocus: "If you play that Kata during that turn, gain 1 extra Focus."
  if (!picked || !host.setAside(run, picked.instanceId, op.options.release, op.options.bonusFocus)) return HALT;
}

function returnBlockedAttack(run, task, op, kit) {
  const { host } = run;
  const { ask } = kit;
  // "Return 1 other Attack you played this Yell that was Blocked": the card names its own catalog ID here, so no copy
  // of it comes back.
  const excluded = new Set(op.options.excludeCatalogIds);
  const candidates = host.blockedAttacksThisTurn(run.actorId).filter((card) => card.instanceId !== run.sourceId && !excluded.has(card.catalogId));
  if (!candidates.length) return HALT;
  const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Return a Blocked Attack to your hand", min: 0, max: 1, cards: candidates.map((card) => card.instanceId), prefer: "max" });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
  if (!picked.length) return HALT;
  host.returnPlayedToHand(run.actorId, picked);
}

function destroyRecordedBlockingDefense(run, task, op, kit) {
  const { host } = run;
  const { after, ask, recordedBlockers } = kit;
  // "You may destroy that Defense": the one you played that Blocked this fighter since your last Hide.
  const candidates = recordedBlockers(run);
  if (!candidates.length) return HALT;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Destroy which Defense?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
  if (!picked.length) return HALT;
  host.destroyJunk(run.actorId, picked); // destroys the chosen card wherever it is (the helper is not Junk-specific)
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function registerMarketDiscount(run, task, op, kit) {
  const { host } = run;
  // floor is the printed "minimum 1"; notStacking: "A second copy does not stack."
  host.registerDiscount(run, { amount: op.options.amount, equipmentAmount: op.options.equipmentAmount, floor: op.options.floor, notStacking: Boolean(op.options.notStacking), ...(op.options.topdeckOption ? { topdeckOption: true } : {}) });
}

function registerPurchaseDiscount(run, task, op, kit) {
  const { host } = run;
  host.registerDiscount(run, { amount: op.options.reduction, floor: op.options.minimumFinalCost, notStacking: false });
}

function readyChosenEquipment(run, task, op, kit) {
  const { host } = run;
  const { after, ask } = kit;
  const items = host.exhaustedItems(run.actorId, op.options.type);
  if (!items.length) return HALT;
  // "You may ready": the player may pick none.
  const answer = items.length === 1 && !op.options.optional ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Ready which ${op.options.type ?? "item"}?`, min: op.options.optional ? 0 : 1, max: 1, cards: items.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked) return HALT;
  host.readyItem(run.actorId, picked.instanceId);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function returnEquipmentToHand(run, task, op, kit) {
  const { host } = run;
  const { after, ask, isType } = kit;
  const items = host.equipment(run.actorId).filter((card) => isType(card, op.options.type));
  if (!items.length) return HALT;
  // mandatory: chosen instead of paying a cost (discard cards, or return 1 equipped item of the type to hand), so once
  // chosen it must happen.
  const mandatory = Boolean(op.options.mandatory);
  const answer = mandatory && items.length === 1 ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: mandatory ? `Return which equipped ${op.options.type} to your hand?` : `Return an equipped ${op.options.type} to your hand?`, min: mandatory ? 1 : 0, max: 1, cards: items.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked) return HALT;
  host.returnEquipmentToHand(run, picked.instanceId);
  // What follows an actual return ("Scene Change: after Gear returns this way").
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function equipFromHandOp(run, task, op, kit) {
  const { equipFromHand } = kit;
  if (equipFromHand(run, task, op.options) === PENDING) return PENDING;
}

function replaceMarketCard(run, task, op, kit) {
  const { host } = run;
  const { ask } = kit;
  const market = host.marketCards();
  if (!market.length) return HALT;
  const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Discard a face-up Market card and refill its slot?", min: 0, max: 1, cards: market.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = market.find((card) => [].concat(answer).includes(card.instanceId));
  if (picked) host.replaceMarketCard(run, picked.instanceId);
}

function moveDiscardCard(run, task, op, kit) {
  const { host } = run;
  const { after, ask, isType } = kit;
  const candidates = host.cards(run.actorId, "discard").filter((card) => isType(card, op.options.type));
  if (!candidates.length) return HALT;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Move which ${op.options.type} from your discard pile to the ${op.options.to === "deckTop" ? "top" : "bottom"} of your deck?`, min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked) return HALT;
  // Every Location card move reveals a card it takes from the discard pile (printed guarantee revealIfFromDiscard).
  host.revealCards(run, [picked.instanceId]);
  host.moveCard(run, run.actorId, picked.instanceId, "discard", op.options.to);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function discardChosenEquipmentAsCost(run, task, op, kit) {
  const { host } = run;
  const { after, ask } = kit;
  const items = host.readyItems(run.actorId, op.options.type);
  if (!items.length) return HALT;
  const answer = items.length === 1 ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Discard which ${op.options.type}?`, min: 1, max: 1, cards: items.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked) return HALT;
  host.discardEquipment(run, picked.instanceId);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function exhaustChosenEquipmentAsCost(run, task, op, kit) {
  const { host } = run;
  const { after, ask, remember } = kit;
  // One item, or exactly the printed number of distinct items ("exhaust 2 ready one-Hand Weapons").
  const count = op.amount ?? 1;
  const items = host.readyItems(run.actorId, op.options.type, op.options.hands);
  if (items.length < count) return HALT;
  const answer = items.length === count ? items.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: count === 1 ? "Exhaust which item?" : `Exhaust which ${count} items?`, min: count, max: count, cards: items.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = items.filter((card) => [].concat(answer).includes(card.instanceId)).slice(0, count);
  if (picked.length < count || !picked.every((card) => host.exhaustItem(run, card.instanceId, op.options.naturalWear))) return HALT;
  if (op.options.rememberAs) remember(run, op.options.rememberAs, picked);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function topDeckHandAttackAsCost(run, task, op, kit) {
  const { host } = run;
  const { after, ask, handOfType } = kit;
  const candidates = handOfType(run, "Attack");
  if (candidates.length < op.options.amount) return HALT;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put an Attack from your hand on top of your deck", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
  if (!picked.length) return HALT;
  host.moveFromHand(run.actorId, picked, "deckTop");
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

/** In order: the first rule whose test matches performs the choice. */
export const EQUIPMENT_CHOICES = [
  { when: (op) => op.options?.operation === "setSourceAside", perform: setSourceAside },
  { when: (op) => op.options?.operation === "discardSource", perform: discardSource },
  { when: (op) => op.options?.operation === "returnWeaponForGuard", perform: returnWeaponForGuard },
  { when: (op) => op.options?.operation === "topdeckFromDiscard", perform: topdeckFromDiscard },
  { when: (op) => op.options?.operation === "setHandCardAside", perform: setHandCardAside },
  { when: (op) => op.options?.operation === "returnBlockedAttack", perform: returnBlockedAttack },
  { when: (op) => op.options?.operation === "destroyRecordedBlockingDefense", perform: destroyRecordedBlockingDefense },
  { when: (op) => op.options?.operation === "registerMarketDiscount", perform: registerMarketDiscount },
  { when: (op) => op.options?.operation === "registerPurchaseDiscount", perform: registerPurchaseDiscount },
  { when: (op) => op.options?.operation === "readyChosenEquipment", perform: readyChosenEquipment },
  { when: (op) => op.options?.operation === "returnEquipmentToHand", perform: returnEquipmentToHand },
  { when: (op) => op.options?.operation === "equipFromHand", perform: equipFromHandOp },
  { when: (op) => op.options?.operation === "replaceMarketCard", perform: replaceMarketCard },
  { when: (op) => op.options?.operation === "moveDiscardCard", perform: moveDiscardCard },
  { when: (op) => op.options?.operation === "discardChosenEquipmentAsCost", perform: discardChosenEquipmentAsCost },
  { when: (op) => op.options?.operation === "exhaustChosenEquipmentAsCost", perform: exhaustChosenEquipmentAsCost },
  { when: (op) => op.options?.operation === "topDeckHandAttackAsCost", perform: topDeckHandAttackAsCost },
];
