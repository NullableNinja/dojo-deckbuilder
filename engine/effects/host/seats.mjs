// Host capabilities: Seats, the fighters at the table: turn and phase, HP, Focus, Tempo, limits, turn facts and acting as a fighter.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { PENDING, runOps } from "../effect-program.mjs";
import { printedFocusGain } from "../status-service.mjs";
import { isKataCard } from "./shared.mjs";

export function seatsCapabilities(game) {
  return { ...seatFacts(game), ...seatHealth(game), ...seatTurnFacts(game), ...seatLabels(game) };
}

/** Who is at the table: turn, phase, HP, Tempo, opponents, limits, and the program choice and contribution plumbing. */
function seatFacts(game) {
  const seat = (id) => game.players[id];
  const strike = (run) => run.ctx;
  return {
    isActive: (id) => id === game.activePlayer,
    isBoss: (id) => Boolean(seat(id)?.isBoss),
    phase: () => game.phase,
    hp: (id) => seat(id)?.hp ?? 0,
    maxHp: (id) => seat(id)?.maxHp ?? 0,
    hasTempo: (id) => Boolean(seat(id)?.tempo),
    opponentId: (id) => game.opponentOf(seat(id))?.id ?? null,
    opponentIds: (id) => game.activeOpponentsOf(seat(id)).map((opponent) => opponent.id),
    periodKey: (period) => period === "round" ? `${game.round}` : `${game.round}:${game.turns}`,
    limitUses: (key) => game.sp().usage[key] ?? 0,
    useLimit: (key) => { game.sp().usage[key] = (game.sp().usage[key] ?? 0) + 1; },
    attackedThisTurn: (id) => Boolean(seat(id)?.turnStats?.attacked),
    blockedSinceOwnHide: (id) => Boolean(game.sp().blockedSinceHide[id]),
    choose: (run, request) => {
      // The player already answered as the card was declared (sp-precommit, sp-declare-use in game.mjs); an answer
      // that is no longer offered falls back to the first option.
      if (request.kind === "option" && run.sourceId in game.sp().precommit) {
        const index = game.sp().precommit[run.sourceId];
        delete game.sp().precommit[run.sourceId];
        return request.options.some((option) => option.index === index) ? index : request.options[0].index;
      }
      // Before damage, a strike cannot wait for an answer: the first legal answer is taken (a known Phase 3 limit,
      // logged). After the strike (onHit, onBlock, afterResolve) the choice waits for its player like any other.
      if (game.combat && !["onHit", "onBlock", "afterResolve"].includes(run.trigger)) {
        game.emit({ type: "program-auto-choice", player: run.actorId, card: run.catalogId, kind: request.kind });
        return request.kind === "option" ? request.options[0].index : request.cards.slice(0, request.prefer === "max" ? request.max : request.min);
      }
      return PENDING;
    },
    contribution: (run, op) => {
      const ctx = strike(run);
      const player = seat(run.actorId);
      const card = game.findInstance(player, run.sourceId);
      if (!card || !player.equipment.includes(card) || !ctx.attackCard) return;
      const defending = ctx.defensePlayed !== undefined;
      // Weapon bonuses are part of Attack Power (rules glossary: Attack Power), so they give nothing while defending.
      if (op.options.handler === "paperfu.weaponContribution" && !defending) {
        const amount = game.weaponAtkGiven(player, card, op.options.amount, ctx);
        if (amount) { ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + amount; game.markUse(player, card); }
      }
      // An Armor the strike ignores ("ignores only its Armor DEF") gives it nothing and so takes no wear from it.
      // Armor adds DEF only to its wearer's defense, and only against its printed zones (rules glossary: Armor).
      if (op.options.handler !== "paperfu.armorContribution" || !defending || !(op.options.zones.includes(ctx.zone) || op.options.zones.includes("Any"))) return;
      // "Ignore all matching Armor DEF" counts how much DEF it ignored (read by the exit check).
      const mods = game.sp().strikeMods[ctx.attackCard.instanceId];
      // The matching Armor a Location counts for this strike is counted whatever else ignores it.
      const kept = mods?.keepHighestArmor ? game.keptArmor(player, ctx.zone, mods) : undefined;
      if (mods?.ignoreAllArmor) { mods.ignoredArmorDef = (mods.ignoredArmorDef ?? 0) + op.options.amount; return; }
      if (mods?.ignoreArmor?.includes(card.instanceId)) return;
      if (mods?.keepHighestArmor && kept !== card.instanceId) return;
      ctx.defenseModifier = (ctx.defenseModifier ?? 0) + op.options.amount; game.markUse(player, card);
    },
    draw: (id, amount) => game.draw(seat(id), amount),
  };
}

