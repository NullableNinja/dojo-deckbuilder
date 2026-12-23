/**
 * Boss Blitz with Boss rules revision 3 (docs/bosses-v3.md): questions, Composure and Flustered.
 *
 * Kept from revision 2: at each announcement boundary (stage start, the end of each Boss Turn) the Boss builds ONE
 * stored plan for its next turn with the seeded RNG only, and the memo and the Boss Turn both read it; phases move
 * forward only; deadlines and armor parts stand while their phase runs.
 *
 * New in revision 3:
 *   - each stage's encounter is given by the setup (`bossEncounters`, one per planned stage, recorded for replays) and
 *     brings the Boss's HP, Composure and its own signature Arsenal; the Stage card's HP and ATK bonus are not used,
 *     and the Profile's printed rule does not run (its text is the encounter's summary);
 *   - answers (a Block of a posted strike, an Attack that spends a planned Guard, a deadline delayed by damage, an
 *     interrupted wind-up, a broken part) crack Composure (engine/bosses/v3/composure.mjs); at none the Boss is
 *     Flustered: its Guard and any wind-up are dropped and its next Boss Turn is torn up;
 *   - a strike may be a wind-up: announced one Boss Turn early, it lands the turn after unless damage interrupts it.
 * Nothing here branches on a Boss's or a card's name or ID.
 */
import { SecondPrintingBossGame } from "./boss-game.mjs";
import { discardBossPlay } from "./boss-seat.mjs";
import { VERBS, strikeEntry } from "./v3/verbs.mjs";
import { arsenalErrors, encounterAtTier, encounterHp, phaseIndexFor, turnScript, validateEncounterV3 } from "./v3/encounter.mjs";
import { actedTurnPassed, crack, createComposure, flusteredTurnPassed, refill } from "./v3/composure.mjs";
import { BREAK_CALL, breakCallChoice, healInPlay, resolveBreakCall } from "./v3/break-call.mjs";

export const BOSS_RULES_REVISION_V3 = 3;
/** How much DEF a Flustered Boss loses until its lost turn has passed (docs/bosses-v3.md §4.2). */
// Tuning: losing one turn alone was worth less than the answers cost; the open window makes Flustered a prize
// (docs/decisions/bosses-v3-tuning.md).
export const FLUSTERED_DEF_DROP = 2;

/** The encounters of the game being built: the seat's constructor reads HP and Profiles before this class's fields exist. */
const building = [];
const shownEntry = ({ card: _card, ...entry }) => entry;
const number = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
/** What a memo line is about, for `bossMemoShows`. */
const MEMO_KIND = { strike: (entry) => (entry.windup ? "windup" : "strike"), windup: () => "windup", guardUp: () => "guard", status: () => "status" };

// The app picks the ladder with the seeded RNG and replays rebuild the exact fight from the setup, so the engine
// draws no Profiles and takes every encounter from the setup (docs/decisions/bosses-v3-engine.md).
function requireEncounters(config) {
  if (config.bossRevision !== BOSS_RULES_REVISION_V3) throw new Error(`Boss rules revision ${config.bossRevision} is not dealt by this game`);
  const encounters = config.bossEncounters;
  if (!Array.isArray(encounters) || !encounters.length || encounters.some((entry) => !entry?.profile || !entry?.stage)) throw new Error("Boss rules revision 3 needs bossEncounters, one per planned stage");
  return encounters;
}

export class SecondPrintingBossV3Game extends SecondPrintingBossGame {
  constructor(data, config = {}) {
    const written = requireEncounters(config);
    const tier = config.bossTier ?? "standard";
    const encounters = written.map((encounter) => encounterAtTier(encounter, tier));
    const { encounters: _legacy, bossEncounters: _v3, bossTier: _tier, ...rest } = config;
    building.push(encounters);
    try { super(data, { ...rest, stagePlan: rest.stagePlan ?? encounters.map((entry) => entry.stage), bossProfiles: encounters.map((entry) => entry.profile) }); } finally { building.pop(); }
    this.v3Encounters = structuredClone(encounters);
    this.bossTier = tier;
    // The setup keeps the encounters as written and the tier, so a replay applies the tier again.
    Object.assign(this.setup, { bossRevision: BOSS_RULES_REVISION_V3, bossEncounters: structuredClone(written), ...(tier === "standard" ? {} : { bossTier: tier }) });
    this.v3Encounters.forEach((encounter, index) => this.checkEncounter(encounter, index));
    this.v3Stats = { answers: 0, flustered: 0, phasesReached: [] };
    this.startV3Stage(this.stageIndex);
  }

