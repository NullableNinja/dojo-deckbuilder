/**
 * Boss Blitz with Boss rules revision 2 (docs/boss-encounter-v2.md): the whole Boss Turn is readable.
 *
 * At stage start and after each Boss Turn (an announcement boundary) the Boss builds ONE stored plan for its next turn,
 * with the seeded RNG only: its phase script's steps, each planned by its verb (engine/bosses/boss-v2-verbs.mjs). The
 * Intent memo the mat shows and the Boss Turn that follows both read that plan, so what is shown is exactly what
 * happens. A step that a defender answers (a strike's Reaction Window) pauses the plan; the Boss Turn resumes it at the
 * next step. Reading the plan (`bossV2View`) never touches the RNG.
 *
 * Phases move forward only, and only at an announcement boundary, to the deepest phase whose trigger holds (HP, a part
 * broken, a deadline fired, a round). Standing verbs start with their phase: a deadline ticks at the end of each Boss
 * Turn and is postponed by actual damage; an armor part reduces strikes on the core or is struck when a player aims
 * an Attack at it (the action's `part`). The Boss Profile's own rule still runs (engine/bosses/boss-game.mjs).
 *
 * Only a session stamped `bossRevision: 2` deals this game (engine/game-factory.mjs); every other Boss fight is the
 * unchanged SecondPrintingBossGame. Nothing here branches on a Boss's or a card's name or ID.
 */
import { SecondPrintingBossGame } from "./boss-game.mjs";
import { BOSS_RULES_REVISION, encounterById, encounterFor, inRotation, rosterFits } from "./boss-v2-content.mjs";
import { phaseIndexFor, turnScript, validateEncounterV2 } from "./boss-v2-encounter.mjs";
import { VERBS } from "./boss-v2-verbs.mjs";

/** A planned entry as the memo shows it: plain data, no card objects. */
const shownEntry = ({ card: _card, ...entry }) => entry;

export class SecondPrintingBossV2Game extends SecondPrintingBossGame {
  constructor(data, config = {}) {
    // Opt-in, so every other Boss fight, save and replay keeps its byte-identical digest (docs/boss-encounter-v2.md).
    if (config.bossRevision !== BOSS_RULES_REVISION) throw new Error(`Boss rules revision ${config.bossRevision} is not dealt by this game`);
    // Revision 2 encounters come from content/bosses; legacy encounter data never mixes in.
    const { encounters: _legacy, ...rest } = config;
    super(data, rest);
    this.setup.bossRevision = BOSS_RULES_REVISION;
    this.v2Encounters = this.stages.map((stage, index) => {
      const encounter = encounterFor(this.bossProfiles[index].catalogId, stage.id);
      if (!encounter) throw new Error(`Boss rules revision 2: ${this.bossProfiles[index].catalogId} has no encounter on ${stage.title}`);
      const errors = validateEncounterV2(encounter, { statusRules: this.statusRules });
      if (errors.length) throw new Error(`Boss encounter ${encounter.id}: ${errors.join("; ")}`);
      return encounter.id;
    });
    this.startV2Stage(this.stageIndex);
  }

  /** Revision 2 reads the roster's stageFit array, not the printed "Stage Fit:" words. */
  stageFits(profile, stage) { return rosterFits(profile.catalogId, stage.id); }
  /** A random revision 2 ladder draws from the roster's rotation (a Profile named by the setup is checked by stageFits). */
  dealsProfile(card) { return inRotation(card.catalogId); }
  bossRulesRevision() { return BOSS_RULES_REVISION; }

  startEncounter(index) {
    super.startEncounter(index);
    // The seat's constructor loads stage 0 before this class's fields exist; the constructor starts that stage itself.
    if (this.v2Encounters) this.startV2Stage(index);
  }

  v2Encounter() { return this.v2 ? encounterById(this.v2.encounter) : null; }
  v2Phase() { return this.v2Encounter()?.phases[this.v2.phase] ?? null; }

  // ---- Announcement boundaries -------------------------------------------------------------------
  startV2Stage(index) {
    const boss = this.boss; const encounter = encounterById(this.v2Encounters[index]);
    this.v2 = { encounter: encounter.id, phase: -1, turns: 0, base: { atk: boss.atk, def: boss.def }, parts: [], clocks: [], brokenParts: [], firedDeadlines: [], duePower: 0, aim: null, plan: null, lastHp: boss.hp };
    this.emit({ type: "boss-encounter", encounter: encounter.id, revision: BOSS_RULES_REVISION });
    this.enterV2Phase(0);
    this.announce();
  }

