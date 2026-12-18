/**
 * Boss fights on the Second Printing (docs/second-printing-bosses-plan.md, steps 1 and 2): the shared Boss seat
 * (engine/bosses/boss-seat.mjs) on the Second Printing engine, playing any Boss described by data.
 *
 *   - Stage numbers come from the planned stage's Stage card program (procedure retainedCoreBossStage). The ladder in
 *     definition.modes["dojo-drama"].boss gives the order, the Stage Fit word and the Stage card; where it also states a
 *     number, the Stage card must print the same, or the game refuses to start.
 *   - A revealed Boss Technique runs its own program with the Boss as actor and the Attack's planned target as
 *     "opponent" (its "continue revealing", resumeScenarioArsenalReveal, is the host's reveal loop going on).
 *   - Boss Guard is the face-up Boss Defense's coreBossGuardDamageReduction: a reduction budget for the next Attack in
 *     its zone, shared by that Attack's strikes, taken after the Attack/Defense comparison, strike bonuses and caps and
 *     before Barrier, and spent once that whole Attack resolves (decision 52, DDB-RUL-117).
 *   - The Boss's ongoing sources are its Profile and its Boss Guard (the face-up one, plus the one an event is about: the
 *     Guard an Attack spent, the Guard a new one replaced). Each joins the Boss's own strikes (passive,
 *     onAttackDeclared), and hears every other Attack declared (onAttackDeclared), every strike resolved (onHit or
 *     onBlock, then afterResolve) and the seat's other events (afterResolve), with the Boss as actor and the event's
 *     other fighter recorded as its target.
 *   - Boss conditions (engine/bosses/boss-conditions.mjs) are answered from the seat (BOSS_FACTS) and Boss procedures
 *     (engine/bosses/boss-procedures.mjs) are performed by it (PERFORMED); lasting changes go to the marker ledger
 *     (engine/bosses/boss-marks.mjs): the next Boss Attack's Power or Piercing, every Boss Attack's Power, the Boss's DEF, a
 *     player's next Attack against the Boss, a player's flag.
 *   - Boss Attacks go through the normal Second Printing strike pipeline (statuses, Barrier, Laminate, Reversals,
 *     Reaction Items, Locations).
 * The Boss never gains Momentum, is never offered a Learned Combo and is not watched for Breakthroughs. Statuses can
 * land on it (decision 241): the end of each Boss Turn is its end-of-turn step (statuses expire there as at a Hide),
 * Paper Cut costs it HP for each Boss Attack declared, Denied does nothing (it gains no Focus), and Stapled costs its
 * next Attack 1 Power unless that Attack is declared in the recorded zone.
 * Nothing here branches on a Boss's or a card's name or ID.
 */
import { SecondPrintingGame } from "../game.mjs";
import { BOSS_EVENTS, stageFits, withBossSeat } from "./boss-seat.mjs";
import { validateEncounter } from "./boss-encounter.mjs";
import { guardFromProgram, stageFromProgram } from "./boss-procedures.mjs";
import { BOSS_CONDITIONS } from "./boss-conditions.mjs";
import { MARK, marksOf, markTotal, placeMark, takeMarks } from "./boss-marks.mjs";
import { beginTurn, createStatusLedger, hideExpiry, stapledZone } from "../effects/status-service.mjs";
import { actualCardType, runTrigger } from "../effects/effect-program.mjs";
import { plainProgram } from "../effects/effect-compositions.mjs";

const BOSS_MODE = "dojo-drama";
/** The event the Boss's sources hear an Attack declared in (the seat's own events are BOSS_EVENTS). */
const STRIKE_DECLARED = "strikeDeclared";
/** Source triggers that join the Boss's own strike, in that strike's context. */
const OWN_STRIKE_TRIGGERS = new Set(["passive", "onAttackDeclared"]);
/** What the strike's context collects from a source that joins it. */
const STRIKE_TOTALS = ["attackPowerModifier", "piercing"];
const KATA = "Kata";
/** The flag a "large Market payment" condition reads (flagEventPlayerUntilHonor names it). */
const LARGE_MARKET_PAYMENT = "largeMarketPayment";