/** Focus gained, HP recovered and lost, and the facts of this Yell and turn. */
function seatHealth(game) {
  const seat = (id) => game.players[id];
  return {
    gainFocus: (run, amount, { printed }) => {
      const player = seat(run.actorId);
      let gained = amount;
      // A Denied stamp takes 1 from a printed Focus gain on its owner's own turn and is spent (printedFocusGain).
      if (printed) gained -= printedFocusGain(game.sp().ledger, game.statusRules, player.id, amount, player.id === game.activePlayer).reduction;
      game.gainFocusFor(player, Math.max(0, gained));
    },
    heal: (id, amount) => { const player = seat(id); player.hp = Math.min(player.maxHp, player.hp + amount); },
    /** The conscious fighters a player controls: the active one, then the bench (by roster place). */
    ownConsciousFighters: (id) => {
      const player = seat(id);
      const active = player && player.hp > 0 ? [{ key: "active", name: player.character?.name ?? "Your fighter" }] : [];
      return [...active, ...game.consciousBench(player).map(({ fighter, index }) => ({ key: index, name: fighter.character?.name ?? fighter.name ?? `Fighter ${index + 1}` }))];
    },
    healOwnFighter: (id, key, amount) => {
      const player = seat(id);
      if (key === "active") { player.hp = Math.min(player.maxHp, player.hp + amount); return; }
      const fighter = player.roster?.[key];
      // A K.O.'d fighter is not healed: bringing one back is a Revive (rules glossary: Revive).
      if (fighter && fighter.hp > 0) fighter.hp = Math.min(fighter.maxHp ?? fighter.hp, fighter.hp + amount);
    },
    /** "After that Consumable resolves, ...": run once the event's Consumable use has resolved (a cancelled one gives nothing). */
    afterEventConsumable: (run, ops) => {
      const cardId = run.ctx.eventCard?.instanceId ?? run.ctx.eventCardId;
      if (!cardId) return false;
      (game.sp().afterConsumable ??= []).push({ playerId: run.actorId, cardId, sourceId: run.sourceId, catalogId: run.catalogId, ops });
      return true;
    },
    // HP lost to an effect can end the match at any moment (a reflected hit after the strike's own K.O. check).
    // noKoCredit: a K.O. by this loss gives no opposing fighter K.O. credit.
    loseHP: (run, id, amount, { noKoCredit = false } = {}) => {
      const fighter = seat(id);
      const lost = game.loseHp(fighter, amount, run.catalogId);
      if (noKoCredit && lost && fighter.hp <= 0) fighter.lastDamagedBy = null;
      game.checkWinner();
    },
    isOver: () => game.winner !== null,
    /** A different Attack card this player played against that fighter earlier this Yell dealt no actual HP loss. */
    blockedEarlierThisYell: (run, targetId) => {
      const current = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
      return (game.sp().yellStrikes?.[run.actorId] ?? []).some((strike) => strike.blocked && strike.targetId === targetId && strike.cardId !== current);
    },
    turnFact: (id, kind) => {
      const stats = seat(id)?.turnStats ?? {};
      if (kind === "drewInYell") return Boolean(game.sp().yellDraws?.[id]);
      if (kind === "playedKata") return (game.sp().played[id] ?? []).some(isKataCard);
      if (kind === "usedConsumable") return Boolean(stats.usedConsumableThisTurn) && id === game.activePlayer;
      if (kind === "equipped") return Boolean(stats.equippedThisTurn) && id === game.activePlayer;
      return false;
    },
  };
}

