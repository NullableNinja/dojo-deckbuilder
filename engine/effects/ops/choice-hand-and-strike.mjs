// Choices over the hand, the deck and the strike in progress.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function revealHand(run, task, op, kit) {
  const { host } = run;
  const hand = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId);
  run.bindings.snapshots = { ...(run.bindings.snapshots ?? {}), [op.options.bindSnapshot]: hand.map((card) => ({ catalogId: card.catalogId, designType: card.designType, subtype: card.subtype, cardType: card.cardType, tags: card.tags, stats: card.stats })) };
  host.revealHand(run, hand.map((card) => card.instanceId));
}

function chooseMode(run, task, op, kit) {
  const { after, ask, describeOps } = kit;
  // "Choose one", each mode a list of effects; what follows (op.then) runs after the chosen mode.
  const modes = op.options.modes.map((mode, index) => ({ index, mode }));
  const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: modes.map(({ index, mode }) => ({ index, label: describeOps(mode.effects) })) });
  if (picked === PENDING) return PENDING;
  const chosen = modes.find(({ index }) => index === picked) ?? modes[0];
  after([...chosen.mode.effects.map((child) => ({ t: "op", op: child })), ...[].concat(op.then ?? []).map((child) => ({ t: "op", op: child }))]);
}

function returnDiscardToHand(run, task, op, kit) {
  const { host } = run;
  const { ask, returnCandidates } = kit;
  const options = op.options;
  // otherThanSource: never the card resolving; printedPower: an Attack printing exactly that numeric Power.
  const candidates = returnCandidates(run, options);
  const count = Math.min(options.amount, candidates.length);
  if (!count) return HALT;
  const least = options.optional ? 0 : Math.min(options.min ?? count, count);
  const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: least === count ? `Return ${count} ${options.cardType} to your hand` : `Return up to ${count} ${options.cardType} to your hand`, min: least, max: count, cards: candidates.map((card) => card.instanceId), prefer: "max" });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, count);
  if (!picked.length) return HALT;
  host.returnToHand(run.actorId, picked);
}

function moveHandCard(run, task, op, kit) {
  const { host } = run;
  const { ask } = kit;
  const candidates = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !host.isReserved(card.instanceId));
  // The card is picked once; a resumed run asking where it goes keeps that pick.
  if (!task.picked) {
    if (!candidates.length) return HALT;
    const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put 1 card from your hand on your deck", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
    if (answer === PENDING) return PENDING;
    task.picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
  }
  const places = op.options.destinations;
  const place = places.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Where does it go?", options: places.map((where, index) => ({ index, label: where === "deckTop" ? "On top of your deck" : "On the bottom of your deck" })) });
  if (place === PENDING) return PENDING;
  if (task.picked.length) host.moveFromHand(run.actorId, task.picked, places[place] ?? places[0]);
}

function optionalCost(run, task, op, kit) {
  const { after } = kit;
  // "You may pay X to Y": the cost is asked with "none" allowed, and Y follows only when it is paid.
  const cost = op.options.cost;
  after([{ t: "op", op: { ...cost, options: { ...cost.options, optional: true }, then: [...[].concat(cost.then ?? []), ...[].concat(op.then ?? [])] } }]);
}

function nextKataBonus(run, task, op, kit) {
  const { host } = run;
  host.nextKataBonus(run, op.options.focus);
}

// "Ignore up to N Character DEF for this strike" / "cap this strike's damage at N before Barrier".
function ignoreCharacterDefense(run, task, op, kit) {
  const { host } = run;
  if (!host.adjustStrike(run, { ignoreCharacterDefense: op.options.amount })) return HALT;
}

function capStrikeDamage(run, task, op, kit) {
  const { host } = run;
  if (!host.adjustStrike(run, { cap: op.options.cap })) return HALT;
}