/** The Boss ladder the rules define (definition.modes["dojo-drama"].boss), or null. */
const bossLadder = (data) => data.definition.modes?.find((mode) => mode.id === BOSS_MODE)?.boss ?? null;
const programOf = (data, card) => card ? plainProgram(data.secondPrinting.programs.get(card.catalogId) ?? null) : null;

/** A stage's numbers from its Stage card, or null when that card is not dealt (its program does not run). */
function stageCardRules(data, stage) {
  const card = data.byId.get(stage.stageCard);
  return card?.subtype === "Boss Stage" ? stageFromProgram(programOf(data, card)) : null;
}

/** The numbers a ladder stage states, in the host's terms (a stage may state none: its Stage card decides). */
function statedNumbers(stage) {
  const stated = {};
  for (const key of ["hp", "coopHp", "attackBonus", "attacksPerTurn", "coopAttacksPerTurn"]) if (stage[key] !== undefined) stated[key] = stage[key];
  if (stage.enrage !== undefined) stated.enrage = stage.enrage?.solo ? { hpAtMost: stage.enrage.hpAtMost, attacksPerTurn: stage.enrage.attacksPerTurn } : null;
  return stated;
}

/** Where a stage's Stage card and the ladder's stated numbers disagree. */
function stageDisagreements(stage, rules) {
  return Object.entries(statedNumbers(stage)).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(rules[key]))
    .map(([key, value]) => `${stage.title}: the ladder says ${key} ${JSON.stringify(value)}, its Stage card ${stage.stageCard} prints ${JSON.stringify(rules[key])}`);
}

/** Why one planned stage cannot be played from its Stage card. */
function stageReasons(data, stage) {
  const rules = stageCardRules(data, stage);
  if (!rules) return [`${stage.title}: its Stage card ${stage.stageCard} does not run`];
  return stageDisagreements(stage, rules);
}

/**
 * Why a Second Printing Boss fight cannot be dealt yet (empty when it can): a planned stage without a running Stage
 * card (or one that disagrees with the ladder), a ladder stage no running Profile fits (the seeded draw covers every
 * stage, whatever the plan), or a shared Arsenal that is not the ladder's size. Pure: it reads the dealt data only.
 */
export function bossReadiness(data, stagePlan = null) {
  const ladder = bossLadder(data);
  if (!ladder) return ["the rules define no Boss ladder"];
  const planned = Array.isArray(stagePlan) ? ladder.stages.filter((stage) => stagePlan.includes(stage.id)) : ladder.stages;
  const profiles = data.cards.filter((card) => card.subtype === "Boss Profile" && !card.bossRevision);
  const arsenal = data.cards.filter((card) => ladder.arsenal.subtypes.includes(card.subtype) && !card.bossRevision);
  return [
    ...planned.flatMap((stage) => stageReasons(data, stage)),
    ...ladder.stages.filter((stage) => !profiles.some((card) => stageFits(card, stage))).map((stage) => `${stage.title}: no Boss Profile that runs fits this stage`),
    ...(arsenal.length === ladder.arsenal.size ? [] : [`Boss Arsenal cards that run: ${arsenal.length}, the ladder needs exactly ${ladder.arsenal.size}`]),
  ];
}

/** The ladder stages a fight plans (its stage ids, in ladder order), or the reason it names a stage the ladder lacks. */
function plannedStages(ladder, stageIds) {
  if (!Array.isArray(stageIds)) return { stages: ladder.stages };
  const unknown = stageIds.filter((id) => !ladder.stages.some((stage) => stage.id === id));
  if (unknown.length) return { reason: `stage ${unknown.join(", ")} is not on the Boss ladder` };
  return { stages: ladder.stages.filter((stage) => stageIds.includes(stage.id)) };
}

/** Why one planned Profile cannot be seated on its stage in this data (null when it can). */
function plannedProfileReason(data, profileId, stage) {
  const stageName = stage?.title ?? "a stage the fight does not plan";
  const card = data.byId.get(profileId);
  if (card?.subtype !== "Boss Profile") return `Boss Profile ${profileId} is not dealt (planned for ${stageName})`;
  return stage && stageFits(card, stage) ? null : `Boss Profile ${profileId} does not fit ${stageName}`;
}