/** Tempo, Focus and Reversal spending; what each fighter played, hit and blocked this turn; restrictions. */
function seatTurnFacts(game) {
  const seat = (id) => game.players[id];
  return {
    /** The follow-up once for each player in turn, each as its own actor (their choices queue in that order). */
    forEachPlayer: (run, ops) => {
      const location = game.currentLocation;
      for (const player of game.scenePlayers()) {
        const outcome = runOps({ host: game.host(), actorId: player.id, sourceId: run.sourceId, catalogId: run.catalogId, ctx: game.sceneContext(player, location, run.ctx.locationEvent), actionKey: game.sp().action, trigger: run.trigger }, ops);
        if (!outcome.done) game.queueProgramChoice(outcome.continuation);
      }
    },
    spendTempo: (id) => { seat(id).tempo = false; },
    tempoSpent: (id) => Boolean(game.tableOptions.tempo) && !seat(id)?.tempo,
    /** "Your next Kata this turn grants N bonus Focus" (one at a time: copies do not stack). */
    nextKataBonus: (run, focus) => { game.sp().kataBonus[run.actorId] = { focus, sourceId: run.sourceId }; },
    focus: (id) => seat(id)?.focus ?? 0,
    spendFocus: (id, amount) => { const player = seat(id); if (!player || player.focus < amount) return false; player.focus -= amount; return true; },
    /** Did this Attack card (by instance), played by this player this Yell, cost that fighter HP? */
    hitTargetThisYell: (id, cardId, targetId) => (game.sp().yellStrikes?.[id] ?? []).some((strike) => strike.cardId === cardId && strike.targetId === targetId && !strike.blocked),
    reversalAvailable: (id) => !seat(id)?.reversalUsedThisRound && !game.restricted(id, "normalReversal"),
    spendReversal: (id) => { seat(id).reversalUsedThisRound = true; },
    blockedAttacksThisTurn: (id) => (seat(id)?.played ?? []).filter((card) => (game.sp().blockedAttacks[id] ?? []).includes(card.instanceId)),
    whollyBlockedAttacksThisTurn: (id) => (seat(id)?.played ?? []).filter((card) => (game.sp().whollyBlocked?.[id] ?? []).includes(card.instanceId)),
    blockingDefenses: (id) => game.sp().blockingDefenses[id] ?? [],
    handAtDeclaration: (id) => game.sp().declaredHand[id] ?? null,
    /** The hand of the run's Attack's target as that Attack was declared (its current hand when none was recorded). */
    targetHandAtDeclaration: (run) => {
      const id = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
      const recorded = id ? game.sp().declaredTargetHand?.[id] : undefined;
      const target = run.bindings?.fighters?.target ?? game.opponentOf(seat(run.actorId))?.id;
      return recorded ?? seat(target)?.hand.length ?? 0;
    },
    /** Has this player begun a turn this round (its own Initiate has come, or is in progress)? */
    // During Honor the round's turn order is still being locked, so no turn has begun yet (rules glossary: Round).
    turnBegunThisRound: (id) => { const at = game.turnOrder.indexOf(id); return game.phase !== "Honor" && at >= 0 && at <= game.turnOrderPosition; },
    attackFacts: (id) => seat(id)?.comboFacts?.turnAttacks ?? [],
    blocksThisRound: (id) => seat(id)?.comboFacts?.roundBlocks ?? [],
    promotedThisTurn: (id) => game.sp().promoted?.[id] === `${game.round}:${game.turns}`,
    /** "The target's controller ...": these operations run as that fighter's controller. */
    actAsFighter: (run, fighterId, ops) => game.actAsFighter(run, fighterId, ops),
    attacksThisTurn: (id) => seat(id)?.comboFacts?.turnAttacks?.length ?? 0,
    hitSinceOwnHide: (id) => Boolean(game.sp().hitSinceHide[id]),
    playedThisTurn: (id, exceptId) => (game.sp().played[id] ?? []).filter((card) => card.instanceId !== exceptId),
    yellFact: (id, kind) => {
      const stats = seat(id)?.turnStats ?? {};
      if (kind === "completedActualAttackThisYell") return Boolean(stats.attacked);
      if (kind === "completedConsumableUseThisYell") return (stats.consumableCount ?? 0) > 0;
      return false;
    },
    restrictActions: (run, options) => {
      game.sp().restrictions.push({ player: run.actorId, actions: [...options.actions], expires: options.expires, release: options.releaseEvent ?? null, source: run.catalogId, round: game.round });
      // The same event as restrictFighter, so the fight log says which card locked what (mat-clunky PR 3).
      game.report({ type: "fighter-restricted", player: run.actorId, actions: [...options.actions], expires: options.expires, source: run.catalogId });
    },
  };
}

/** Finite effects, the opponents a fighter may target, and fighter names. */
function seatLabels(game) {
  const seat = (id) => game.players[id];
  return {
    registerFiniteEffect: (run, options, ops) => {
      // "Only 1 such delivery from this card may be pending": one per controller and catalog entry.
      if (options.maxPending && game.sp().finite.filter((entry) => entry.player === run.actorId && entry.catalogId === run.catalogId && entry.event === options.event).length >= options.maxPending) return;
      game.sp().finite.push({ player: run.actorId, event: options.event, expires: options.expires, ops: structuredClone(ops), sourceId: run.sourceId, catalogId: run.catalogId });
    },
    /** Learned Combos: the fighters a Combo may choose, the Attacks it may play, and that play. */
    targetableOpponents: (id) => game.legalTargets(seat(id)).filter((target) => game.isOpponent(seat(id), target)).map((target) => target.id),
    fighterName: (id) => seat(id)?.character?.name ?? seat(id)?.name ?? `Player ${id + 1}`,
  };
}