// "Ignore up to 2 positive Weapon ATK from one attacking Weapon" / "up to 3 total Weapon ATK" for that strike.
function ignoreWeaponAtk(run, task, op, kit) {
  const { host } = run;
  const { ask, opponentId } = kit;
  if (op.options.total !== undefined) { if (!host.adjustStrike(run, { ignoreWeaponTotal: op.options.total })) return HALT; return; }
  const weapons = host.positiveWeapons(opponentId(run), run.actorId);
  if (!weapons.length) return HALT;
  const answer = weapons.length === 1 ? [weapons[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Ignore which Weapon?", min: 1, max: 1, cards: weapons.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = weapons.find((card) => [].concat(answer).includes(card.instanceId));
  if (!picked || !host.adjustStrike(run, { ignoreWeapon: { id: picked.instanceId, amount: op.options.perWeapon } })) return HALT;
}

// "Choose 1 contributing Weapon; it gives no ATK bonus against your fighter for the rest of this turn."
function suppressWeaponAgainstSelf(run, task, op, kit) {
  const { host } = run;
  const { ask } = kit;
  const given = host.strikeWeaponBonus(run);
  if (!given.length) return HALT;
  const answer = given.length === 1 ? [given[0]] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Which Weapon gives you no ATK this turn?", min: 1, max: 1, cards: given });
  if (answer === PENDING) return PENDING;
  const picked = given.find((id) => [].concat(answer).includes(id));
  if (!picked) return HALT;
  host.suppressWeapon(run, picked);
}

// "Replace your Character ATK with the target's printed Character ATK (maximum N); your Weapons add nothing."
function borrowCharacterAttack(run, task, op, kit) {
  const { host } = run;
  if (!host.borrowCharacterAttack(run, op.options.cap)) return HALT;
}

function takeDeckBottom(run, task, op, kit) {
  const { host } = run;
  if (!host.takeDeckBottom(run)) return HALT;
}

// "Return that Punch / that Defense from play or discard": the card of the event this use answers.
function moveEventCard(run, task, op, kit) {
  const { host } = run;
  const id = op.options.event === "resolved" ? run.ctx.resolvedCard?.instanceId ?? run.ctx.resolvedCardId : run.ctx.defenseCard?.instanceId ?? run.ctx.defenseCardId;
  const card = id && ["played", "discard"].flatMap((zone) => host.cards(run.actorId, zone)).find((entry) => entry.instanceId === id && !host.equipment(run.actorId).includes(entry));
  if (!card || (op.options.tag && !card.tags?.includes(op.options.tag))) return HALT;
  host.moveOwnCard(run, card.instanceId, op.options.destination);
}

// "After this strike, ...": the follow-up waits for the strike and reads its outcome (Hit? Blocked?).
function afterThisStrike(run, task, op, kit) {
  const { host } = run;
  host.runAfterStrike(run, [].concat(op.then ?? []));
}

function powerFromPriorZones(run, task, op, kit) {
  const { host } = run;
  // "+1 Attack Power per different zone used by your other Attack plays earlier this Yell, maximum +3."
  const zones = new Set(host.attackFacts(run.actorId).map((fact) => fact.zone)).size;
  const bonus = Math.min(op.options.max, zones);
  if (bonus > 0) host.modifyAttackPower(run, { target: "source" }, bonus, "strike");
}

function powerFromPaidWeapon(run, task, op, kit) {
  const { host } = run;
  // "Add its printed Attack Bonus, maximum +2, to this strike": the Weapon paid for it, remembered by name.
  const [weapon] = run.bindings?.paid?.[op.options.binding] ?? [];
  const bonus = Math.min(op.options.cap, Math.max(0, weapon ? host.printedWeaponBonus(weapon.catalogId) : 0));
  if (bonus > 0) host.modifyAttackPower(run, { target: "source" }, bonus, "strike");
}

// A rider the player's next Attack this Yell takes as it is declared (consumed by that Attack whatever it is).
function nextAttackRider(run, task, op, kit) {
  const { host } = run;
  const options = op.options;
  host.addNextAttackRider(run, { power: options.power ?? 0, flow: Boolean(options.flow), unlessZone: options.unlessZone ?? null, exceptZone: options.anyZoneExceptThis ? run.ctx.zone ?? null : undefined,
    requiredZone: options.requiredZone ?? null, requiredTag: options.requiredTag ?? null, alsoZone: options.alsoZone, changedZonePower: options.changedZonePower ?? 0, binding: options.binding ?? null, ...(options.comboRoot ? { comboRoot: true, catalogId: run.catalogId } : {}) });
}

function nextDefenseRider(run, task, op, kit) {
  const { host } = run;
  host.addNextDefenseGuard(run, op.options.guard);
}

function reserveBoundCards(run, task, op, kit) {
  const { host } = run;
  const { boundCards } = kit;
  const reserved = boundCards(run, op.options.bind); if (!reserved.length) return HALT; host.reserveGroup(run, reserved, op.options.release, op.options.keep);
}

function routeBoundCards(run, task, op, kit) {
  const { host } = run;
  const { ask, boundCards } = kit;
  // "Choose up to 3 Attacks from your discard. Reserve 1 to add after this Hide draw; bottom the others."
  const routed = boundCards(run, op.options.bind);
  if (!routed.length) return HALT;
  const kept = routed.length === 1 ? routed : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Keep which one until after your Hide draw? (the others go to the bottom of your deck)", min: 1, max: 1, cards: routed });
  if (kept === PENDING) return PENDING;
  const reserved = [].concat(kept).find((id) => routed.includes(id)) ?? routed[0];
  host.setAside(run, reserved, op.options.release);
  host.moveBoundCards(run, routed.filter((id) => id !== reserved), "deckBottom");
}

function spendTempoForGuard(run, task, op, kit) {
  const { host } = run;
  const { after } = kit;
  // "You may spend your unused Tempo for +2 Guard instead of its normal benefit, even if you are not faster."
  const extra = host.spendTempoForGuard(run, op.options.guard);
  if (extra > 0) after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: extra, options: { duration: "currentStrike" } } }]);
}