/**
 * Why a Boss fight that content plans by catalog ID (a Story Mode elite, a Case File: `{ name, bossProfiles, stages?,
 * encounters? }`) cannot be dealt on this data, each reason prefixed with the fight's name (empty when it can). The
 * checks the Boss seat makes when it starts the fight, read from the data alone, so a fight that cannot be dealt is
 * caught before a player opens it.
 */
export function plannedFightReasons(data, fight) {
  const ladder = bossLadder(data);
  if (!ladder) return [`${fight.name}: the rules define no Boss ladder`];
  const { stages, reason } = plannedStages(ladder, fight.stages);
  if (reason) return [`${fight.name}: ${reason}`];
  const profileReasons = (fight.bossProfiles ?? []).map((id, index) => plannedProfileReason(data, id, stages[index])).filter(Boolean);
  const encounterReasons = (fight.encounters ?? []).filter(Boolean).flatMap((encounter) => validateEncounter(encounter, data.byId).map((error) => `encounter ${encounter.id}: ${error}`));
  return [...profileReasons, ...encounterReasons].map((why) => `${fight.name}: ${why}`);
}

/** The triggers an event of the Boss seat answers. */
function eventTriggers(type, event) {
  if (type === BOSS_EVENTS.strikeResolved) return [event.result.damage > 0 ? "onHit" : "onBlock", "afterResolve"];
  // A Block is one kind of resolved strike, heard there.
  if (type === BOSS_EVENTS.bossAttackBlocked) return [];
  return ["afterResolve"];
}

const heard = (run) => run.ctx.heard ?? {};
const isKata = (card) => Boolean(card) && actualCardType(card) === KATA;
/** Which side a seat is on: "boss" or "player" (null when the event has no controller). */
const sideOf = (game, seatId) => seatId === undefined ? null : game.players[seatId]?.isBoss ? "boss" : "player";
const sum = (marks) => marks.reduce((total, mark) => total + mark.amount, 0);

/** The value of each Boss condition (engine/bosses/boss-conditions.mjs), read from the seat, the event its sources hear and the
 * condition as printed. */
const BOSS_FACTS = {
  hasFaceUpBossGuard: (game) => Boolean(game.boss.guardCard),
  faceUpBossGuardZone: (game) => game.guardRule(game.boss.guardCard)?.zone ?? null,
  previousBossAttackDeclaredZoneThisBossTurn: (game) => game.bossTurn?.zones?.at(-1) ?? null,
  soloFinalBossEnragedAtReveal: (game) => !game.coop && game.stageIndex === game.stages.length - 1 && game.isEnraged(),
  sourceIsFaceUpBossGuard: (game, run) => game.boss.guardCard?.instanceId === run.sourceId,
  sourceIsMatchingBossGuardForEventAttack: (game, run) => BOSS_FACTS.sourceIsFaceUpBossGuard(game, run) && BOSS_FACTS.eventTargetIsSourceBoss(game, run) && game.guardRule(game.boss.guardCard)?.zone === heard(run).zone,
  sourceReplacedAsFaceUpBossGuardByNewBossDefense: (game, run) => heard(run).replacedId === run.sourceId,
  eventIsAttackConsumingSourceBossGuard: (game, run) => heard(run).guardId === run.sourceId,
  eventTargetIsSourceBoss: (game, run) => heard(run).defenderId === game.boss.id,
  eventIsBossAttack: (game, run) => heard(run).attackerId === game.boss.id,
  eventIsPlayerAttackAgainstBoss: (game, run) => BOSS_FACTS.eventTargetIsSourceBoss(game, run) && heard(run).attackerId !== undefined && heard(run).attackerId !== game.boss.id,
  eventAttackHasFlow: (game, run) => Boolean(game.attackOnBoss(run)?.flow),
  eventPlayerAttackOrdinalAgainstBossThisRound: (game, run) => game.attackOnBoss(run)?.playerOrdinal ?? 0,
  teamAttackCardOrdinalAgainstBossThisRound: (game, run) => game.attackOnBoss(run)?.teamOrdinal ?? 0,
  declaredZoneMatchesEventPlayerFirstAttack: (game, run) => { const record = game.attackOnBoss(run); return Boolean(record) && record.zone === record.firstZone; },
  eventIsBossGuardReplacement: (game, run) => heard(run).replacedId !== undefined,
  firstBossGuardReplacementThisRound: (game) => game.roundFacts().guardReplacements === 1,
  firstBossAttackBlockThisRound: (game) => game.roundFacts().bossAttacksBlocked === 1,
  eventCardType: (game, run) => run.ctx.eventCard ? actualCardType(run.ctx.eventCard) : null,
  eventControllerSide: (game, run) => sideOf(game, heard(run).controllerId),
  firstKataPlayByEventPlayerThisRound: (game, run) => heard(run).type === BOSS_EVENTS.cardPlayed && isKata(run.ctx.eventCard) && game.roundFacts().kataPlays?.[heard(run).controllerId] === 1,
  eventIsCompletedPlayerMarketPurchase: (game, run) => heard(run).type === BOSS_EVENTS.marketPurchase,
  actualFocusPaidForEventPurchase: (game, run) => heard(run).paid ?? 0,
  targetControllerHasFlag: (game, run, condition) => game.hasFlag(run.bindings?.fighters?.target, condition.flag),
  targetControllerHasLargeMarketPaymentFlag: (game, run) => BOSS_FACTS.targetControllerHasFlag(game, run, { flag: LARGE_MARKET_PAYMENT }),
  // The boss-memo family: only a revision 3 game has a memo and Composure (engine/bosses/boss-v3-game.mjs).
  targetIsBoss: (game, run) => Boolean(game.v3) && run.actorId !== game.boss.id,
  bossMemoShows: (game, run, condition) => game.bossMemoShows?.(condition.what, condition.zone ?? null) ?? false,
  targetFlustered: (game) => game.isFlustered?.() ?? false,
  strikeAimedAtPart: (game, run) => game.strikeAimedAtPart?.(run.ctx.attackCard?.instanceId) ?? false,
};
for (const kind of BOSS_CONDITIONS) if (!BOSS_FACTS[kind]) throw new Error(`The Second Printing Boss host answers no Boss condition ${kind}`);

