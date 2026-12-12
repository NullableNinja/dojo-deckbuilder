// Card trials: proof that one card works in real matches, for every card of an edition.
//
// A trial plays whole seeded matches on the real engine with the card under test stacked in seat 0's hand and on top
// of its deck. Seat 0 plays a "trial" policy: whenever a legal action or answer uses the card under test, it takes
// it (play it, equip it, block with it, use it); otherwise it plays like the Master bot. Seat 1 is the Master bot.
// After every decision the engine's invariants are checked. A card passes when it was played in at least one of the
// seeded matches and every match finished legally: no exception, no broken invariant, no stuck decision.
//
// Framework-free and deterministic (the engine's seeded RNG), so `node scripts/measure/card-trials.mjs` and the test suite
// report the same thing every time. No rules live here: the engine decides what is legal and what each card does.
import { difficultyPolicy } from "./bots/difficulty.mjs";
import { executedOps, operationKey } from "./effects/effect-program.mjs";

const STEP_BUDGET = 4000;
const COPIES_IN_HAND = 4;
const COPIES_ON_DECK = 4;
export const TRIAL_SEEDS = [3, 11, 29];
/** More seeded matches for a card whose circumstances did not come up in the standard ones, tried in order until it is played. */
// A card whose circumstances are rare (a Combo that needs a Knee or Elbow Attack bought from the Market) can go dozens of
// matches without them; the list stops at the first match that plays it, so cards that come up early cost nothing extra.
const RESERVE_SEEDS = [8, 13, 16, 19, 23, 31, ...Array.from({ length: 30 }, (_, index) => 41 + index)];

const usesCard = (catalogId) => (id) => typeof id === "string" && (id === catalogId || id.startsWith(`${catalogId}#`) || id.includes(`${catalogId}#`));

/**
 * A policy for seat 0 that always takes a legal decision involving the card under test. When the card itself asks a
 * question with several answers (a mode, an option, "Use it?"), the answers rotate from one question to the next, so
 * the trials try every branch the card prints rather than only its first; the rotation is a counter, so it is seeded.
 */
function trialPolicy(catalogId, fallback, start = 0) {
  const mine = usesCard(catalogId);
  let turn = start;
  return {
    chooseAction(game, legal) {
      return legal.find((action) => mine(action.cardId) || mine(action.choice?.optionId)) ?? fallback.chooseAction(game, legal);
    },
    chooseChoice(game, pending) {
      const asksAboutCard = pending.continuation?.catalogId === catalogId || mine(pending.cardId) || mine(pending.itemId);
      const answers = (pending.options ?? []).filter((entry) => !String(entry.id).includes("#") && entry.id !== "done");
      if (asksAboutCard && ["sp-program", "sp-precommit", "sp-declare-use"].includes(pending.kind) && answers.length > 1) return { optionId: answers[turn++ % answers.length].id };
      const option = pending.options?.find((entry) => mine(entry.id) || mine(entry.cardId) || mine(String(entry.label ?? "")));
      return option ? { optionId: option.id } : fallback.chooseChoice(game, pending);
    },
  };
}

/** One decision by `policy` for the seat the game waits on; tries the other options if the engine refuses. */
function decide(game, policy) {
  const pending = game.pendingChoice;
  if (pending) {
    const preferred = policy.chooseChoice(game, pending)?.optionId;
    const ordered = [preferred, ...pending.options.map((option) => option.id).filter((id) => id !== preferred)].filter((id) => id !== undefined);
    for (const optionId of ordered) if (game.resolveChoice({ optionId })) return { kind: "choice", playerId: pending.playerId, optionId };
    return null;
  }
  const seat = game.activePlayer;
  const legal = game.getLegalActions(seat);
  if (!legal.length) return null;
  const preferred = policy.chooseAction(game, legal);
  for (const action of [preferred, ...legal.filter((entry) => entry !== preferred)]) if (action && game.applyAction(action)) return { kind: "action", action };
  return null;
}