  /** An encounter that names its HP replaces the Stage card's (co-op: its coopHp, else hp at the Stage card's ratio).
   * Read from the roster by the stage's planned Profile, so it holds from the first stage the seat loads (before this
   * game's own fields exist) and is what the stage log and the boss-stage event record. */
  stageHp(index, rules) {
    const encounter = encounterFor(this.bossProfiles[index].catalogId, this.stages[index].id);
    if (!encounter?.hp) return super.stageHp(index, rules);
    return this.coop ? encounter.coopHp ?? Math.round((encounter.hp * rules.coopHp) / rules.hp) : encounter.hp;
  }

  enterV2Phase(index) {
    const v2 = this.v2; const phase = this.v2Encounter().phases[index];
    Object.assign(v2, { phase: index, turns: 0 });
    Object.assign(this.boss, { atk: v2.base.atk + (phase.attackBonus ?? 0), def: v2.base.def + (phase.defenseBonus ?? 0) });
    for (const step of phase.start ?? []) {
      const list = step.verb === "armorPart" ? v2.parts : v2.clocks;
      const started = VERBS[step.verb].start(step);
      list.splice(0, list.length, ...list.filter((entry) => entry.id !== step.id), started);
      this.emit({ type: step.verb === "armorPart" ? "boss-part" : "boss-deadline", ...started });
    }
    this.emit({ type: "boss-phase", encounter: v2.encounter, phase: phase.id, name: phase.name, index, revision: BOSS_RULES_REVISION });
  }

  /** The facts phase triggers read. */
  v2Facts() { return { hp: this.boss.hp, maxHp: this.boss.maxHp, round: this.round, brokenParts: this.v2.brokenParts, firedDeadlines: this.v2.firedDeadlines }; }

  /** An announcement boundary: move to the phase the facts call for, then plan the next Boss Turn. */
  announce() {
    const v2 = this.v2;
    const next = phaseIndexFor(this.v2Encounter(), this.v2Facts(), v2.phase);
    if (next > v2.phase) this.enterV2Phase(next);
    const planned = [];
    for (const step of turnScript(this.v2Phase(), v2.turns)) {
      const entry = VERBS[step.verb].plan(this, step, planned);
      if (entry) planned.push(entry);
    }
    v2.plan = { phase: v2.phase, turn: v2.turns, steps: planned, cursor: 0 };
    this.emit({ type: "boss-plan", encounter: v2.encounter, phase: v2.phase, turn: v2.turns, steps: planned.map(shownEntry) });
  }

  /** A deadline's due Power, taken by the first strike announced after it fired. */
  takeDuePower() { const due = this.v2.duePower; this.v2.duePower = 0; return due; }

  // ---- The Boss Turn plays its plan ------------------------------------------------------------------
  stepBossTurn() {
    if (!this.v2) return super.stepBossTurn();
    const boss = this.boss;
    if (this.winner !== null || this.pendingChoice || this.phase === "Honor" || this.players[this.activePlayer] !== boss) return;
    if (!this.bossTurn) { this.bossTurn = { attacks: 0, firstTargetId: null }; this.beginBossTurn(); if (this.pendingChoice || this.winner !== null) return; }
    const plan = this.v2.plan;
    while (plan && plan.cursor < plan.steps.length && !boss.defeated && boss.hp > 0) {
      const entry = plan.steps[plan.cursor]; plan.cursor += 1;
      this.emit({ type: "boss-step", verb: entry.verb, index: plan.cursor - 1, card: entry.cardId ?? null });
      if (VERBS[entry.verb].execute(this, entry)) return; // paused: the defender answers, then the plan resumes
      if (this.pendingChoice || this.winner !== null) return;
    }
    this.endBossTurn();
  }

  endBossTurn() {
    if (this.v2 && !this.boss.defeated && this.boss.hp > 0) this.closeV2Turn();
    super.endBossTurn();
  }

  /** The Boss Turn is over: its clocks tick, then the next announcement. */
  closeV2Turn() {
    const v2 = this.v2;
    this.noteBossDamage();
    for (const clock of v2.clocks) {
      if (!VERBS.deadline.tick(clock)) { this.emit({ type: "boss-deadline-tick", id: clock.id, left: clock.left }); continue; }
      v2.duePower += clock.duePower;
      if (!v2.firedDeadlines.includes(clock.id)) v2.firedDeadlines.push(clock.id);
      this.emit({ type: "boss-deadline-fired", id: clock.id, power: clock.duePower });
    }
    v2.turns += 1;
    this.announce();
  }