/** What each Boss host procedure does (engine/bosses/boss-procedures.mjs). The stage, the reveal loop and Boss Guard are the
 * host's own loops already; the rest change the seat or leave a marker. `options` is the procedure as printed. */
const PERFORMED = {
  retainedCoreBossStage: () => {},
  resumeScenarioArsenalReveal: () => {},
  coreBossGuardDamageReduction: () => {},
  discardFaceUpBossGuard: (game) => game.discardBossGuard(),
  armNextBossAttackPower: (game, run, options) => game.placeMark(run, { kind: MARK.nextBossAttackPower, amount: options.amount, expires: options.expires }),
  armNextBossAttackPiercing: (game, run, options) => game.placeMark(run, { kind: MARK.nextBossAttackPiercing, amount: options.amount, expires: options.expires }),
  modifyBossProfileDEF: (game, run, options) => game.placeMark(run, { kind: MARK.bossDefense, amount: options.amount, expires: options.expires }),
  twoSidedInspectionScreen: (game, run, options) => {
    game.placeMark(run, { kind: MARK.bossDefense, amount: options.defDelta, expires: options.expires });
    game.placeMark(run, { kind: MARK.bossAttackPower, amount: options.attackPowerDelta, expires: options.expires });
  },
  returnRouteBossAttackPower: (game, run, options) => { if (run.bindings.hostCardMoved) game.placeMark(run, { kind: MARK.bossAttackPower, amount: options.amount, expires: options.expires }); },
  markEachPlayerNextAttackAgainstBoss: (game, run, options) => {
    for (const player of game.livingHumans()) game.placeMark(run, { kind: MARK.playerNextAttack, playerId: player.id, amount: options.powerDelta, threshold: options.threshold, expires: options.expires });
  },
  removeBarrierFromEachActivePlayerFighter: (game, run, options) => { for (const player of game.livingHumans().filter((fighter) => fighter.hp > 0)) game.takeStatus(player, "Barrier", options.amount); },
  crackBossComposure: (game, run, options) => game.crackComposure?.(options.amount, run.catalogId),
  bossV3Encounter: () => {},
  postponeBossDeadline: (game, run, options) => game.postponeDeadline?.(options.turns),
  flagEventPlayerUntilHonor: (game, run, options) => {
    const playerId = run.ctx.eventSeats?.eventPlayer;
    if (playerId !== undefined) game.placeMark(run, { kind: MARK.playerFlag, playerId, flag: options.flag, amount: 0, expires: options.expires });
  },
};

