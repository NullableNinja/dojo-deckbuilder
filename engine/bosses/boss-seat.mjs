/**
 * The Boss seat (rules Ch. 14, rulings DDB-RUL-001..008 and 107..111): the parts of a Boss fight that do not depend on
 * the printing, written once and shared by both printings (docs/second-printing-bosses-plan.md, step 1).
 *
 * The Boss is a non-player seat appended after the human seats. It takes one place in the initiative order (players
 * win Speed ties), never buys, draws, earns XP or uses Tempo, and acts by revealing its Arsenal: Techniques resolve,
 * Defenses become Boss Guard, and the first Attack is played against the instructed active fighter through the normal
 * combat pipeline, so every player Reaction and Defense rule still applies. The ladder (stage order, Stage Fit words,
 * victory rewards) comes from definition.modes["dojo-drama"].boss; personal encounters from engine/bosses/boss-encounter.mjs.
 *
 * `withBossSeat(Base, printing)` adds the seat to any engine class. `printing` answers only what differs between the
 * printings:
 *   stageRules(game, stage, { final })   { hp, coopHp, attackBonus, attacksPerTurn, coopAttacksPerTurn,
 *                                          enrage: { hpAtMost, attacksPerTurn } | null, koXp, victoryHeal }
 *   arsenal(game)                        the card instances of the shared Arsenal
 *   revealTechnique(game, card, target)  a revealed Boss Technique resolves
 *   guardAgainst(game, card, zone)       the Boss Guard step of a strike against the Boss: the Guard it uses, or null
 *   profileEvent(game, type, event)      the Profile's Boss Rule hears one event (see BOSS_EVENTS)
 * It never branches on a Boss's or a card's name or ID.
 */
import { encounterArsenal, intentAt, phaseFor, validateEncounter } from "./boss-encounter.mjs";

/** The original Boss rules, dealt to a Boss fight that is unstamped or stamped revision 1. */
export const BOSS_RULES_REVISION_V1 = 1;

const number = (value) => Number.parseInt(String(value ?? 0), 10) || 0;

/** What a Profile's Boss Rule can hear (`printing.profileEvent`). Each printing answers the ones its rules read. */
export const BOSS_EVENTS = /* @__PURE__ */ Object.freeze({
  bossTurnBegins: "bossTurnBegins",
  bossGuardPlaced: "bossGuardPlaced",
  strikeResolved: "strikeResolved",
  bossAttackBlocked: "bossAttackBlocked",
  cardPlayed: "cardPlayed",
  marketPurchase: "marketPurchase",
  equipmentReadied: "equipmentReadied",
});

/** A stage's Stage Fit word, matched literally whatever characters the ladder data gives it. */
const literal = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Does a Boss Profile's printed Stage Fit ("Stage Fit: Rival or Mini-Boss.") name this stage? */
export const stageFits = (profile, stage) => new RegExp(`Stage Fit:[^.]*\\b${literal(stage.stageFit)}\\b`, "i").test(profile.rulesText ?? "");

// bossTarget below follows DDB-RUL-109: in co-op the first Attack of a Boss Turn goes to the lowest-HP fighter and
// the second to a different player's fighter if one exists (ties break randomly).
/** The Boss's played cards go to its Arsenal discard, except its Equipment, which stays in play (as a fighter's does
 * at Hide: game-base.mjs hide). Returns the Boss. */
export function discardBossPlay(boss) {
  boss.discard.push(...boss.played.filter((card) => !boss.equipment.includes(card)));
  boss.played = boss.played.filter((card) => boss.equipment.includes(card));
  return boss;
}

