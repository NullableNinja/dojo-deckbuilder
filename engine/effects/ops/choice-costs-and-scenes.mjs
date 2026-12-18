// Choices that pay costs, pick modes or count Scene events.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function optionalCostedUse(run, task, op, kit) {
  const { host } = run;
  const { after, ask, limitOpen, opponentId, optionalUseOpen, payable } = kit;
  const costs = op.options.costs ?? [];
  // The window is judged when the use is offered; a resumed answer keeps that judgement (task.opened).
  if (!task.opened && !optionalUseOpen(run, op)) return HALT;
  task.opened = true;
  if (!costs.every((cost) => payable(run, cost))) return HALT;
  // An activation is already the decision; any other window asks first.
  if (run.trigger !== "activate") {
    const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Use it?", options: [{ index: 0, label: "Use it" }, { index: 1, label: "Not now" }] });
    if (picked === PENDING) return PENDING;
    if (picked !== 0) return HALT;
    // A use answered later (its question was queued behind another) is judged again: an earlier use may have
    // spent the shared limit or what it needed to pay.
    if (!limitOpen(run, op) || !costs.every((cost) => payable(run, cost))) return HALT;
  }
  // "If you had none before paying": what the actor held when the use was committed, before any cost.
  run.bindings.beforePayment = { ...(run.bindings.beforePayment ?? {}), [run.actorId]: host.statusSnapshot(run.actorId), [opponentId(run)]: host.statusSnapshot(opponentId(run)) };
  // The limit is queued last, so it is spent only once the costs are paid and the effect has run; HALT keeps the
  // interpreter from spending it now.
  after([...costs.map((cost) => ({ t: "op", op: cost, checked: true, cost: true })), ...[].concat(op.then ?? []).map((child) => ({ t: "op", op: child })), ...(op.limit ? [{ t: "spend", op }] : [])]);
  return HALT;
}

function restrictActions(run, task, op, kit) {
  const { host } = run;
  host.restrictActions(run, op.options);
}

function registerFiniteEffect(run, task, op, kit) {
  const { host } = run;
  host.registerFiniteEffect(run, op.options, [].concat(op.then ?? []));
}

function atomicDiscardCost(run, task, op, kit) {
  const { after, payable } = kit;
  const costs = op.options.costs.map((cost) => ({ ...cost, options: { ...cost.options, excludeSource: true } }));
  // "Paid together": every discard is checked before any is paid, so the cost never stops half-paid.
  if (!costs.every((cost) => payable(run, cost))) return HALT;
  // Each discard runs the rest when it is paid: the last one carries the effects.
  const chain = costs.reduceRight((rest, cost) => [{ ...cost, then: rest }], [].concat(op.then ?? []));
  after(chain.map((child) => ({ t: "op", op: child, checked: true, cost: true })));
}

function atomicTempoCost(run, task, op, kit) {
  const { host } = run;
  const { after } = kit;
  if (!host.hasTempo(run.actorId)) return HALT;
  host.spendTempo(run.actorId);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function modes(run, task, op, kit) {
  const { host } = run;
  const { after, ask, describeOps, opponentId } = kit;
  // A mode that acts on the opponent (requiresLivingOpponent) is not offered once they are KO'd: it would do nothing.
  const modes = op.options.modes.map((mode, index) => ({ index, mode })).filter(({ mode }) => !mode.requiresLivingOpponent || host.hp(opponentId(run)) > 0);
  if (!modes.length) return HALT;
  const picked = modes.length === 1 ? modes[0].index : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: modes.map(({ index, mode }) => ({ index, label: describeOps(mode.then) })) });
  if (picked === PENDING) return PENDING;
  const chosen = modes.find(({ index }) => index === picked) ?? modes[0];
  after([].concat(chosen.mode.then ?? []).map((child) => ({ t: "op", op: child })));
}