const SECOND_PRINTING_BOSS_RULES = /* @__PURE__ */ Object.freeze({
  /** The stage's numbers from its Stage card; the game refuses to start on a missing or disagreeing card. */
  stageRules(game, stage) {
    const reasons = stageReasons(game.data, stage);
    if (reasons.length) throw new Error(`Second Printing Boss fight: ${reasons.join("; ")}`);
    return stageCardRules(game.data, stage);
  },
  /** The shared Arsenal: every Boss card of its subtypes, except a later revision's signature cards (`bossRevision`). */
  arsenal(game) { return game.data.cards.filter((card) => game.mode.boss.arsenal.subtypes.includes(card.subtype) && !card.bossRevision).map((card) => game.cardInstance(card)); },
  revealTechnique(game, card, target) { game.programEffects(game.boss, card, "onPlay", { opponent: target, attackCard: null }); },
  guardAgainst(game, card, zone) { return game.armBossGuard(card, zone); },
  profileEvent(game, type, event) { game.sourcesHearEvent(type, event); },
});

export class SecondPrintingBossGame extends withBossSeat(SecondPrintingGame, SECOND_PRINTING_BOSS_RULES) {
  // ---- Seat plumbing ----------------------------------------------------------------------
  /** The status ledger and the mat's status view gain the Boss's seat. */
  seatBoss(boss) {
    super.seatBoss(boss);
    this.sp().ledger.seats[boss.id] ??= createStatusLedger(1).seats[0];
    this.showStatusesOnMat(boss);
  }

  gainMomentum(player, amount, reason) { return player?.isBoss ? 0 : super.gainMomentum(player, amount, reason); }
  noteBreakthroughs(player, currentCard, zone, event) { if (!player?.isBoss) super.noteBreakthroughs(player, currentCard, zone, event); }

  /** The interpreter's host, with the Boss seat's facts, procedures and card moves. */
  host() {
    const game = this;
    const base = super.host();
    return {
      ...base,
      bossFact: (run, kind, condition) => BOSS_FACTS[kind](game, run, condition),
      // A Boss host procedure, else a strike procedure any card may print (the base host's).
      performProcedure: (run, options) => PERFORMED[options.procedure] ? PERFORMED[options.procedure](game, run, options) : base.performProcedure(run, options),
      moveHostCard: (run) => game.moveGuardToArsenalBottom(run),
    };
  }

  // ---- This round's facts and the marker ledger ------------------------------------------
  /** Counts kept for this round: Boss Guard replacements, Boss Attacks Blocked, Attack cards against the Boss, each
   * player's Kata plays. */
  roundFacts() {
    const facts = this.sp().bossRound;
    if (facts?.round === this.round) return facts;
    return this.sp().bossRound = { round: this.round, guardReplacements: 0, bossAttacksBlocked: 0, teamAttacks: 0, playerAttacks: {}, kataPlays: {} };
  }

  /** The clock markers live by: this round, and the Boss Turn in progress (null between Boss Turns). */
  markClock() { return { round: this.round, bossTurn: this.bossTurn ? this.sp().bossTurnSerial ?? 0 : null }; }
  marks() { return this.sp().bossMarks ??= []; }

  /** A Boss card leaves a marker; the same card's marker of the same kind (for the same player) is replaced. */
  placeMark(run, mark) {
    const key = `${run.catalogId}|${mark.kind}|${mark.playerId ?? ""}`;
    this.sp().bossMarks = placeMark(this.marks(), this.markClock(), { ...mark, key });
    this.emit({ type: "boss-mark", card: run.catalogId, kind: mark.kind, amount: mark.amount, player: mark.playerId ?? null, expires: mark.expires });
  }

  takeMarks(kind, playerId) {
    const { taken, marks } = takeMarks(this.marks(), this.markClock(), kind, playerId);
    this.sp().bossMarks = marks;
    return taken;
  }