/** A Location under test is the current scene, with copies on top of the Location deck for the rounds that follow. */
const SCENE_COPIES = 8;
function stage(game, card) {
  for (let copy = 0; copy < SCENE_COPIES; copy += 1) game.locationDeck.push(game.cardInstance(card));
  game.revealLocation();
}

/** Stack copies of the card for seat 0: some in hand, some on top of the deck (a Location is staged as the scene, and a
 * Learned Combo takes seat 0's Combo slot). */
function stack(game, card) {
  if (card.cardType === "Location") { stage(game, card); const combo = sceneCombo(game, game.program?.(card)); if (combo) game.slotLearnedCombo(0, combo); return; }
  if (card.subtype === "Learned Combo") { game.slotLearnedCombo(0, card); refillMomentum(game, card); return; }
  const player = game.players[0];
  for (let copy = 0; copy < COPIES_IN_HAND; copy += 1) player.hand.push(game.cardInstance(card));
  // The engine draws from the end of the deck array: that end is the top.
  for (let copy = 0; copy < COPIES_ON_DECK; copy += 1) player.deck.push(game.cardInstance(card));
}

/** A Learned Combo under test is always affordable: seat 0's Momentum is topped up to its printed cost. */
function refillMomentum(game, card) {
  const seat = game.players[0];
  const missing = Number(card.stats?.Momentum ?? 0) - game.momentum(seat);
  if (missing > 0) game.gainMomentum(seat, missing, "trial");
}

/**
 * A Combo (or a Location) that readies an exhausted item needs one exhausted, which only a few cards do (an Armor paid
 * for a scene, another Combo). Like a Location staged as the scene, its trial stages that state: at the start of seat
 * 0's Yell, its first equipped item of the type the card reads is exhausted, as if it had been used earlier this Yell.
 */
const exhaustedItemReads = (program) => programOperations(program).filter((op) => op.options?.exhausted === true);
function stageExhaustedItem(game, staged, reads) {
  const seat = game.players[0];
  const key = `${game.round}:${game.turns}`;
  const item = seat.equipment.find((card) => reads.some((op) => !op.options.type || card.subtype === op.options.type || card.designType === op.options.type));
  if (game.phase !== "Yell" || game.activePlayer !== 0 || game.pendingChoice || staged.has(key) || !item || seat.exhaustedEquipment.length) return;
  staged.add(key);
  game.setEquipmentReady(seat, item, false);
}

/**
 * A Learned Combo whose choices need a rare state stages it the same way, once in each of seat 0's Yells: the opposing
 * fighter gets the statuses its target must have (Inkfire's Ink Blot and Scorch), seat 0 equips an item of the type
 * it chooses from its own Equipment when it has none (a Weapon to discard), and the hand gets an Attack with the tag its
 * Attack must carry when it holds none (an Improvised Attack). Each staged card is a dealt card of the edition.
 */