function spendReversal(run, task, op, kit) {
  const { host } = run;
  host.spendReversal(run.actorId);
}

function guardStamp(run, task, op, kit) {
  const { host } = run;
  // "Mark this zone. Your next Defense against the marked zone before your next Initiate gets +2 Guard."
  if (!run.ctx.zone) return HALT; host.guardStamp(run, run.ctx.zone, op.options.guard);
}

function inspectDestroyJunk(run, task, op, kit) {
  const { host } = run;
  const { after, ask, isType } = kit;
  if (!task.looked) task.looked = host.lookAtTop(run.actorId, op.options.count);
  const seen = task.looked;
  const junk = seen.filter((card) => isType(card, "Junk"));
  const answer = junk.length ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "You may destroy 1 Junk", min: 0, max: 1, cards: junk.map((card) => card.instanceId), prefer: "max" }) : [];
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => junk.some((card) => card.instanceId === id)).slice(0, 1);
  // The rest go back on top in their original order; a destroyed Junk passes through the hand to be destroyed.
  host.settleLook(run.actorId, seen.map((card) => card.instanceId), picked, "deckTop");
  if (!picked.length) return;
  host.destroyJunk(run.actorId, picked);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function moveSourceTo(run, task, op, kit) {
  const { host } = run;
  if (!host.moveSourceTo(run, op.options.destination)) return HALT;
}

// The follow-up waits for the strike this answers (its Block, or its end); it runs with the strike's outcome then.
function deferToStrike(run, task, op, kit) {
  const { host } = run;
  if (!host.deferToStrike(run, op.options.event, [].concat(op.then ?? []))) return HALT;
}

function directDamageFromAttackPower(run, task, op, kit) {
  const { host } = run;
  const { opponentId } = kit;
  // "Deal direct damage to the attacker equal to the Attack card's printed Power, to a maximum of 3": a non-numeric
  // printed Power deals none (numericPrintedPowerOnly).
  const power = Number(run.ctx.attackCard?.stats?.["Attack Power"]);
  if (Number.isFinite(power) && power > 0) host.loseHP(run, opponentId(run), Math.min(op.options.cap, power));
}

function reflectStrikeLoss(run, task, op, kit) {
  const { host } = run;
  const { opponentId } = kit;
  // "If this strike deals exactly 1 or 2 damage to your fighter, deal the same amount of direct damage to the attacker"
  // (only as the defender: it is your fighter that must have been struck).
  const lost = Number(run.ctx.damage) || 0;
  if (run.ctx.role === "defender" && op.options.values.includes(lost)) host.loseHP(run, opponentId(run), lost);
}

function preventExactStrikeDamage(run, task, op, kit) {
  const { host } = run;
  // "If this strike would deal exactly 1 HP damage to you after all other prevention, prevent it": recorded now (as the
  // Defense is declared) and read where the strike's damage is final.
  host.preventExactStrikeDamage(run, op.options.exact);
}

function revealTopCostForGuard(run, task, op, kit) {
  const { host } = run;
  const { after } = kit;
  const [top] = host.lookAtTop(run.actorId, 1);
  if (!top) return; // an empty deck reveals nothing and is not reshuffled
  host.revealCards(run, [top.instanceId]);
  // "If its Focus Cost is at least the Attack's printed Power, this gets +2 Guard": a non-numeric cost or Power fails
  // the test (numericCostAndPowerOnly, unpricedFails).
  const price = Number(top.fpCost), power = Number(run.ctx.attackCard?.stats?.["Attack Power"]);
  host.settleLook(run.actorId, [top.instanceId], [], "deckBottom");
  if (Number.isFinite(price) && Number.isFinite(power) && price >= power) after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: op.options.guard, options: { duration: "currentStrike" } } }]);
}