  /** Does this player carry a flag a Boss card left ("paid at least 5 Focus for one Market purchase this round")? */
  hasFlag(playerId, flag) { return playerId !== undefined && marksOf(this.marks(), this.markClock(), MARK.playerFlag, playerId).some((mark) => mark.flag === flag); }

  /** The Boss's DEF with its markers ("+1 DEF until the next Honor"), never below 0. */
  trainingCharacterDefense(player) {
    const defense = super.trainingCharacterDefense(player);
    return player === this.boss ? Math.max(0, defense + markTotal(this.marks(), this.markClock(), MARK.bossDefense)) : defense;
  }

  /** A Boss Turn is the Boss's turn for its statuses (decision 241): it begins like an Initiate (a Rush Order draw
   * draws nothing), and its end is the Boss's end-of-turn step, where statuses expire as at a Hide. */
  beginBossTurn() {
    this.sp().bossTurnSerial = (this.sp().bossTurnSerial ?? 0) + 1;
    this.bossTurn.zones = [];
    beginTurn(this.sp().ledger, this.boss.id);
    super.beginBossTurn();
  }

  endBossTurn() {
    this.spEmit(hideExpiry(this.sp().ledger, this.statusRules, this.boss.id));
    super.endBossTurn();
  }

  /** Stapled on the Boss (decision 241): it cannot discard, so its next Attack takes the staple, and gets -1 Power
   * unless it is declared in the recorded zone. */
  beginAttack(playerId, card, action = {}) {
    const staple = this.players[playerId] === this.boss && !action.stapleSettled ? stapledZone(this.sp().ledger, playerId) : null;
    if (!staple) return super.beginAttack(playerId, card, action);
    this.takeStatus(this.boss, "Stapled");
    if ((action.zone ?? card?.zone) !== staple) this.addStatus(this.boss, { action: "modifyAttackPower", amount: -1, duration: "nextAttack", sourceId: "Stapled" });
    return super.beginAttack(playerId, card, { ...action, stapleSettled: true });
  }

  // ---- Boss Guard ---------------------------------------------------------------------------
  guardRule(card) { return card ? guardFromProgram(this.program(card)) : null; }

  /** The face-up Boss Guard meets an Attack in its zone: its reduction budget is armed for that Attack. */
  armBossGuard(card, zone) {
    const guard = this.boss.guardCard;
    const rule = this.guardRule(guard);
    if (!rule || rule.zone !== zone) return null;
    this.sp().bossGuard = { attackId: card.instanceId, remaining: rule.reduction, sourceId: guard.catalogId };
    // Which Guard this Attack meets, kept until the Attack has been heard (its riders hear it even once it is spent).
    this.sp().guardInUse = { attackId: card.instanceId, guardId: guard.instanceId };
    return guard;
  }

  reductionBeforeBarrier(defender, card) {
    const budget = this.sp().bossGuard;
    return defender === this.boss && budget && budget.attackId === card?.instanceId ? budget : null;
  }

  /** The matching Attack has resolved: its Guard goes to the Arsenal discard, unless an effect already sent it there. */
  spendGuard(guard) {
    if (this.boss.discard.includes(guard)) { if (this.boss.guardCard === guard) this.boss.guardCard = null; } else super.spendGuard(guard);
    delete this.sp().bossGuard;
  }

  /** "Discard the face-up Boss Guard, if any" (no replacement: nothing is placed). */
  discardBossGuard() {
    const guard = this.boss.guardCard;
    if (!guard) return false;
    this.boss.guardCard = null;
    this.boss.discard.push(guard);
    delete this.sp().bossGuard;
    this.emit({ type: "boss-guard-discarded", card: guard.catalogId });
    return true;
  }

  /** "Put the face-up Boss Guard on the bottom of the Boss Arsenal": the run remembers that it moved. */
  moveGuardToArsenalBottom(run) {
    const guard = this.boss.guardCard;
    if (!guard) return false;
    this.boss.guardCard = null;
    this.boss.deck.unshift(guard); // the deck draws from its end
    delete this.sp().bossGuard;
    run.bindings.hostCardMoved = true;
    this.emit({ type: "boss-guard-returned", card: guard.catalogId });
    return true;
  }