  checkEncounter(encounter, index) {
    const errors = [...validateEncounterV3(encounter, { statusRules: this.statusRules }), ...arsenalErrors(encounter, this.data.byId)];
    if (encounter.stage !== this.stages[index]?.id) errors.push(`planned for ${this.stages[index]?.id ?? "no stage"}, written for ${encounter.stage}`);
    if (errors.length) throw new Error(`Boss encounter ${encounter.id}: ${errors.join("; ")}`);
  }

  encounterAt(index) { return (this.v3Encounters ?? building.at(-1))[index]; }
  v3Encounter() { return this.v3 ? this.encounterAt(this.v3.stage) : null; }
  v3Phase() { return this.v3Encounter()?.phases[this.v3.phase] ?? null; }

  // ---- Setup the seat asks for ------------------------------------------------------------------------
  /** The Profiles are the encounters' own; nothing is drawn. */
  chooseProfiles() {
    return this.stages.map((stage, index) => {
      const encounter = this.encounterAt(index);
      const card = this.data.byId.get(encounter?.profile);
      if (card?.subtype !== "Boss Profile") throw new Error(`Boss Profile ${encounter?.profile} is not dealt in this printing (planned for ${stage.title})`);
      return card;
    });
  }
  stageFits(profile, stage) { return this.stages.some((planned, index) => planned.id === stage.id && this.encounterAt(index)?.profile === profile.catalogId); }
  bossRulesRevision() { return BOSS_RULES_REVISION_V3; }
  stageHp(index) { return encounterHp(this.encounterAt(index), this.coop); }
  /** Revision 3 runs no Profile rule: the Profile's text is its encounter's summary. */
  ongoingSources(extra = []) { return super.ongoingSources(extra).filter((card) => card !== this.boss.character); }

  startEncounter(index) {
    super.startEncounter(index);
    // The seat's constructor loads stage 0 before this class's fields exist; the constructor starts that stage itself.
    if (this.v3Encounters) this.startV3Stage(index);
  }

  // ---- Stage and phases ---------------------------------------------------------------------------
  startV3Stage(index) {
    const boss = this.boss; const encounter = this.encounterAt(index);
    boss.deck = this.rng.shuffle(encounter.arsenal.map((id) => this.cardInstance(this.data.byId.get(id))));
    boss.discard = []; boss.guardCard = null;
    this.reportShuffle(boss.id, "setup", boss.deck.length);
    this.v3 = {
      // Base ATK and DEF are the Profile's own: revision 3 drops the Stage card's ATK bonus (docs/bosses-v3.md §4.5).
      stage: index, phase: -1, turns: 0, base: { atk: number(boss.character.stats?.ATK), def: number(boss.character.stats?.DEF) },
      parts: [], clocks: [], brokenParts: [], firedDeadlines: [], duePower: 0, aim: null, plan: null, lastHp: boss.hp,
      windup: null, guardToBreak: null, composure: createComposure(encounter.composure),
    };
    this.v3Stats.phasesReached[index] = 0;
    this.emit({ type: "boss-encounter", encounter: encounter.id, revision: BOSS_RULES_REVISION_V3, composure: encounter.composure });
    this.enterV3Phase(0);
    this.announce();
  }

  enterV3Phase(index) {
    const v3 = this.v3; const phase = this.v3Encounter().phases[index];
    Object.assign(v3, { phase: index, turns: 0 });
    Object.assign(this.boss, { atk: v3.base.atk + (phase.attackBonus ?? 0), def: v3.base.def + (phase.defenseBonus ?? 0) });
    // Entering a new phase refills Composure (docs/bosses-v3.md §4.2).
    if (index > 0) refill(v3.composure);
    for (const step of phase.start ?? []) this.startStanding(step);
    this.v3Stats.phasesReached[v3.stage] = index + 1;
    this.emit({ type: "boss-phase", encounter: this.v3Encounter().id, phase: phase.id, name: phase.name, index, revision: BOSS_RULES_REVISION_V3 });
  }