  // ---- Damage: armor parts and deadline postponements ------------------------------------------------
  /** HP the Boss lost since last seen counts towards each running deadline's postponement. */
  noteBossDamage() {
    const v2 = this.v2; if (!v2) return;
    const lost = v2.lastHp - this.boss.hp;
    v2.lastHp = this.boss.hp;
    if (lost <= 0) return;
    for (const clock of v2.clocks) if (VERBS.deadline.damaged(clock, lost)) this.emit({ type: "boss-deadline-postponed", id: clock.id, left: clock.left });
  }

  advanceAutomaticEvents() {
    const advanced = super.advanceAutomaticEvents();
    this.noteBossDamage();
    return advanced;
  }

  resolveAttack(attacker, defender, card, options = {}) {
    const before = this.boss.hp;
    const result = super.resolveAttack(attacker, defender, card, options);
    if (defender !== this.boss) return result;
    if (this.v2 && attacker !== this.boss && this.boss.hp < before) this.noteZoneHit(options.zone ?? card?.zone ?? null);
    this.noteBossDamage();
    return result;
  }

  /** A player strike that cost the Boss HP, in `zone`, counts towards each zones deadline's postponement. */
  noteZoneHit(zone) {
    for (const clock of this.v2.clocks) if (VERBS.deadline.hitInZone(clock, zone)) this.emit({ type: "boss-deadline-postponed", id: clock.id, left: clock.left });
  }

  /** A strike's damage to the Boss meets its intact parts: aimed at one, that part takes it; else each reduces it. */
  trainingDamage(attacker, defender, card, damage) {
    const dealt = super.trainingDamage(attacker, defender, card, damage);
    if (!this.v2 || defender !== this.boss) return dealt;
    const intact = this.v2.parts.filter((part) => !part.broken);
    const aim = this.v2.aim?.cardId === card?.instanceId ? intact.find((part) => part.id === this.v2.aim.part) : null;
    if (aim) return this.strikePart(aim, dealt);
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
    if (met.broke) { this.v2.brokenParts.push(part.id); this.emit({ type: "boss-part-broken", part: part.id }); }
    return met.core;
  }

  // ---- Aiming at a part ------------------------------------------------------------------------------
  /** While a part holds, each Attack a player may aim at the Boss may instead be aimed at that part (`part`). */
  getLegalActions(playerId = this.activePlayer) {
    const legal = super.getLegalActions(playerId);
    const parts = this.v2?.parts.filter((part) => !part.broken) ?? [];
    const player = this.players[playerId];
    if (!parts.length || !player || player.isBoss || !this.legalTargets(player).includes(this.boss)) return legal;
    return legal.flatMap((action) => (action.type === "play-attack" && !action.part ? [action, ...parts.map((part) => ({ ...action, part: part.id }))] : [action]));
  }

  beginAttack(playerId, card, action = {}) {
    if (this.v2 && !this.players[playerId]?.isBoss) {
      const part = action.part ? this.v2.parts.find((entry) => entry.id === action.part && !entry.broken) : null;
      if (action.part && (!part || (action.targetId ?? this.boss.id) !== this.boss.id)) return false;
      this.v2.aim = part && card ? { cardId: card.instanceId, part: part.id } : null;
    }
    return super.beginAttack(playerId, card, action);
  }

  result() {
    const base = super.result();
    return { ...base, boss: { ...base.boss, revision: BOSS_RULES_REVISION } };
  }

  // ---- What the mat shows (pure: never advances the RNG) ------------------------------------------------
  bossV2View() {
    const v2 = this.v2; const encounter = this.v2Encounter();
    if (!v2 || !encounter) return null;
    const phase = encounter.phases[v2.phase];
    return {
      revision: BOSS_RULES_REVISION, encounter: encounter.id, profile: this.boss.character.catalogId, stage: this.stage().id,
      hp: this.boss.hp, maxHp: this.boss.maxHp, defeated: Boolean(this.boss.defeated),
      phase: { index: v2.phase, count: encounter.phases.length, id: phase.id, name: phase.name },
      parts: v2.parts.map((part) => ({ ...part })), clocks: v2.clocks.map((clock) => ({ ...clock })),
      plan: v2.plan ? { turn: v2.plan.turn, cursor: v2.plan.cursor, steps: v2.plan.steps.map(shownEntry) } : null,
    };
  }
}