function stageComboNeeds(game, staged, program, combo) {
  const seat = game.players[0];
  const reversal = programOperations(program).find((op) => op.options?.operation === "playPhysicalAttack" && op.options.mode === "normalReversal")?.options;
  stageBlockingDefense(game, staged, combo?.comboWindow?.defenseTag ?? reversal?.requiresEnablingDefenseTag, reversal?.filter?.actualTag);
  stageAscendPurchase(game, staged, program);
  const key = `needs:${game.round}:${game.turns}`;
  if (game.phase !== "Yell" || game.activePlayer !== 0 || game.pendingChoice || staged.has(key)) return;
  staged.add(key);
  const opponent = game.opponentOf(seat);
  const playedTag = programOperations(program).find((op) => op.options?.operation === "playPhysicalAttack")?.options.filter?.actualTag ?? null;
  for (const op of programOperations(program)) {
    const options = op.options ?? {};
    if (options.operation === "select" && options.owner === "opponent" && opponent) for (const status of options.filter?.withStatuses ?? []) if (!game.statusStacks(opponent, status)) game.giveStatus(opponent, status, 1);
    const type = options.operation === "select" && options.from === "ownEquipped" ? options.filter?.actualType : null;
    if (type && !seat.equipment.some((card) => isOfType(card, type))) equipDealt(game, seat, (card) => isOfType(card, type));
    // One of the other fighter's equipped cards the Combo names (an Armor protecting Mid, a Gear, a Weapon).
    const theirs = options.operation === "select" && options.from === "equipped" ? options.filter : null;
    const fits = (card) => isOfType(card, theirs.actualType) && (!theirs.protectsZone || game.armorZones?.(card).includes(theirs.protectsZone));
    if (theirs && opponent && !opponent.equipment.some(fits)) equipDealt(game, opponent, fits);
    const tag = options.operation === "playPhysicalAttack" ? options.filter?.actualTag : null;
    if (tag && !seat.hand.some((card) => card.tags?.includes(tag))) addDealt(game, seat, (card) => card.subtype === "Attack" && card.tags?.includes(tag));
    // Hand cards the Combo chooses by tag ("2 other Hand Attacks"): enough of them, none of which is the kind of Attack
    // the Combo then plays (that one is dealt above).
    if (options.operation === "select" && options.from === "hand" && options.filter?.actualTag) {
      const wanted = (card) => card.subtype === "Attack" && card.tags?.includes(options.filter.actualTag) && !(playedTag && card.tags?.includes(playedTag));
      while (seat.hand.filter(wanted).length < options.min && addDealt(game, seat, wanted));
    }
  }
}
const isOfType = (card, type) => card.subtype === type || card.designType === type;
const dealtCard = (game, test) => game.data.cards.find((card) => card.edition === "second-printing" && test(card));
function addDealt(game, seat, test) { const card = dealtCard(game, test); if (card) seat.hand.push(game.cardInstance(card)); return Boolean(card); }
function equipDealt(game, seat, test) {
  const item = dealtCard(game, (card) => test(card) && game.handsOccupiedBy(card) <= game.freeHands(seat));
  if (item) { const instance = game.cardInstance(item); seat.equipment.push(instance); seat.played.push(instance); }
}

/** A Combo that chooses a card bought this Ascend ("a Weapon you bought from the ordinary Market this Ascend") needs
 * one: in seat 0's Ascend, a dealt card of that type is in its discard pile, as if bought there this Ascend. */
function stageAscendPurchase(game, staged, program) {
  const select = programOperations(program).find((op) => op.options?.operation === "select" && op.options.filter?.paidOrdinaryMarketPurchaseThisAscend);
  const key = `bought:${game.round}:${game.turns}`;
  if (!select || game.phase !== "Ascend" || game.activePlayer !== 0 || game.pendingChoice || staged.has(key)) return;
  staged.add(key);
  const card = dealtCard(game, (entry) => isOfType(entry, select.options.filter.actualType));
  if (!card) return;
  const seat = game.players[0];
  const instance = game.cardInstance(card);
  seat.discard.push(instance);
  game.recordAscendPurchase(seat, instance);
}

/** A Combo answering a Block by a Defense of one tag (a Dodge) needs that Defense in hand on the opponent's turn: one
 * dealt Defense with the tag for each zone, once in each of the opponent's turns. */
function stageBlockingDefense(game, staged, tag, attackTag = null) {
  const key = `defense:${game.round}:${game.turns}`;
  if (!tag || game.activePlayer === 0 || staged.has(key)) return;
  staged.add(key);
  const seat = game.players[0];
  const defenses = game.data.cards.filter((card) => card.edition === "second-printing" && card.subtype === "Defense" && card.tags?.includes(tag));
  const zones = new Set();
  for (const card of defenses) if (!zones.has(card.zone)) { zones.add(card.zone); seat.hand.push(game.cardInstance(card)); }
  // The Reversal it makes needs an Attack with the tag it prints (a Kick, a Punch) in hand then too.
  if (attackTag && !seat.hand.some((card) => card.tags?.includes(attackTag))) addDealt(game, seat, (card) => card.subtype === "Attack" && card.tags?.includes(attackTag));
}