  startStanding(step) {
    const list = step.verb === "armorPart" ? this.v3.parts : this.v3.clocks;
    const started = VERBS[step.verb].start(step);
    list.splice(0, list.length, ...list.filter((entry) => entry.id !== step.id), started);
    this.emit({ type: step.verb === "armorPart" ? "boss-part" : "boss-deadline", ...started });
  }

  v3Facts() { return { hp: this.boss.hp, maxHp: this.boss.maxHp, round: this.round, brokenParts: this.v3.brokenParts, firedDeadlines: this.v3.firedDeadlines }; }

  /** An announcement boundary: the phase the facts call for, then the next Boss Turn's plan (a wind-up lands first).
   * A new phase calls off a wind-up that has not landed: its landing stays on the memo as called off, so the player
   * sees it drop, and the new phase's opening turn is never stacked on top of the old phase's big hit. */
  announce() {
    const v3 = this.v3;
    const next = phaseIndexFor(this.v3Encounter(), this.v3Facts(), v3.phase);
    const newPhase = next > v3.phase;
    if (newPhase) this.enterV3Phase(next);
    const planned = [];
    if (v3.windup && !v3.windup.landing && newPhase) planned.push(this.calledOffLanding());
    else if (v3.windup && !v3.windup.landing) {
      // The landing keeps the wind-up's target spec and answer, so the strike posted a turn early is the one that lands
      // (Codex #87, tests/engine/boss-v3.test.mjs).
      const { card, bonus, target, answerable } = v3.windup.entry;
      planned.push(v3.windup.landing = strikeEntry(this, card, { bonus, target, answerable, windup: true }, planned));
    }
    for (const step of turnScript(this.v3Phase(), v3.turns)) {
      const entry = VERBS[step.verb].plan(this, step, planned);
      if (!entry) continue;
      planned.push(entry);
      if (entry.verb === "windup") v3.windup = { entry, dealt: 0, landing: null };
    }
    v3.plan = { phase: v3.phase, turn: v3.turns, steps: planned, cursor: 0 };
    this.emit({ type: "boss-plan", encounter: this.v3Encounter().id, phase: v3.phase, turn: v3.turns, steps: planned.map(shownEntry) });
  }

  /** A new phase calls the pending wind-up off before it lands: its card goes back to the Arsenal discard now (so the
   * new phase may reserve it), and the memo shows the landing as called off. The shown line takes no due Power and no
   * target, so the turn's live strikes plan exactly as if it were not there (lead re-review #299 R1, R3). */
  calledOffLanding() {
    const { entry } = this.v3.windup;
    this.cancelWindup("new-phase");
    const { card: _card, verb: _verb, interrupt: _interrupt, dealt: _dealt, target: _target, ...shown } = entry;
    return { ...shown, verb: "strike", due: 0, targetId: null, windup: true, answered: false, cancelled: true };
  }

  /**
   * A Boss Blitz encounter may carry `stageHeal` (content/bosses/v3/roster.json betweenStages, owner decision Dec 21):
   * when its Boss falls before the last stage, every living fighter (the active one and the bench, never a K.O.'d one)
   * heals that much, up to max HP, in place of the printed Stage heal. Without it the printed heal stands. With
   * `stagePatch` too, a player with a fighter knocked out in this run makes the coach's call instead
   * (engine/bosses/v3/break-call.mjs): the call waits as a pending choice, and the next stage loads once it is made.
   */
  healAfterStage(rules) {
    const amount = this.v3 ? this.v3Encounter().stageHeal : undefined;
    if (!Number.isInteger(amount)) return super.healAfterStage(rules);
    if (this.stageIndex >= this.stages.length - 1) return;
    const terms = { heal: amount, patch: this.v3Encounter().stagePatch ?? null };
    const calls = []; const healed = [];
    for (const player of this.livingHumans()) {
      const call = breakCallChoice(player, terms);
      if (call) calls.push(call); else healed.push(...healInPlay(player, amount));
    }
    if (healed.length) this.emit({ type: "boss-stage-heal", amount, healed });
    this.v3.breakCalls = calls.map((call) => ({ call, terms }));
  }