function resolveTopPrintedFocus(run, task, op, kit) {
  const { host } = run;
  const [top] = host.lookAtTop(run.actorId, 1);
  if (!top) return;
  host.revealCards(run, [top.instanceId]);
  // "If its numeric printed Focus is 0, put it into your hand; otherwise bottom it and gain its Focus (maximum 2; a
  // missing or non-numeric value gives 0)." That Focus is an explicit gain, not printed Focus.
  const value = Number(top.focusValue);
  if (Number.isFinite(value) && value === 0) { host.settleLook(run.actorId, [top.instanceId], [top.instanceId], "deckTop"); return; }
  host.settleLook(run.actorId, [top.instanceId], [], "deckBottom");
  const bonus = Math.min(2, Number.isFinite(value) ? value : 0);
  if (bonus > 0) host.gainFocus(run, bonus, { printed: false });
}

/** In order: the first rule whose test matches performs the choice. */
export const HAND_AND_STRIKE_CHOICES = [
  { when: (op) => op.options?.kind === "revealHand", perform: revealHand },
  { when: (op) => op.options?.operation === "chooseMode", perform: chooseMode },
  { when: (op) => op.options?.operation === "returnDiscardToHand", perform: returnDiscardToHand },
  { when: (op) => op.options?.operation === "moveHandCard", perform: moveHandCard },
  { when: (op) => op.options?.operation === "optionalCost", perform: optionalCost },
  { when: (op) => op.options?.operation === "nextKataBonus", perform: nextKataBonus },
  { when: (op) => op.options?.kind === "ignoreCharacterDefense", perform: ignoreCharacterDefense },
  { when: (op) => op.options?.kind === "capStrikeDamage", perform: capStrikeDamage },
  { when: (op) => op.options?.kind === "ignoreWeaponAtk", perform: ignoreWeaponAtk },
  { when: (op) => op.options?.kind === "suppressWeaponAgainstSelf", perform: suppressWeaponAgainstSelf },
  { when: (op) => op.options?.kind === "borrowCharacterAttack", perform: borrowCharacterAttack },
  { when: (op) => op.options?.operation === "takeDeckBottom", perform: takeDeckBottom },
  { when: (op) => op.options?.operation === "moveEventCard", perform: moveEventCard },
  { when: (op) => op.options?.kind === "afterThisStrike", perform: afterThisStrike },
  { when: (op) => op.options?.kind === "powerFromPriorZones", perform: powerFromPriorZones },
  { when: (op) => op.options?.kind === "powerFromPaidWeapon", perform: powerFromPaidWeapon },
  { when: (op) => op.options?.operation === "nextAttackRider", perform: nextAttackRider },
  { when: (op) => op.options?.operation === "nextDefenseRider", perform: nextDefenseRider },
  { when: (op) => op.options?.operation === "reserveBoundCards", perform: reserveBoundCards },
  { when: (op) => op.options?.operation === "routeBoundCards", perform: routeBoundCards },
  { when: (op) => op.options?.kind === "spendTempoForGuard", perform: spendTempoForGuard },
  { when: (op) => op.options?.operation === "spendReversal", perform: spendReversal },
  { when: (op) => op.options?.operation === "guardStamp", perform: guardStamp },
  { when: (op) => op.options?.kind === "inspectDestroyJunk", perform: inspectDestroyJunk },
  { when: (op) => op.options?.operation === "moveSourceTo", perform: moveSourceTo },
  { when: (op) => op.options?.kind === "deferToStrike", perform: deferToStrike },
  { when: (op) => op.options?.kind === "directDamageFromAttackPower", perform: directDamageFromAttackPower },
  { when: (op) => op.options?.kind === "reflectStrikeLoss", perform: reflectStrikeLoss },
  { when: (op) => op.options?.kind === "preventExactStrikeDamage", perform: preventExactStrikeDamage },
  { when: (op) => op.options?.kind === "revealTopCostForGuard", perform: revealTopCostForGuard },
  { when: (op) => op.options?.kind === "resolveTopPrintedFocus", perform: resolveTopPrintedFocus },
];