function selectCardsOp(run, task, op, kit) {
  const { host } = run;
  const { after, ask, selectable } = kit;
  const options = op.options;
  const candidates = selectable(run, options);
  const max = Math.min(options.max, candidates.length);
  const min = Math.min(options.min ?? 0, max);
  if (!max || candidates.length < (options.min ?? 0)) return HALT;
  const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: { Destroyed: "Destroy", deckTop: "Put on top of your deck", deckBottom: "Put on the bottom of your deck", discard: "Discard" }[options.destination], min, max, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, max);
  if (picked.length < Math.max(1, min)) return HALT;
  host.moveFromHand(run.actorId, picked, options.destination);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function sceneCount(run, task, op, kit) {
  const { host } = run;
  const amount = op.options.amountFrom === "eventJunkCount" ? Number(run.ctx.junkCount) || 0 : op.options.amount;
  // A count of each player's own for their current turn is kept apart per player and turn.
  // ("After any player's third Attack card here in one Yell": one player's plays never count toward another's.)
  const key = op.options.perPlayerTurn ? `${op.options.key}|${run.actorId}|${host.periodKey("turn")}` : op.options.key;
  if (amount > 0) host.countSceneEvent(run, key, amount, op.options.threshold);
}

function sceneChange(run, task, op, kit) {
  const { host } = run;
  host.requestSceneChange(run);
}

function sceneChoice(run, task, op, kit) {
  const { after, sceneChoiceStep } = kit;
  const done = sceneChoiceStep(run, op, task);
  if (done === PENDING) return PENDING;
  if (done === null) return HALT; // nothing happened: its limit is not spent
  if (done && op.then) after([].concat(op.then).map((child) => ({ t: "op", op: child })));
}

function revealFromHand(run, task, op, kit) {
  const { host } = run;
  const { ask, distinctPicks, plural, revealGroups } = kit;
  const { candidates, groups, picks } = revealGroups(run, op.options);
  if (picks < op.options.amount) return HALT;
  const zones = op.options.onlyZones ? ` (${op.options.onlyZones.map((zone) => `${zone}-only`).join(" and ")})` : "";
  const answer = candidates.length === op.options.amount ? candidates.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Reveal ${plural(op.options.amount, op.options.type)}${zones} (they stay in your hand)`, min: op.options.amount, max: op.options.amount, cards: candidates.map((card) => card.instanceId), ...(groups ? { groups } : {}) });
  if (answer === PENDING) return PENDING;
  const picked = distinctPicks([].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)), groups).slice(0, op.options.amount);
  if (picked.length < op.options.amount) return HALT;
  host.revealCards(run, picked);
}

// The follow-up is run once for each player, each as its own actor (the host visits them in turn order).
function forEachPlayer(run, task, op, kit) {
  const { host } = run;
  // HALT: the host runs the follow-up for every player, so the interpreter must not run it again for this actor.
  host.forEachPlayer(run, [].concat(op.then ?? [])); return HALT;
}

function moveDiscardTopOrEventCard(run, task, op, kit) {
  const { host } = run;
  const { from, to } = op.options;
  const card = from === "discardTop" ? host.cards(run.actorId, "discard").at(-1) : host.cards(run.actorId, "discard").find((entry) => entry.instanceId === (run.ctx.eventCard?.instanceId ?? run.ctx.eventCardId));
  if (!card) return HALT;
  host.moveCard(run, run.actorId, card.instanceId, "discard", to);
}

/** In order: the first rule whose test matches performs the choice. */
export const COST_AND_SCENE_CHOICES = [
  { when: (op) => op.options?.handler === "paperfu.optionalCostedUse" || op.options?.resolver === "v3.optionalCostedUse" || op.options?.kind === "optionalGearUse", perform: optionalCostedUse },
  { when: (op) => op.options?.kind === "restrictActions", perform: restrictActions },
  { when: (op) => op.options?.kind === "registerFiniteEffect", perform: registerFiniteEffect },
  { when: (op) => op.options?.kind === "atomicCost" && op.options.costs.every((cost) => cost.action === "discard"), perform: atomicDiscardCost },
  { when: (op) => op.options?.kind === "atomicCost", perform: atomicTempoCost },
  { when: (op) => op.options?.kind === "modes", perform: modes },
  { when: (op) => op.options?.kind === "selectCards", perform: selectCardsOp },
  { when: (op) => op.options?.kind === "sceneCount", perform: sceneCount },
  { when: (op) => op.options?.kind === "sceneChange", perform: sceneChange },
  { when: (op, kit) => kit.SCENE_CHOICES[op.options?.kind], perform: sceneChoice },
  { when: (op) => op.options?.operation === "revealFromHand", perform: revealFromHand },
  { when: (op) => op.options?.kind === "forEachPlayer", perform: forEachPlayer },
  { when: (op) => op.options?.operation === "moveCards", perform: moveDiscardTopOrEventCard },
];