  /** The next stage waits for the coach's call: while one is open it goes up as the pending choice instead. */
  loadStage(index) {
    if (!this.v3?.breakCalls?.length) return super.loadStage(index);
    if (!this.pendingChoice) this.pendingChoice = this.v3.breakCalls[0].call;
    return undefined;
  }

  resolveChoiceInner(choice) {
    const pending = this.pendingChoice;
    if (pending?.kind !== BREAK_CALL) return super.resolveChoiceInner(choice);
    const selected = choice?.optionId ?? choice?.id ?? choice;
    const event = resolveBreakCall(this.players[pending.playerId], pending, selected, this.v3.breakCalls[0].terms);
    if (!event) return false;
    this.telemetry.choicesResolved += 1; this.lastPresentedChoice = null;
    this.v3.breakCalls.shift(); this.pendingChoice = null;
    this.emit(event);
    return true;
  }

  /** The coach's call defaults to the coach's recommendation. */
  defaultChoice() { return this.pendingChoice?.kind === BREAK_CALL ? { optionId: this.pendingChoice.recommended } : super.defaultChoice(); }

  takeDuePower() { const due = this.v3.duePower; this.v3.duePower = 0; return due; }

  // ---- The Boss Turn ----------------------------------------------------------------------------
  stepBossTurn() {
    if (!this.v3) return super.stepBossTurn();
    const boss = this.boss;
    if (this.winner !== null || this.pendingChoice || this.phase === "Honor" || this.players[this.activePlayer] !== boss) return;
    if (!this.bossTurn) {
      this.bossTurn = { attacks: 0, firstTargetId: null };
      this.beginBossTurn();
      if (this.pendingChoice || this.winner !== null) return;
      if (this.v3.composure.flustered) return this.loseTurn();
    }
    const plan = this.v3.plan;
    while (plan && plan.cursor < plan.steps.length && !boss.defeated && boss.hp > 0) {
      if (this.v3.composure.flustered) { this.tearUpPlan(); break; } // Flustered mid-turn: the rest of this turn is off
      const entry = plan.steps[plan.cursor]; plan.cursor += 1;
      this.emit({ type: "boss-step", verb: entry.verb, index: plan.cursor - 1, card: entry.cardId ?? null, cancelled: Boolean(entry.cancelled) });
      if (VERBS[entry.verb].execute(this, entry)) return; // paused: the defender answers, then the plan resumes
      if (this.pendingChoice || this.winner !== null) return;
    }
    this.endBossTurn();
  }

  /** A Flustered Boss takes no turn: its plan is torn up, wind-up included (a wind-up planned for this lost turn never
   * lands, whenever the Fluster came). */
  loseTurn() {
    this.cancelWindup("flustered");
    this.tearUpPlan();
    this.bossTurn.flustered = true;
    this.emit({ type: "boss-flustered-turn", encounter: this.v3Encounter().id });
    this.endBossTurn();
  }

  /** The rest of the plan is off: its reserved cards go to the Arsenal discard (a cancelled wind-up's card already has). */
  tearUpPlan() {
    const plan = this.v3.plan;
    if (!plan) return;
    for (const entry of plan.steps.slice(plan.cursor)) if (entry.card && entry.verb !== "windup") this.boss.discard.push(entry.card);
    plan.cursor = plan.steps.length;
  }

  endBossTurn() {
    if (this.v3 && !this.boss.defeated && this.boss.hp > 0) this.closeV3Turn();
    super.endBossTurn();
  }