  findBossCard(instanceId) { return [this.boss.guardCard, ...this.boss.discard, ...this.boss.deck].find((card) => card?.instanceId === instanceId) ?? null; }

  /** The Boss also holds its Profile and its face-up Boss Guard. */
  seatHolding(instanceId) {
    const bossOwns = Boolean(instanceId) && (this.boss.character?.instanceId === instanceId || Boolean(this.findBossCard(instanceId)));
    return bossOwns ? this.boss : super.seatHolding(instanceId);
  }

  // ---- The Boss's ongoing sources -------------------------------------------------------------
  /** The Profile, the face-up Boss Guard and any Guard the event is about, once each. */
  ongoingSources(extra = []) {
    const seen = new Set();
    return [this.boss.character, this.boss.guardCard, ...extra].filter((card) => card && !seen.has(card.instanceId) && seen.add(card.instanceId));
  }

  /** One source's program answers one trigger, as the Boss, with the event's other fighter recorded as its target.
   * Returns the context it ran in (what it added to a strike). */
  sourceHears(source, trigger, ctx) {
    const program = this.program(source);
    const ran = { ...ctx, sourceCard: source };
    if (!program?.some((op) => op.trigger === trigger)) return ran;
    const target = ctx.opponent?.id;
    const run = { ...this.runFor(this.boss, source, trigger, ran), bindings: { fighters: target === undefined ? {} : { target } } };
    const outcome = runTrigger(run, program, trigger);
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    return ran;
  }

  /** A seat event (BOSS_EVENTS): the round's counts first, then every source hears it. */
  sourcesHearEvent(type, event) {
    const triggers = eventTriggers(type, event);
    if (!triggers.length) return;
    if (type === BOSS_EVENTS.bossGuardPlaced && event.replaced) this.roundFacts().guardReplacements += 1;
    if (type === BOSS_EVENTS.strikeResolved && event.attacker === this.boss && event.result.damage === 0) this.roundFacts().bossAttacksBlocked += 1;
    if (type === BOSS_EVENTS.cardPlayed && isKata(event.card)) { const plays = this.roundFacts().kataPlays ??= {}; plays[event.player.id] = (plays[event.player.id] ?? 0) + 1; }
    const spent = type === BOSS_EVENTS.strikeResolved ? this.guardSpentBy(event.card) : null;
    const ctx = this.eventContext(type, event, spent);
    const sources = this.ongoingSources([spent, event.replaced]);
    for (const trigger of triggers) for (const source of sources) this.sourceHears(source, trigger, ctx);
    if (type === BOSS_EVENTS.strikeResolved) this.strikeHeard(event);
  }

  /** The Guard this Attack met, if it met one. */
  guardSpentBy(card) {
    const inUse = this.sp().guardInUse;
    return inUse && inUse.attackId === card?.instanceId ? this.findBossCard(inUse.guardId) : null;
  }

  /** After a strike is heard: what was kept for it is let go, and a Boss Attack's zone joins this Boss Turn's. */
  strikeHeard(event) {
    if (this.sp().guardInUse?.attackId === event.card?.instanceId) delete this.sp().guardInUse;
    delete this.sp().attacksOnBoss?.[event.card?.instanceId];
    if (event.attacker === this.boss && this.bossTurn) this.bossTurn.zones.push(event.zone);
  }

  /** The context the sources hear an event in: the Boss acts; "opponent" is the event's other fighter. */
  eventContext(type, event, spentGuard = null) {
    const boss = this.boss;
    const other = [event.player, event.attacker, event.defender].find((fighter) => fighter && fighter !== boss) ?? this.opponentOf(boss);
    const strike = event.result ? { damage: event.result.damage, blocked: event.result.damage === 0, defenseCard: event.result.defense ?? null } : {};
    const heardFacts = { type, attackerId: event.attacker?.id, defenderId: event.defender?.id, controllerId: (event.player ?? event.attacker)?.id, zone: event.zone ?? null, guardId: spentGuard?.instanceId, replacedId: event.replaced?.instanceId, paid: event.paid };
    const role = event.attacker === boss ? "attacker" : event.defender === boss ? "defender" : null;
    // A strike's card is its Attack; any other event's card is the card it is about (played, bought, readied, placed).
    return { player: boss, opponent: other, attackCard: event.attacker ? event.card : null, eventCard: event.card ?? null, zone: event.zone ?? null, role, bossEvent: type,
      heard: heardFacts, eventSeats: { eventPlayer: other?.id, eventAttacker: event.attacker?.id, eventDefender: event.defender?.id }, ...strike };
  }