export function withBossSeat(Base, printing) {
  return class BossSeatGame extends Base {
    constructor(data, config = {}) {
      super(data, { ...config, mode: config.mode ?? "dojo-drama" });
      if (this.mode.id !== "dojo-drama" || !this.mode.boss) throw new Error("A Boss fight requires the dojo-drama mode");
      this.bossRules = this.mode.boss;
      this.coop = this.playerCount > 1;
      for (const player of this.players) player.team = 0; // players win or lose together
      // The stages this game plays: every stage of the ladder, or a planned subset in ladder order (`stagePlan`, a
      // Story Mode act elite plays one stage). The plan is recorded in the setup so saves and replays rebuild it.
      this.stages = this.planStages(config.stagePlan);
      if (Array.isArray(config.stagePlan)) this.setup.stagePlan = this.stages.map((stage) => stage.id);
      this.stageRuleList = this.stages.map((stage, index) => printing.stageRules(this, stage, { final: index === this.stages.length - 1 }));
      this.bossProfiles = this.chooseProfiles(config.bossProfiles);
      this.setup.bossProfiles = this.bossProfiles.map((card) => card.catalogId);
      // Optional personal encounters, one per planned stage (engine/bosses/boss-encounter.mjs); a stage without one plays as before.
      this.encounters = this.stages.map((_, index) => config.encounters?.[index] ?? null);
      for (const encounter of this.encounters.filter(Boolean)) { const errors = validateEncounter(encounter, this.data.byId); if (errors.length) throw new Error(`Boss encounter ${encounter.id}: ${errors.join("; ")}`); }
      if (this.encounters.some(Boolean)) this.setup.encounters = structuredClone(this.encounters);
      this.encounterState = null;
      this.boss = this.createBoss();
      this.seatBoss(this.boss);
      this.stageIndex = -1; this.pendingStage = 0; this.bossTurn = null; this.skipRestOfRound = false;
      this.styleVictoryEligible = false; this.stageLog = [];
      this.loadStage(0);
    }

    // ---- Setup --------------------------------------------------------------------------
    stageFits(profile, stage) { return stageFits(profile, stage); }
    /** These rules are Boss rules revision 1: they never deal a Profile written for a later one (`bossRevision`). */
    dealsProfile(card) { return !card.bossRevision; } bossRulesRevision() { return BOSS_RULES_REVISION_V1; }

    /** The planned stages: ids from the dojo-drama definition, in ladder order, non-empty, no repeats. Default: all. */
    planStages(plan = null) {
      const all = this.bossRules.stages;
      if (plan === null || plan === undefined) return all;
      if (!Array.isArray(plan) || !plan.length) throw new Error("Boss Blitz stagePlan must list at least one stage");
      const indices = plan.map((id) => all.findIndex((stage) => stage.id === id));
      indices.forEach((at, index) => {
        if (at < 0) throw new Error(`Boss Blitz stagePlan: unknown stage ${plan[index]}`);
        if (index > 0 && at <= indices[index - 1]) throw new Error("Boss Blitz stagePlan must list stages in ladder order, without repeats");
      });
      return indices.map((at) => all[at]);
    }

    chooseProfiles(requested = null) {
      // The card pool decides which Boss Profiles may be drawn (the union of the seated players' unlocks).
      const profiles = this.data.cards.filter((card) => card.subtype === "Boss Profile" && this.inCardPool(card) && this.dealsProfile(card));
      const unfilled = this.bossRules.stages.find((stage) => !profiles.some((card) => this.stageFits(card, stage)));
      if (unfilled) throw new Error(`Card pool leaves no Boss Profile for ${unfilled.title}`);
      // Always draw the random ladder first so the seeded RNG stream is identical whether or not
      // Profiles were requested (replays pass the original Profiles back in).
      const random = this.randomProfiles(profiles);
      if (Array.isArray(requested) && requested.length) {
        const chosen = requested.map((entry) => typeof entry === "string" ? this.data.byId.get(entry) : entry);
        chosen.forEach((card, index) => {
          const stage = this.stages[index]?.title ?? `planned stage ${index + 1}`;
          if (!card) throw new Error(`Boss Profile ${requested[index]} is not dealt in this printing (planned for ${stage})`);
          if ((card.bossRevision ?? 1) > this.bossRulesRevision()) throw new Error(`Boss Profile ${card.catalogId} is written for Boss rules revision ${card.bossRevision} (planned for ${stage})`);
          if (!this.stages[index] || !this.stageFits(card, this.stages[index])) throw new Error(`Boss Profile ${card.catalogId} does not fit ${stage}`);
        });
        return chosen;
      }
      // The random ladder covers every stage; a plan keeps the Profiles drawn for its stages.
      return this.stages.map((stage) => random[this.bossRules.stages.indexOf(stage)]);
    }

    randomProfiles(profiles) {
      // Quick Boss Blitz: random distinct Profiles whose Stage Fit includes each stage. Fill the
      // most constrained stage first so a valid ladder always exists.
      const order = this.bossRules.stages.map((stage, index) => ({ stage, index, pool: profiles.filter((card) => this.stageFits(card, stage)) })).sort((left, right) => left.pool.length - right.pool.length);
      const picked = new Array(this.bossRules.stages.length);
      const used = new Set();
      for (const { index, pool } of order) {
        const available = pool.filter((card) => !used.has(card.catalogId));
        const card = this.rng.pick(available.length ? available : pool);
        picked[index] = card; used.add(card.catalogId);
      }
      return picked;
    }

    createBoss() {
      const id = this.players.length;
      const boss = this.makePlayer(id, this.bossProfiles[0], "boss");
      boss.deck = []; boss.hand = []; boss.discard = []; // the Boss holds no hand and no player deck
      Object.assign(boss, { name: "Boss", isBoss: true, team: "boss", roster: null, activeIndex: 0, eliminated: false, beltBonus: { atk: 0, def: 0, speed: 0 }, lastDamagedBy: null, tempo: false, guardCard: null, defeated: false });
      boss.arsenal = printing.arsenal(this);
      if (boss.arsenal.length !== this.bossRules.arsenal.size) throw new Error(`Boss Arsenal has ${boss.arsenal.length} cards, expected ${this.bossRules.arsenal.size}`);
      return boss;
    }

    /** The Boss takes its seat after the players (a printing adds what its own seat state needs). */
    seatBoss(boss) { this.players.push(boss); }

    stage() { return this.stages[this.stageIndex]; }
    /** The current stage's numbers, as the printing reads them (its Stage card, or the ladder's definition). */
    stageRules() { return this.stageRuleList[this.stageIndex]; } stageHp(index, rules) { return this.coop ? rules.coopHp : rules.hp; } /* a stage's Boss HP (a ruleset may name its own) */

    loadStage(index) {
      const stage = this.stages[index]; const rules = this.stageRuleList[index]; const profile = this.bossProfiles[index]; const boss = this.boss;
      const hp = this.stageHp(index, rules);
      Object.assign(boss, { character: profile, hp, maxHp: hp, atk: number(profile.stats?.ATK) + number(rules.attackBonus), def: number(profile.stats?.DEF), speed: number(profile.stats?.Speed), tempSpeed: 0, statuses: [], nextAttackPower: 0, tempo: false, defeated: false, lastDamagedBy: null, guardCard: null });
      // A fresh, fully shuffled Arsenal at the start of every stage.
      const everyArsenalCard = [...boss.arsenal];
      boss.deck = this.rng.shuffle(everyArsenalCard.slice()); boss.discard = []; boss.hand = []; boss.played = boss.played.filter((card) => boss.equipment.includes(card));
      this.reportShuffle(boss.id, "setup", boss.deck.length);
      this.stageIndex = index; this.pendingStage = null;
      this.startEncounter(index);
      if (index === this.stages.length - 1) this.styleVictoryEligible = this.players.some((player) => !player.isBoss && player.beltIndex === this.definition.progression.belts.length - 1);
      this.stageLog.push({ stage: stage.id, profile: profile.catalogId, round: this.round, hp });
      this.emit({ type: "boss-stage", stage: stage.id, profile: profile.catalogId, hp });
    }

    // ---- Personal encounters (engine/bosses/boss-encounter.mjs) ---------------------------------
    encounter() { return this.encounters[this.stageIndex] ?? null; }
    encounterPhase() { const encounter = this.encounter(); return encounter && this.encounterState ? encounter.phases[this.encounterState.phase] : null; }

    startEncounter(index) {
      const encounter = this.encounters[index]; const boss = this.boss;
      this.encounterState = null;
      if (!encounter) return;
      // The encounter's own Arsenal families replace the shared Arsenal for this stage.
      if (encounter.arsenal) { boss.deck = this.rng.shuffle(encounterArsenal(encounter, this.data.byId, []).map((card) => this.cardInstance(card))); boss.discard = []; this.reportShuffle(boss.id, "setup", boss.deck.length); }
      this.encounterState = { phase: 0, turns: 0, base: { atk: boss.atk, def: boss.def, speed: boss.speed }, telegraphed: null, active: null };
      this.emit({ type: "boss-encounter", encounter: encounter.id, title: encounter.title ?? null });
      this.enterPhase(0);
    }

    enterPhase(index) {
      const encounter = this.encounter(); const state = this.encounterState; const boss = this.boss; const phase = encounter.phases[index];
      state.phase = index; state.turns = 0;
      Object.assign(boss, { atk: state.base.atk + (phase.attackBonus ?? 0), def: state.base.def + (phase.defenseBonus ?? 0), speed: state.base.speed + (phase.speedBonus ?? 0) });
      if (phase.arsenalAdd?.length) { boss.deck = this.rng.shuffle([...boss.deck, ...phase.arsenalAdd.map((id) => this.cardInstance(this.data.byId.get(id)))]); this.reportShuffle(boss.id, "effect", boss.deck.length); }
      // A telegraph from the phase before goes back on top of the deck; the new phase announces its own.
      if (state.telegraphed) { boss.deck.push(state.telegraphed.card); state.telegraphed = null; }
      this.emit({ type: "boss-phase", encounter: encounter.id, phase: phase.id, name: phase.name, transition: phase.transition ?? null, index });
      this.telegraph();
    }

    /** Announce the Boss's next Attack: the first Boss Attack in its deck that fits the intent, set aside until then. */
    telegraph() {
      const state = this.encounterState; const boss = this.boss; const phase = this.encounterPhase();
      if (!state || !phase || boss.defeated || boss.hp <= 0) return;
      const intent = intentAt(phase, state.turns);
      const fits = (card) => card.subtype === "Boss Attack" && (!intent.zone || card.zone === intent.zone);
      let at = boss.deck.findLastIndex(fits); // the deck draws from its end
      if (at < 0 && boss.discard.length) { boss.deck = this.rng.shuffle([...boss.deck, ...boss.discard.splice(0)]); this.reportShuffle(boss.id, "refill", boss.deck.length); at = boss.deck.findLastIndex(fits); }
      if (at < 0) { state.telegraphed = null; return; }
      const [card] = boss.deck.splice(at, 1);
      state.telegraphed = { intent, card };
      this.emit({ type: "boss-intent", intent: intent.id, name: intent.name, telegraph: intent.telegraph, card: card.catalogId, zone: card.zone, power: intent.power ?? 0, target: intent.target ?? null });
    }

    /** Enter the deepest phase the Boss's HP has reached (phases never go back). */
    checkEncounterPhase() {
      const encounter = this.encounter(); const state = this.encounterState; const boss = this.boss;
      if (!encounter || !state || boss.hp <= 0 || boss.defeated) return;
      const next = phaseFor(encounter, boss.hp, boss.maxHp, state.phase);
      if (next > state.phase) this.enterPhase(next);
    }

    // ---- Seats -------------------------------------------------------------------------
    humans() { return this.players.filter((player) => !player.isBoss); }
    livingHumans() { return this.humans().filter((player) => !player.eliminated); }
    /** "A player wins a Speed tie against a Boss" (rules ch 14) while the rules data says so: the Boss sorts last on a tie. */
    seatTiebreak(player) { return player.isBoss && this.definition.combat?.playerWinsBossSpeedTies ? Number.MAX_SAFE_INTEGER : super.seatTiebreak(player); }
    knockoutCandidates() { return super.knockoutCandidates().filter((player) => !player.isBoss); }
    gainXp(player, amount, source) { return player?.isBoss ? 0 : super.gainXp(player, amount, source); }
    /** The Boss draws nothing: its Arsenal is revealed, never drawn into a hand. */
    draw(player, amount) { if (!player?.isBoss) super.draw(player, amount); }

    // ---- Round flow ----------------------------------------------------------------------
    advanceAutomaticEvents() {
      let advanced = false;
      // A Boss Turn can end the round; process that new Honor at once so initiative is locked.
      for (let pass = 0; pass < 3; pass += 1) {
        if (this.phase === "Honor" && this.pendingStage !== null && this.winner === null && !this.pendingChoice) this.loadStage(this.pendingStage);
        advanced = super.advanceAutomaticEvents() || advanced;
        this.boss.tempo = false; // Bosses never use Tempo
        const roundBefore = this.round;
        this.stepBossTurn();
        if (this.phase !== "Honor" || this.winner !== null || this.round === roundBefore && this.phase === "Honor") break;
      }
      return advanced;
    }

    finishTurn() {
      if (this.skipRestOfRound) { this.skipRestOfRound = false; this.turnOrderPosition = this.turnOrder.length - 1; }
      return super.finishTurn();
    }

    getLegalActions(playerId = this.activePlayer) {
      if (!this.pendingChoice && this.players[playerId]?.isBoss && this.phase !== "Honor") return [];
      return super.getLegalActions(playerId);
    }

    // ---- Boss Turn -------------------------------------------------------------------------
    bossAttacksAllowed() {
      const rules = this.stageRules(); const phase = this.encounterPhase();
      if (phase?.[this.coop ? "coopAttacksPerTurn" : "attacksPerTurn"]) return phase[this.coop ? "coopAttacksPerTurn" : "attacksPerTurn"];
      if (this.coop) return rules.coopAttacksPerTurn;
      return this.isEnraged() ? rules.enrage.attacksPerTurn : rules.attacksPerTurn;
    }

    /** The solo Enrage Threshold of this stage, or null (co-op never Enrages; DDB-RUL-108: a stage may have none). */
    enrageThreshold() { return this.coop ? null : this.stageRules().enrage?.hpAtMost ?? null; }
    isEnraged() { const threshold = this.enrageThreshold(); return threshold !== null && this.boss.hp <= threshold; }

    bossTarget(attackNumber) {
      const candidates = this.livingHumans().filter((player) => player.hp > 0 && !this.hasStatus(player, "untargetable"));
      if (!candidates.length) return null;
      if (!this.coop) return candidates[0];
      const lowest = (pool) => { const min = Math.min(...pool.map((player) => player.hp)); return this.rng.pick(pool.filter((player) => player.hp === min)); };
      const highest = (pool) => { const max = Math.max(...pool.map((player) => player.hp)); return this.rng.pick(pool.filter((player) => player.hp === max)); };
      // A telegraphed intent may aim its Attack at the healthiest fighter instead.
      if (attackNumber === 0 && this.encounterState?.telegraphed?.intent.target === "highestHp") return highest(candidates);
      if (attackNumber === 0) return lowest(candidates);
      const others = candidates.filter((player) => player.id !== this.bossTurn.firstTargetId);
      return others.length ? lowest(others) : lowest(candidates);
    }

    drawArsenal() {
      const boss = this.boss;
      if (!boss.deck.length && boss.discard.length) { boss.deck = this.rng.shuffle(boss.discard.splice(0)); this.reportShuffle(boss.id, "refill", boss.deck.length); }
      return boss.deck.pop() ?? null;
    }

    revealUntilAttack(target) {
      const boss = this.boss;
      for (let guard = 0; guard < 64; guard += 1) {
        const card = this.drawArsenal(); if (!card) return null;
        this.emit({ type: "boss-reveal", card: card.catalogId, subtype: card.subtype });
        if (card.subtype === "Boss Attack") return card;
        if (card.subtype === "Boss Technique") { this.resolveTechnique(card, target); boss.discard.push(card); continue; }
        if (card.subtype === "Boss Defense") this.replaceGuard(card);
      }
      return null;
    }

    resolveTechnique(card, target) {
      printing.revealTechnique(this, card, target);
      this.emit({ type: "boss-technique", card: card.catalogId });
    }

    /** A revealed Boss Defense becomes the face-up Boss Guard; the one it replaces goes to the Arsenal discard. */
    replaceGuard(card) {
      const boss = this.boss; const replaced = boss.guardCard;
      if (replaced) boss.discard.push(replaced);
      boss.guardCard = card;
      this.emit({ type: "boss-guard", card: card.catalogId, zone: card.zone });
      printing.profileEvent(this, BOSS_EVENTS.bossGuardPlaced, { card, replaced });
    }

    stepBossTurn() {
      const boss = this.boss;
      if (this.winner !== null || this.pendingChoice || this.phase === "Honor" || this.players[this.activePlayer] !== boss) return;
      if (!this.bossTurn) { this.bossTurn = { attacks: 0, firstTargetId: null }; this.beginBossTurn(); if (this.pendingChoice || this.winner !== null) return; }
      if (!boss.defeated && boss.hp > 0 && this.bossTurn.attacks < this.bossAttacksAllowed()) {
        const target = this.bossTarget(this.bossTurn.attacks);
        const telegraphed = this.bossTurn.attacks === 0 ? this.encounterState?.telegraphed : null;
        // The turn's first Attack is the one telegraphed, when there is one; the rest reveal as usual.
        const attack = target && (telegraphed ? telegraphed.card : this.revealUntilAttack(target));
        if (telegraphed && attack) { this.encounterState.telegraphed = null; this.encounterState.active = telegraphed; if (telegraphed.intent.power) this.addStatus(boss, { action: "modifyAttackPower", amount: telegraphed.intent.power, duration: "nextAttack", sourceId: "intent" }); }
        if (target && attack) {
          if (this.bossTurn.attacks === 0) this.bossTurn.firstTargetId = target.id;
          this.bossTurn.attacks += 1;
          if (this.bossTurn.pendingPower) { this.addStatus(boss, { action: "modifyAttackPower", amount: this.bossTurn.pendingPower, duration: "nextAttack", sourceId: "profile" }); this.bossTurn.pendingPower = 0; }
          boss.hand.push(attack);
          if (this.beginAttack(boss.id, attack, { targetId: target.id, zone: attack.zone })) return; // the defender now answers
          boss.hand.splice(boss.hand.indexOf(attack), 1); boss.discard.push(attack);
        }
      }
      this.endBossTurn();
    }

    beginBossTurn() { printing.profileEvent(this, BOSS_EVENTS.bossTurnBegins, {}); }

    endBossTurn() {
      const boss = this.boss;
      discardBossPlay(boss);
      this.bossTurn = null;
      if (this.encounterState) { this.encounterState.active = null; this.encounterState.turns += 1; if (!this.encounterState.telegraphed) this.telegraph(); }
      if (this.winner === null && this.players[this.activePlayer] === boss) this.finishTurn();
    }

    // ---- Combat hooks ----------------------------------------------------------------------
    resolveAttack(attacker, defender, card, options = {}) {
      const boss = this.boss;
      const guardUsed = defender === boss ? printing.guardAgainst(this, card, options.zone ?? card?.zone) : null;
      const result = super.resolveAttack(attacker, defender, card, options);
      if (guardUsed && result) this.spendGuard(guardUsed);
      if (result) printing.profileEvent(this, BOSS_EVENTS.strikeResolved, { attacker, defender, card, zone: options.zone ?? card?.zone ?? null, result });
      if (result && attacker === boss && result.damage === 0) this.onBossAttackBlocked(defender, result, card);
      if (result && defender === boss) this.checkEncounterPhase();
      return result;
    }

    /** The Boss Guard a matching Attack used goes to the Arsenal discard once that whole Attack has resolved. */
    spendGuard(guard) {
      const boss = this.boss;
      boss.discard.push(guard);
      if (boss.guardCard === guard) boss.guardCard = null;
    }

    onBossAttackBlocked(defender, result, card = null) {
      const boss = this.boss;
      // Counterplay: blocking a telegraphed Attack can hurt or expose the Boss, as its intent says.
      const active = this.encounterState?.active;
      if (active && card && active.card.instanceId === card.instanceId && active.intent.counter) {
        const { selfDamage = 0, exposeDefense = 0 } = active.intent.counter;
        if (selfDamage) { boss.hp = Math.max(0, boss.hp - selfDamage); boss.lastDamagedBy = defender.id; }
        if (exposeDefense) this.addStatus(boss, { action: "modifyDefense", amount: -exposeDefense, duration: "endOfRound", sourceId: "intent" });
        this.emit({ type: "boss-countered", intent: active.intent.id, by: defender.id, selfDamage, exposeDefense });
        this.encounterState.active = null;
        this.checkEncounterPhase();
      }
      printing.profileEvent(this, BOSS_EVENTS.bossAttackBlocked, { defender, result });
    }

    firstThisRound(player, key) { const usage = player.effectUsage.round; if (usage[key]) return false; usage[key] = true; return true; }

    playCard(player, card, options = {}) {
      const subtype = card?.subtype; const phase = this.phase;
      const played = super.playCard(player, card, options);
      if (played && !player.isBoss) printing.profileEvent(this, BOSS_EVENTS.cardPlayed, { player, card, subtype, phase });
      return played;
    }

    // A ruleset whose purchase may ask how it is paid first (completePurchase) reports the purchase once it completes.
    buy(player, card) { return typeof super.completePurchase === "function" ? super.buy(player, card) : this.reportPurchase(player, card, () => super.buy(player, card)); }
    completePurchase(player, card) { return this.reportPurchase(player, card, () => super.completePurchase(player, card)); }
    reportPurchase(player, card, purchase) {
      const paid = this.purchasePlan(player, card).price; // the Focus this purchase costs, after discounts
      const bought = purchase();
      if (bought && !player.isBoss) printing.profileEvent(this, BOSS_EVENTS.marketPurchase, { player, card, paid });
      return bought;
    }

    setEquipmentReady(player, card, ready) {
      const changed = super.setEquipmentReady(player, card, ready);
      if (changed && !player.isBoss) printing.profileEvent(this, BOSS_EVENTS.equipmentReadied, { player, card, ready });
      return changed;
    }

    // ---- Stage victory, scenario victory and defeat ---------------------------------------
    /** A Boss falls: the printed Stage heal (its `victoryHeal`), for the active fighter, or each active one in co-op. */
    healAfterStage(rules) {
      const healed = this.bossRules.stageVictory.coopHealsEachActive ? this.livingHumans() : this.livingHumans().slice(0, 1);
      for (const player of healed) player.hp = Math.min(player.maxHp, player.hp + rules.victoryHeal);
    }

    defeatBoss() {
      const boss = this.boss; const stage = this.stage(); const rules = this.stageRules(); const final = this.stageIndex === this.stages.length - 1;
      const killer = boss.lastDamagedBy !== null && boss.lastDamagedBy !== undefined ? this.players[boss.lastDamagedBy] : null;
      boss.hp = 0; boss.defeated = true;
      this.emit({ type: "boss-defeated", stage: stage.id, profile: boss.character.catalogId, by: killer?.id ?? null });
      const brown = this.definition.progression.belts.length - 2;
      if (killer && !killer.isBoss) {
        this.gainXp(killer, rules.koXp, "boss-stage");
        if (killer.beltIndex === brown) { killer.examProgress.koWhileBrown = true; this.checkBeltExam(killer); } // Bosses count for the Licensing Final.
      }
      this.healAfterStage(rules);
      if (final) {
        // Promote to Black immediately if this KO finished the Licensing Final with enough XP.
        const black = this.definition.progression.belts.length - 1;
        if (killer && killer.beltIndex === brown && killer.xp >= this.definition.progression.belts[black].xp) { killer.beltIndex = black; killer.promotionHistory.push({ from: brown, to: black, belt: "Black", round: this.round, xp: killer.xp }); this.emit({ type: "promotion", player: killer.id, from: brown, to: black, belt: "Black" }); }
        return this.declareWinner(killer && !killer.isBoss ? killer : this.livingHumans()[0], this.styleVictoryEligible ? "style-victory" : "final-boss");
      }
      this.revealLocation(); // the normal KO Scene Change
      this.refillMarket(true); this.marketPurchasedThisRound = true; // replaces this round's end-of-round refresh
      this.pendingStage = this.stageIndex + 1;
      // DDB-RUL-001/002: a player who KO'd the Boss on their own turn finishes Ascend and Hide;
      // everyone else skips the rest of the round. Outside a player turn, transition at once.
      this.skipRestOfRound = true;
      if (this.players[this.activePlayer] === boss) { discardBossPlay(boss); this.bossTurn = null; this.pendingChoice = null; this.finishTurn(); }
      return false;
    }

    checkModeWinner() {
      if (this.winner !== null) return true;
      const outcome = this.processKnockouts();
      if (this.winner !== null) return true;
      if (this.boss.hp <= 0 && !this.boss.defeated && this.defeatBoss()) return true;
      if (this.winner !== null) return true;
      if (!this.livingHumans().length) return this.declareWinner(this.boss, "boss-victory");
      if (this.roundLimitReached) return this.declareWinner(this.boss, "round-limit");
      if (outcome.knocked?.length) this.revealLocation();
      if (this.players[this.activePlayer]?.eliminated && this.phase !== "Honor") { this.pendingChoice = null; this.finishTurn(); }
      return this.winner !== null;
    }

    result() {
      const base = super.result();
      return { ...base, boss: { stagesCleared: this.stageLog.filter((entry, index) => index < this.stageIndex || this.boss.defeated).length, stageIndex: this.stageIndex, profiles: this.bossProfiles.map((card) => card.catalogId), hp: this.boss.hp, playersWon: this.winner !== null && this.winner !== this.boss.id } };
    }
  };
}