  /** The Boss Turn is over: clocks tick (not on a lost turn), Composure moves on, then the next announcement. */
  closeV3Turn() {
    const v3 = this.v3; const lost = Boolean(this.bossTurn?.flustered);
    // The cards this turn played go back first, so the next plan can reserve them (a one-Attack Arsenal strikes every turn).
    discardBossPlay(this.boss);
    this.noteBossDamage();
    // A lost turn ticks no deadline (the Boss is not acting), yet its turn script still moves on so the plan order
    // stays predictable (docs/decisions/bosses-v3-engine.md).
    if (!lost) this.tickClocks();
    // The Boss always acts on the turn after a Flustered one, so it is never locked out; pips cracked in that turn
    // Fluster it once the turn is over (docs/bosses-v3.md §4.2).
    if (lost) flusteredTurnPassed(v3.composure);
    else if (actedTurnPassed(v3.composure)) this.onFlustered();
    v3.turns += 1;
    this.announce();
  }

  tickClocks() {
    const v3 = this.v3;
    for (const clock of v3.clocks) {
      if (!VERBS.deadline.tick(clock)) { this.emit({ type: "boss-deadline-tick", id: clock.id, left: clock.left }); continue; }
      v3.duePower += clock.duePower;
      if (!v3.firedDeadlines.includes(clock.id)) v3.firedDeadlines.push(clock.id);
      this.emit({ type: "boss-deadline-fired", id: clock.id, power: clock.duePower });
    }
  }

  // ---- Wind-ups ------------------------------------------------------------------------------------
  /** A wind-up's strike is landing: the interrupt window closes. */
  windupLands(entry) {
    if (this.v3.windup?.landing === entry) this.v3.windup = null;
  }

  /** The wind-up is called off: the landing strike (if planned) is cancelled, else its card goes to the discard. */
  cancelWindup(reason) {
    const windup = this.v3.windup;
    if (!windup) return;
    this.v3.windup = null;
    if (windup.landing) windup.landing.cancelled = true;
    else { windup.entry.cancelled = true; this.boss.discard.push(windup.entry.card); }
    this.emit({ type: "boss-windup-cancelled", card: windup.entry.cardId, reason });
  }

  // ---- Answers and Composure -----------------------------------------------------------------------
  answer(kind, detail = {}) {
    const composure = this.v3.composure;
    const { flustered } = crack(composure, 1);
    this.v3Stats.answers += 1;
    this.emit({ type: "boss-answered", answer: kind, ...detail, composure: composure.left, max: composure.max });
    if (flustered) this.onFlustered();
  }

  /** "Crack N of its Composure" (a card's `crackBossComposure`): pips go as an answer's do, but it is no answer. */
  crackComposure(amount, sourceId = null) {
    if (!this.v3) return;
    const composure = this.v3.composure;
    // Not counted in `answers`: they measure reading the memo, and cracking cards are a separate, optional boost
    // (docs/decisions/bosses-v3-engine.md).
    const { cracked, flustered } = crack(composure, amount);
    if (cracked) this.emit({ type: "boss-composure", amount: cracked, source: sourceId, composure: composure.left, max: composure.max });
    if (flustered) this.onFlustered();
  }

  onFlustered() {
    this.v3Stats.flustered += 1;
    this.emit({ type: "boss-flustered", encounter: this.v3Encounter().id });
    // Flustered discards the face-up Guard and cancels a pending wind-up (docs/bosses-v3.md §4.2).
    this.v3.guardToBreak = null;
    this.discardBossGuard();
    this.cancelWindup("flustered");
  }

  onBossAttackBlocked(defender, result, card = null) {
    super.onBossAttackBlocked(defender, result, card);
    const entry = card && this.v3?.plan?.steps.find((step) => step.verb === "strike" && step.card?.instanceId === card.instanceId);
    // A Block answer needs a played Defense card as well as zero damage: Armor or DEF alone soaking a strike is not
    // reading the memo (docs/decisions/bosses-v3-engine.md). An answer counts once per step (docs/bosses-v3.md §4.3).
    if (!entry || !entry.answerable || entry.answered || !result?.defense) return;
    entry.answered = true;
    this.answer("block", { card: entry.cardId, by: defender.id });
  }