/**
 * A Location that answers an event only a few cards cause stages that cause, the same way: a completed Learned Combo
 * (comboComplete), an Equipment exhaust cost (equipmentExhaust) or a Learned Combo's own Attack needs a Learned Combo in
 * seat 0's slot, with its Momentum kept topped up; for an exhaust cost, the first Combo that runs and pays one; for a
 * Combo's Attack, the first that plays one (with what that Attack needs staged, as for a Combo's own trial). Null for
 * any other Location.
 */
const answersEvent = (program, event) => programOperations(program).some((op) => (op.conditions ?? []).some((condition) => condition.kind === "locationEvent" && condition.value === event));
const readsComboAttack = (program) => programOperations(program).some((op) => (op.conditions ?? []).some((condition) => condition.kind === "legalLearnedComboFinishingAttackAnnounced"));
const playsAttack = (program) => programOperations(program).some((op) => op.options?.operation === "playPhysicalAttack" && op.options.mode === "play");
function sceneCombo(game, program) {
  const exhausts = answersEvent(program, "equipmentExhaust");
  const attacks = readsComboAttack(program);
  if (!exhausts && !attacks && !answersEvent(program, "comboComplete")) return null;
  const combos = game.data.cards.filter((card) => card.subtype === "Learned Combo" && game.program?.(card));
  return combos.find((card) => (!exhausts || programOperations(game.program(card)).some((op) => op.options?.operation === "exhaustChosenEquipmentAsCost")) && (!attacks || playsAttack(game.program(card)))) ?? null;
}

/**
 * A Location that reads "a Flow Attack" (Flow at play) needs one, which only a few cards give (a Combo's "your next
 * Attack this Yell gains Flow"). Its trial stages that the same way: once in each of seat 0's Yells, its next Attack
 * gains Flow, as if such a card had been played earlier this Yell.
 */
const readsFlowAtPlay = (program) => programOperations(program).some((op) => (op.conditions ?? []).some((condition) => condition.kind === "attackHasFlowAtPlay"));
function stageFlowAttack(game, staged) {
  const key = `flow:${game.round}:${game.turns}`;
  if (game.phase !== "Yell" || game.activePlayer !== 0 || game.pendingChoice || staged.has(key)) return;
  staged.add(key);
  game.players[0].nextAttackFlow = true;
}

/** The staged Location acted on an event during the last decision (engine event "scene-effect"). */
const sceneActed = (game, since, card) => game.events.slice(since).some((event) => event.type === "scene-effect" && event.location === card.catalogId);

/** One seeded match with the card stacked for seat 0. */
function trialMatch(createGame, card, seed) {
  const game = createGame(seed);
  stack(game, card);
  const policies = [trialPolicy(card.catalogId, difficultyPolicy("master"), seed), difficultyPolicy("master")];
  const mine = usesCard(card.catalogId);
  const result = { seed, plays: 0, steps: 0, finished: false, error: null, invariant: null, stuck: null };
  const combo = card.subtype === "Learned Combo" ? card : card.cardType === "Location" ? sceneCombo(game, game.program?.(card)) : null;
  const reads = card.subtype === "Learned Combo" || card.cardType === "Location" ? exhaustedItemReads(game.program?.(card)) : [];
  const flow = card.cardType === "Location" && readsFlowAtPlay(game.program?.(card));
  const staged = new Set();
  try {
    for (; result.steps < STEP_BUDGET && game.winner === null; result.steps += 1) {
      game.advanceAutomaticEvents();
      if (game.winner !== null) break;
      const seat = game.pendingChoice ? game.pendingChoice.playerId : game.activePlayer;
      // A question the card's own program asks (a Location's "pay to ..." after a purchase) is a use of the card.
      const asked = game.pendingChoice?.continuation?.catalogId === card.catalogId;
      const eventsBefore = game.events.length;
      if (combo) refillMomentum(game, combo);
      if (reads.length) stageExhaustedItem(game, staged, reads);
      if (flow) stageFlowAttack(game, staged);
      if (card.subtype === "Learned Combo") stageComboNeeds(game, staged, game.program(card), card);
      else if (combo && readsComboAttack(game.program?.(card))) stageComboNeeds(game, staged, game.program(combo), combo);
      const decision = decide(game, policies[seat] ?? policies[1]);
      if (!decision) { result.stuck = game.pendingChoice ? `choice ${game.pendingChoice.kind}` : `no accepted action in ${game.phase}`; break; }
      if (seat === 0 && (mine(decision.action?.cardId) || mine(decision.optionId) || (asked && card.cardType === "Location"))) result.plays += 1;
      // A Location belongs to no one: any player's event it acted on is a use of it ("+1 Attack Power here").
      else if (card.cardType === "Location" && sceneActed(game, eventsBefore, card)) result.plays += 1;
      const failures = game.checkInvariants();
      if (failures.length) { result.invariant = failures[0]; break; }
    }
    result.finished = game.winner !== null;
  } catch (error) {
    result.error = String(error?.stack ?? error).split("\n").slice(0, 3).join(" | ");
  }
  return result;
}

