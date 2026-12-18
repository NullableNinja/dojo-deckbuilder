// Choices that select or move bound cards and fighters.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING } from "./outcomes.mjs";
import { equipmentOwnerName, isBlockedAttackSelect, isCardSelect, isDefenseCommit, isOpposingEquipmentReturn, isOpposingEquipmentSelect, isReplay, isSnapshot, isStatusSelect, isTargetSelect, selfRiderOperation } from "../../combos/combo-programs.mjs";

function returnSourceToSupply(run, task, op, kit) {
  const { host } = run;
  host.returnSourceToSupply(run);
}

function targetSelect(run, task, op, kit) {
  const { queue, selectTarget } = kit;
  if (selectTarget(run, task, op, queue) === PENDING) return PENDING;
}

// "Whose every strike was Blocked": no actual HP loss from it (decision 226), not only a Defense card's Block.
function blockedAttackSelect(run, task, op, kit) {
  const { host } = run;
  const { queue, replayableAmong, selectCards } = kit;
  // The operations still queued are passed so that only an Attack the later replay could legally play is offered.
  if (selectCards(run, task, op, replayableAmong(run, host.whollyBlockedAttacksThisTurn(run.actorId), op.options.bind, queue.filter((next) => next.t === "op").map((next) => next.op))) === PENDING) return PENDING;
}

function cardSelect(run, task, op, kit) {
  const { queue, selectOwnCards } = kit;
  if (selectOwnCards(run, task, op, queue) === PENDING) return PENDING;
}

function opposingEquipmentSelect(run, task, op, kit) {
  const { selectOpposingEquipment } = kit;
  if (selectOpposingEquipment(run, task, op) === PENDING) return PENDING;
}

function statusSelect(run, task, op, kit) {
  const { selectOwnStatus } = kit;
  if (selectOwnStatus(run, task, op) === PENDING) return PENDING;
}

function snapshotCountOp(run, task, op, kit) {
  const { snapshotCount } = kit;
  snapshotCount(run, op.options);
}

function opposingEquipmentReturn(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  host.returnOpposingEquipment(run, run.bindings.fighters?.[equipmentOwnerName(op.options.from)], boundCards(run, op.options.bind));
}

function moveBoundCards(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  host.moveBoundCards(run, boundCards(run, op.options.bind), op.options.to);
}

function replayAttackOp(run, task, op, kit) {
  const { replayAttack } = kit;
  if (replayAttack(run, task, op) === PENDING) return PENDING;
}

function playPhysicalAttackOp(run, task, op, kit) {
  const { playPhysicalAttack } = kit;
  if (playPhysicalAttack(run, task, op) === PENDING) return PENDING;
}

function defenseCommit(run, task, op, kit) {
  const { commitDefense } = kit;
  if (commitDefense(run, task, op) === PENDING) return PENDING;
}

// Riders on the Combo's own Attack that act on its side: no Weapon ATK of its own, one named Armor ignored.
function suppressOwnWeaponAttackBonus(run, task, op, kit) {
  const { host } = run;
  host.adjustStrike(run, { noOwnWeaponAttack: true });
}

function ignoreChosenArmor(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  host.adjustStrike(run, { ignoreArmor: boundCards(run, op.options.armorBind) });
}

// "If that strike Hits, discard that same Armor if still equipped" (on the fighter that strike hit).
function discardChosenArmorOnFirstHit(run, task, op, kit) {
  const { host } = run;
  const { boundCards, targetId } = kit;
  host.discardOpposingEquipment(run, run.bindings.fighters?.target ?? targetId(run, "opponent"), boundCards(run, op.options.armorBind));
}

// "The defender discards 1 of their equipped Armor covering that zone, of their choice": they choose, as themselves.
function defenderDiscardsEquipped(run, task, op, kit) {
  const { host } = run;
  const { targetId } = kit;
  host.actAsFighter(run, targetId(run, "opponent"), [{ trigger: op.trigger, action: "choice", target: "self", options: { operation: "discardOwnEquipped", filter: op.options.filter, amount: op.options.amount } }]);
}

function discardOwnEquippedOp(run, task, op, kit) {
  const { discardOwnEquipped } = kit;
  if (discardOwnEquipped(run, task, op) === PENDING) return PENDING;
}

function procurementSwap(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  host.procurementSwap(run, boundCards(run, op.options.oldBind)[0], boundCards(run, op.options.boughtBind)[0]);
}

function revealAndReserve(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  host.reserve(run, boundCards(run, op.options.bind));
}

function endAttacks(run, task, op, kit) {
  const { host } = run;
  // "You cannot play more Attacks this Yell": Attacks are played in the Yell Phase (rules 2, Card Types), so a lock
  // until the end of this turn ends with that Yell.
  host.restrictActions(run, { actions: ["playAttack"], expires: "thisTurnEnd" });
}

/** In order: the first rule whose test matches performs the choice. */
export const SELECTION_CHOICES = [
  { when: (op) => op.options?.operation === "returnSourceToSupply", perform: returnSourceToSupply },
  { when: (op) => isTargetSelect(op.options), perform: targetSelect },
  { when: (op) => isBlockedAttackSelect(op.options), perform: blockedAttackSelect },
  { when: (op) => isCardSelect(op.options), perform: cardSelect },
  { when: (op) => isOpposingEquipmentSelect(op.options), perform: opposingEquipmentSelect },
  { when: (op) => isStatusSelect(op.options), perform: statusSelect },
  { when: (op) => isSnapshot(op.options), perform: snapshotCountOp },
  { when: (op) => isOpposingEquipmentReturn(op.options), perform: opposingEquipmentReturn },
  { when: (op) => op.options?.operation === "moveCards" && op.options.bind !== undefined, perform: moveBoundCards },
  { when: (op) => isReplay(op.options), perform: replayAttackOp },
  { when: (op) => op.options?.operation === "playPhysicalAttack", perform: playPhysicalAttackOp },
  { when: (op) => isDefenseCommit(op.options), perform: defenseCommit },
  { when: (op) => selfRiderOperation(op) === "suppressOwnWeaponAttackBonus", perform: suppressOwnWeaponAttackBonus },
  { when: (op) => selfRiderOperation(op) === "ignoreChosenArmor", perform: ignoreChosenArmor },
  { when: (op) => op.options?.operation === "discardChosenArmorOnFirstHit", perform: discardChosenArmorOnFirstHit },
  { when: (op) => op.options?.operation === "defenderDiscardsEquipped", perform: defenderDiscardsEquipped },
  { when: (op) => op.options?.operation === "discardOwnEquipped", perform: discardOwnEquippedOp },
  { when: (op) => op.options?.operation === "procurementSwap", perform: procurementSwap },
  { when: (op) => op.options?.operation === "revealAndReserve", perform: revealAndReserve },
  { when: (op) => op.options?.operation === "endAttacks", perform: endAttacks },
];