  /** A player's Attack spent the Guard the Boss put up from its plan: that Guard is broken. */
  spendGuard(guard) {
    const broke = this.v3 && this.v3.guardToBreak === guard.instanceId;
    super.spendGuard(guard);
    if (!broke) return;
    this.v3.guardToBreak = null;
    this.answer("guard", { card: guard.catalogId });
  }

  /** HP the Boss lost since last seen: it delays running deadlines and fills an open wind-up's interrupt. */
  noteBossDamage() {
    const v3 = this.v3; if (!v3) return;
    const lost = v3.lastHp - this.boss.hp;
    v3.lastHp = this.boss.hp;
    if (lost <= 0 || this.boss.hp <= 0) return;
    for (const clock of v3.clocks) if (VERBS.deadline.damaged(clock, lost)) { this.emit({ type: "boss-deadline-postponed", id: clock.id, left: clock.left }); this.answer("deadline", { id: clock.id }); }
    if (!v3.windup) return;
    v3.windup.dealt += lost;
    if (v3.windup.dealt < v3.windup.entry.interrupt) return;
    const card = v3.windup.entry.cardId;
    this.cancelWindup("interrupted");
    this.answer("interrupt", { card });
  }

  /** "Delay its deadline by N turns" (a card's `postponeBossDeadline`): uses one of the clock's delays. No answer. */
  postponeDeadline(turns) {
    const clock = this.v3?.clocks.find((entry) => !entry.done && entry.postponesLeft > 0);
    if (!clock) return false;
    Object.assign(clock, { postponesLeft: clock.postponesLeft - 1, left: clock.left + turns });
    this.emit({ type: "boss-deadline-postponed", id: clock.id, left: clock.left, source: "card" });
    return true;
  }

  advanceAutomaticEvents() {
    const advanced = super.advanceAutomaticEvents();
    this.noteBossDamage();
    return advanced;
  }

  resolveAttack(attacker, defender, card, options = {}) {
    const before = this.boss.hp;
    const result = super.resolveAttack(attacker, defender, card, options);
    if (this.v3 && defender === this.boss && attacker !== this.boss && this.boss.hp < before) this.noteZoneHit(options.zone ?? card?.zone ?? null);
    this.noteBossDamage();
    return result;
  }

  noteZoneHit(zone) {
    for (const clock of this.v3.clocks) if (VERBS.deadline.hitInZone(clock, zone)) { this.emit({ type: "boss-deadline-postponed", id: clock.id, left: clock.left }); this.answer("deadline", { id: clock.id }); }
  }

  // ---- Armor parts ----------------------------------------------------------------------------------
  trainingDamage(attacker, defender, card, damage) {
    const dealt = super.trainingDamage(attacker, defender, card, damage);
    if (!this.v3 || defender !== this.boss) return dealt;
    const intact = this.v3.parts.filter((part) => !part.broken);
    const aimed = this.v3.aim?.cardId === card?.instanceId ? intact.find((part) => part.id === this.v3.aim.part) : null;
    if (aimed) return this.strikePart(aimed, dealt);
    let core = dealt;
    for (const part of intact) {
      const met = VERBS.armorPart.strike(part, core, false, this.sp().attack?.zone ?? card?.zone ?? null);
      if (met.absorbed) this.emit({ type: "damage-reduced", player: this.boss.id, amount: met.absorbed, source: part.id });
      core = met.core;
    }
    return core;
  }

  strikePart(part, damage) {
    const met = VERBS.armorPart.strike(part, damage, true);
    this.emit({ type: "boss-part-hit", part: part.id, amount: met.part, discarded: met.discarded ?? 0, hp: part.hp });
    if (met.broke) { this.v3.brokenParts.push(part.id); this.emit({ type: "boss-part-broken", part: part.id }); this.answer("part", { id: part.id }); }
    return met.core;
  }

  getLegalActions(playerId = this.activePlayer) {
    const legal = super.getLegalActions(playerId);
    const parts = this.v3?.parts.filter((part) => !part.broken) ?? [];
    const player = this.players[playerId];
    if (!parts.length || !player || player.isBoss || !this.legalTargets(player).includes(this.boss)) return legal;
    return legal.flatMap((action) => (action.type === "play-attack" && !action.part ? [action, ...parts.map((part) => ({ ...action, part: part.id }))] : [action]));
  }

