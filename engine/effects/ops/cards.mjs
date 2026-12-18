// Cards: the source, the hand, Junk and the top of the deck.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function exhaustSource(run, task, op, kit) {
  const { host } = run;
  if (!host.exhaustSource(run)) return HALT;
}

function destroySource(run, task, op, kit) {
  const { host } = run;
  host.destroySource(run);
}

function discardOrBottomDeck(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { ACTING_TARGET_CONTROLLER, actedByThem, after, ask, cardRequest, handCandidates, remember, targetId } = kit;
  if (op.action === "discard" && op.target === "source") { host.discardSource(run); return; }
  // "The target's controller discards": the struck fighter's controller pays from their own hand, as themselves.
  if (op.options?.owner === ACTING_TARGET_CONTROLLER) { host.actAsFighter(run, targetId(run, "opponent"), [actedByThem(op, "owner")]); return; }
  // A move from a host zone: what follows needs the card to have moved.
  if (op.options?.sourceZone !== undefined) { if (!host.moveHostCard?.(run, op.options)) return HALT; after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child }))); return; }
  const candidates = handCandidates(run, op);
  // The entire remaining hand: every card, and only when there are at least the printed minimum.
  if (op.options?.entireHand) {
    if (candidates.length < op.options.minimum) return HALT;
    host.discard(run.actorId, candidates.map((card) => card.instanceId));
    after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
    return;
  }
  const count = Math.min(amount, candidates.length);
  // An optional cost ("you may ... If you do") is asked with "none" allowed; its follow-up waits on it being paid.
  const optional = op.options?.optional === true || op.options?.failure === "skipBranch";
  if (!count) return HALT;
  const request = { ...cardRequest(run, op, candidates, count, op.action === "discard" ? `Discard ${count}` : `Put ${count} on the bottom of your deck`), ...(optional ? { min: 0 } : {}) };
  const chosen = count === candidates.length && !op.options?.controllerChooses && !optional ? candidates.map((card) => card.instanceId) : ask(run, task, request);
  if (chosen === PENDING) return PENDING;
  const picked = [].concat(chosen).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, count);
  if (!picked.length) return HALT;
  // "rememberAs": the cards paid, kept by name for what the card reads next ("if a discarded card was Junk").
  if (op.options?.rememberAs) remember(run, op.options.rememberAs, candidates.filter((card) => picked.includes(card.instanceId)));
  if (op.action === "discard") host.discard(run.actorId, picked); else host.bottomDeck(run.actorId, picked);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function destroyJunk(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { after, ask, junkCandidates } = kit;
  const junk = junkCandidates(run, op);
  if (!junk.length) return HALT;
  // From one pile the Junk is the same card either way; from hand or discard, the player picks which.
  const count = Math.min(amount, junk.length);
  const piles = new Set(junk.map((card) => host.cards(run.actorId, "hand").includes(card) ? "hand" : "discard"));
  const optional = op.options?.optional === true || op.options?.failure === "skipBranch";
  const chosen = optional ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `You may destroy ${count} Junk`, min: 0, max: count, cards: junk.map((card) => card.instanceId) })
    : piles.size > 1 ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Destroy ${count} Junk`, min: count, max: count, cards: junk.map((card) => card.instanceId) }) : junk.slice(0, count).map((card) => card.instanceId);
  if (chosen === PENDING) return PENDING;
  const picked = [].concat(chosen).filter((id) => junk.some((card) => card.instanceId === id)).slice(0, count);
  if (!picked.length) return HALT;
  host.destroyJunk(run.actorId, picked);
  after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
}

function inspect(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { actualCardType, after, ask, cardResolverStep, distinctPicks, isCardResolver, matchesFilter, remainderOf, searchTopAsInspect } = kit;
  // The plain inspect queued in its place carries this op's follow-up and limit, so HALT keeps them from running twice.
  if (op.options?.resolver === "searchTop") { after([{ t: "op", op: searchTopAsInspect(op), checked: true }]); return HALT; }
  if (isCardResolver(op)) {
    const moved = cardResolverStep(run, task, op);
    if (moved === PENDING) return PENDING;
    if (!moved) return HALT; // declined or nothing to take: the allowance is not used
    return;
  }
  const options = op.options ?? {};
  if (!task.looked) { task.looked = host.lookAtTop(run.actorId, amount); }
  const seen = task.looked;
  if (options.chooseTop) {
    if (!seen.length) return;
    // chooseTop 1 is "Put 1 back on top and the rest on the bottom" (exactly one); { min: 0, max: 1 } is "Return up to
    // 1 to the top".
    const keep = options.chooseTop === 1 ? { min: 1, max: 1 } : options.chooseTop;
    const top = seen.length === 1 && keep.min === 1 ? [seen[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: keep.min ? "Put 1 back on top (the rest go to the bottom)" : "You may put 1 back on top (the rest go to the bottom)", min: keep.min, max: keep.max, cards: seen.map((card) => card.instanceId) });
    if (top === PENDING) return PENDING;
    host.settleLook(run.actorId, seen.map((card) => card.instanceId), [], { destination: "splitTopBottom", top: [].concat(top).slice(0, 1) });
    return;
  }
  const choose = options.choose;
  const eligible = choose ? seen.filter((card) => matchesFilter(card, choose.filter)) : [];
  // The pick is asked once; a resumed run that already made it (a later question is pending) keeps it.
  if (!task.taken) {
    let picked = [];
    if (eligible.length && choose.max > 0) {
      // Taking into hand is the benefit, so an answer that cannot wait (mid-strike) takes as many as allowed.
      const groups = choose.distinctBy ? Object.fromEntries(eligible.map((card) => [card.instanceId, actualCardType(card)])) : null;
      const most = groups ? new Set(Object.values(groups)).size : eligible.length;
      const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: groups ? `Take up to ${choose.max}, each of a different card type` : `Take up to ${choose.max}`, min: Math.min(options.chooseExactlyOneIfAvailable ? 1 : choose.min ?? 0, most), max: Math.min(choose.max, most), cards: eligible.map((card) => card.instanceId), prefer: "max", ...(groups ? { groups } : {}) });
      if (answer === PENDING) return PENDING;
      picked = distinctPicks([].concat(answer).filter((id) => eligible.some((card) => card.instanceId === id)), groups).slice(0, choose.max);
    }
    task.taken = picked;
  }
  const taken = task.taken;
  const remainder = remainderOf(options.remainder);
  if (remainder.destination !== "splitTopBottom") { host.settleLook(run.actorId, seen.map((card) => card.instanceId), taken, remainder.destination); return; }
  // Split: the controller keeps any of the rest on top; the others go to the bottom (each pile in the order seen).
  const rest = seen.filter((card) => !taken.includes(card.instanceId));
  const top = rest.length ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Keep on top of your deck (the rest go to the bottom)", min: 0, max: rest.length, cards: rest.map((card) => card.instanceId) }) : [];
  if (top === PENDING) return PENDING;
  host.settleLook(run.actorId, seen.map((card) => card.instanceId), taken, { destination: "splitTopBottom", top: [].concat(top) });
}

export const CARDS_OPS = { exhaustSource, destroySource, discard: discardOrBottomDeck, bottomDeck: discardOrBottomDeck, destroyJunk, inspect };