/** Every printed operation of a program, nested ones included (branches, choice options, modes, costs). */
function programOperations(program) {
  const found = [];
  const visit = (op) => {
    if (!op || typeof op !== "object") return;
    found.push(op);
    for (const child of [].concat(op.then ?? [], op.else ?? [])) if (op.options?.kind !== "registerFiniteEffect") visit(child);
    const options = op.options;
    if (Array.isArray(options)) for (const option of options) for (const child of [...(option.costs ?? []), ...(option.effects ?? [])]) visit(child);
    else if (options && typeof options === "object") {
      for (const child of [...(options.costs ?? []), ...(options.modes ?? []).flatMap((mode) => [].concat(mode.then ?? mode.effects ?? []))]) visit(child);
      if (Array.isArray(options.options)) for (const option of options.options) for (const child of [...(option.costs ?? []), ...(option.effects ?? [])]) visit(child);
    }
  };
  for (const op of program ?? []) visit(op);
  return found;
}

/** Every seeded match for one card, and its verdict. */
export function trialCard(createGame, card, seeds = TRIAL_SEEDS, program = null) {
  const matches = seeds.map((seed) => trialMatch(createGame, card, seed));
  // A card that needs circumstances gets more matches (the standard seeds only), each of which must also finish legally.
  if (seeds === TRIAL_SEEDS) for (const seed of RESERVE_SEEDS) {
    if (matches.some((match) => match.plays > 0 || match.error || match.invariant || match.stuck || !match.finished)) break;
    matches.push(trialMatch(createGame, card, seed));
  }
  const problem = matches.find((match) => match.error || match.invariant || match.stuck);
  const unfinished = matches.find((match) => !match.finished);
  // Some cards need circumstances (an Attack and a Consumable earlier this Yell, a wound to heal), so a card passes when
  // it was played in at least one match and every match finished legally; the plays per match stay in the report.
  const played = matches.filter((match) => match.plays > 0).length;
  const verdict = problem || unfinished ? "fail" : played ? "pass" : "never played";
  const reason = problem ? (problem.error ?? problem.invariant ?? `stuck: ${problem.stuck}`) : unfinished ? `match ${unfinished.seed} did not finish in ${STEP_BUDGET} decisions` : played < matches.length ? `its conditions came up in ${played} of ${matches.length} matches` : "";
  // The audit: printed operations that never happened in any match (a branch that never came up, or one that never fires).
  const unexercised = program ? programOperations(program).filter((op) => !executedOps.has(operationKey(card.catalogId, op))).map((op) => `${op.trigger ?? "·"} ${op.action}${op.status ? ` ${op.status}` : ""}`) : [];
  return { catalogId: card.catalogId, name: card.name, type: card.designType ?? card.subtype, verdict, reason, plays: matches.map((match) => match.plays), ...(unexercised.length ? { unexercised } : {}) };
}