  beginAttack(playerId, card, action = {}) {
    if (this.v3 && !this.players[playerId]?.isBoss) {
      const part = action.part ? this.v3.parts.find((entry) => entry.id === action.part && !entry.broken) : null;
      if (action.part && (!part || (action.targetId ?? this.boss.id) !== this.boss.id)) return false;
      this.v3.aim = part && card ? { cardId: card.instanceId, part: part.id } : null;
    }
    return super.beginAttack(playerId, card, action);
  }

  // ---- What cards and the mat read (pure: never advance the RNG) -----------------------------------------
  /** Does the memo show any of `kinds` ("strike", "windup", "guard", "deadline", "part", "status"), in `zone` if given? */
  bossMemoShows(kinds, zone = null) {
    const v3 = this.v3; if (!v3) return false;
    const inZone = (entryZone) => !zone || entryZone === zone;
    // A Flustered Boss's memo reads "Flustered: no turn": nothing it planned will happen.
    const steps = v3.composure.flustered ? [] : v3.plan?.steps.slice(v3.plan.cursor) ?? [];
    const planned = steps.filter((entry) => !entry.cancelled && inZone(entry.zone)).map((entry) => MEMO_KIND[entry.verb](entry));
    const standing = [
      ...(v3.windup && inZone(v3.windup.entry.zone) ? ["windup"] : []),
      ...(this.boss.guardCard && inZone(this.guardRule(this.boss.guardCard)?.zone) ? ["guard"] : []),
      ...(v3.clocks.some((clock) => !clock.done) ? ["deadline"] : []),
      ...(v3.parts.some((part) => !part.broken && inZone(part.zone)) ? ["part"] : []),
    ];
    return kinds.some((kind) => planned.includes(kind) || standing.includes(kind));
  }

  isFlustered() { return Boolean(this.v3?.composure.flustered); }

  /** A Flustered Boss is exposed: its DEF is FLUSTERED_DEF_DROP lower until its lost turn has passed (never below 0). */
  trainingCharacterDefense(player) {
    const defense = super.trainingCharacterDefense(player);
    return player === this.boss && this.isFlustered() ? Math.max(0, defense - FLUSTERED_DEF_DROP) : defense;
  }
  strikeAimedAtPart(cardInstanceId) { return Boolean(this.v3?.aim) && this.v3.aim.cardId === cardInstanceId; }

  result() {
    const base = super.result();
    const cleared = base.boss.stagesCleared;
    return { ...base, boss: { ...base.boss, revision: BOSS_RULES_REVISION_V3, tier: this.bossTier, answers: this.v3Stats.answers, flustered: this.v3Stats.flustered, phasesReached: [...this.v3Stats.phasesReached], defeated: base.boss.profiles.slice(0, cleared) } };
  }

  bossV3View() {
    const v3 = this.v3; const encounter = this.v3Encounter();
    if (!v3 || !encounter) return null;
    const phase = encounter.phases[v3.phase];
    const guard = this.boss.guardCard ? { cardId: this.boss.guardCard.catalogId, ...this.guardRule(this.boss.guardCard), breakable: v3.guardToBreak === this.boss.guardCard.instanceId } : null;
    return {
      revision: BOSS_RULES_REVISION_V3, encounter: encounter.id, profile: this.boss.character.catalogId, stage: this.stage().id,
      hp: this.boss.hp, maxHp: this.boss.maxHp, defeated: Boolean(this.boss.defeated), composure: { ...v3.composure },
      phase: { index: v3.phase, count: encounter.phases.length, id: phase.id, name: phase.name },
      parts: v3.parts.map((part) => ({ ...part })), clocks: v3.clocks.map((clock) => ({ ...clock })), guard,
      windup: v3.windup ? { ...shownEntry(v3.windup.entry), dealt: v3.windup.dealt, landing: Boolean(v3.windup.landing) } : null,
      plan: v3.plan ? { turn: v3.plan.turn, cursor: v3.plan.cursor, steps: v3.plan.steps.map(shownEntry) } : null,
    };
  }
}