  // ---- The Boss's own strikes ------------------------------------------------------------------
  /** The Boss's own strike: its sources' passive and declaration effects join it; its markers land on declaration. */
  applyCardEffects(player, card, trigger, context = {}) {
    const result = super.applyCardEffects(player, card, trigger, context);
    if (player === this.boss && card?.subtype === "Boss Attack" && OWN_STRIKE_TRIGGERS.has(trigger) && result) this.joinOwnStrike(card, trigger, result);
    return result;
  }

  joinOwnStrike(card, trigger, result) {
    const target = result.opponent ?? this.opponentOf(this.boss);
    const ctx = { player: this.boss, opponent: target, attackCard: card, zone: result.zone ?? null, role: "attacker", bossEvent: STRIKE_DECLARED,
      heard: { type: STRIKE_DECLARED, attackerId: this.boss.id, defenderId: target?.id, zone: result.zone ?? null }, eventSeats: { eventPlayer: target?.id, eventAttacker: this.boss.id, eventDefender: target?.id } };
    const joined = this.ongoingSources().map((source) => this.sourceHears(source, trigger, ctx));
    if (trigger === "onAttackDeclared") joined.push(this.bossAttackMarks());
    for (const added of joined) for (const key of STRIKE_TOTALS) if (added[key]) result[key] = (result[key] ?? 0) + added[key];
  }

  /** What the markers give this Boss Attack: the next-Attack ones (taken now) and the standing ones. */
  bossAttackMarks() {
    const power = sum(this.takeMarks(MARK.nextBossAttackPower)) + markTotal(this.marks(), this.markClock(), MARK.bossAttackPower);
    return { attackPowerModifier: power, piercing: sum(this.takeMarks(MARK.nextBossAttackPiercing)) };
  }

  // ---- Attacks against the Boss -----------------------------------------------------------------
  /** Every other fighter's Attack is heard by the sources as it is declared, before Reactions; one against the Boss is
   * counted for the round first and takes its player's marker. */
  attackDeclared(attacker, defender, card, zone, reversal) {
    super.attackDeclared(attacker, defender, card, zone, reversal);
    if (attacker === this.boss) return;
    if (defender === this.boss) { this.countAttackOnBoss(attacker, card, zone); this.takePlayerMark(attacker, card); }
    const ctx = this.eventContext(STRIKE_DECLARED, { attacker, defender, card, zone });
    for (const source of this.ongoingSources()) this.sourceHears(source, "onAttackDeclared", ctx);
  }

  countAttackOnBoss(attacker, card, zone) {
    const facts = this.roundFacts();
    const zones = facts.playerAttacks[attacker.id] ??= [];
    zones.push(zone ?? null);
    facts.teamAttacks += 1;
    (this.sp().attacksOnBoss ??= {})[card.instanceId] = { attackerId: attacker.id, zone: zone ?? null, firstZone: zones[0], playerOrdinal: zones.length, teamOrdinal: facts.teamAttacks, flow: false };
  }

  /** The record of the event's Attack against the Boss (its place this round, its zone, Flow). */
  attackOnBoss(run) { return this.sp().attacksOnBoss?.[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId] ?? null; }

  /** Whether an Attack against the Boss has Flow, as the strike works it out (core seam). */
  attackFlowDecided(attacker, card, flow) { const record = this.sp().attacksOnBoss?.[card.instanceId]; if (record) record.flow = flow; }

  /** "Each player's next Attack against the Boss": any Attack against the Boss takes the mark; a heavy one pays it. */
  takePlayerMark(attacker, card) {
    const printed = Number(card.stats?.["Attack Power"]);
    for (const mark of this.takeMarks(MARK.playerNextAttack, attacker.id)) if (printed >= mark.threshold) this.holdHeardAttackPower(card, mark.amount);
  }
}
