// Host capabilities: Strike, the Attack in progress: its outcome, Power, Guard, Speed, Piercing, riders and strike procedures.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { runOps } from "../effect-program.mjs";
import { plainProgram } from "../effect-compositions.mjs";
import { performStrikeProcedure } from "../strike-procedures.mjs";

export function strikeCapabilities(game) {
  return { ...strikeAdjustments(game), ...strikeModifiers(game), ...strikeProcedures(game) };
}

/** The strike just finished or in progress: its outcome, Armor and Weapon adjustments, and what it paid. */
function strikeAdjustments(game) {
  const seat = (id) => game.players[id];
  return {
    /** How the strike just finished: its damage, and whether a played Defense Blocked it. */
    strikeOutcome: () => { const event = [...game.events].reverse().find((entry) => entry.type === "attack"); return event ? { damage: event.damage, blocked: event.damage === 0 && Boolean(event.defense), zone: event.zone } : {}; },
    afterStrike: (run, effect) => { if (game.sp().attack) game.sp().attack.after.push(effect); else effect(); },
    /** "After this strike, ...": these operations run once the strike resolves, with its outcome. */
    runAfterStrike: (run, ops) => {
      const host = game.host();
      host.afterStrike(run, () => {
        const outcome = runOps({ ...run, host, ctx: { ...run.ctx, ...host.strikeOutcome() } }, ops);
        if (!outcome.done) game.queueProgramChoice(outcome.continuation);
      });
    },
    /** Changes to the strike of the Attack in this run's context: Character DEF ignored, a damage cap before Barrier. */
    adjustStrike: (run, { ignoreCharacterDefense = 0, cap, ignoreWeaponTotal = 0, ignoreWeapon = null, ignoreOngoingGuard = false, noOwnWeaponAttack = false, ignoreArmor = [], ignoreAllArmor = false, keepHighestArmor = null }) => {
      const id = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
      if (!id) return false;
      const mods = game.sp().strikeMods[id] ??= {};
      if (ignoreCharacterDefense) mods.ignoreCharacterDefense = (mods.ignoreCharacterDefense ?? 0) + ignoreCharacterDefense;
      if (ignoreWeaponTotal) mods.ignoreWeaponTotal = (mods.ignoreWeaponTotal ?? 0) + ignoreWeaponTotal;
      if (ignoreWeapon) (mods.ignoreWeapon ??= {})[ignoreWeapon.id] = (mods.ignoreWeapon[ignoreWeapon.id] ?? 0) + ignoreWeapon.amount;
      if (cap !== undefined) mods.cap = Math.min(mods.cap ?? Infinity, cap);
      if (ignoreOngoingGuard) mods.ignoreOngoingGuard = true;
      if (noOwnWeaponAttack) mods.noOwnWeaponAttack = true;
      // "That strike ignores only that Armor's DEF": the named Armor instances contribute nothing to it.
      if (ignoreArmor.length) mods.ignoreArmor = [...(mods.ignoreArmor ?? []), ...ignoreArmor];
      // "Ignore all matching Armor DEF for that strike": every Armor covering its zone, counted as the strike is worked out.
      if (ignoreAllArmor) mods.ignoreAllArmor = true;
      // "Only the highest-DEF matching Armor card contributes": the matching Armor it wears is counted under this name.
      if (keepHighestArmor) mods.keepHighestArmor = keepHighestArmor;
      return true;
    },
    strikeIgnoresAllArmor: (run) => Boolean(game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.ignoreAllArmor),
    strikeIgnoredArmor: (run) => game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.ignoredArmorDef ?? 0,
    /** The attacker's equipped Weapons whose Weapon ATK would be positive against this target. */
    positiveWeapons: (attackerId, targetId) => (seat(attackerId)?.equipment ?? []).filter((card) => game.printedWeaponAtk(card) > 0 && !game.weaponSuppressed(card, targetId)),
    /** The Weapons (instance ids) that gave this strike a positive Weapon ATK. */
    strikeWeaponBonus: (run) => Object.entries(game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.weaponGiven ?? {}).filter(([, amount]) => amount > 0).map(([id]) => id),
    suppressWeapon: (run, weaponId) => { game.sp().weaponSuppressions.push({ weaponId, against: run.actorId }); },
    borrowCharacterAttack: (run, cap) => {
      const ctx = run.ctx;
      const attacker = seat(run.actorId), target = seat(game.sp().attack?.defenderId ?? game.opponentOf(attacker)?.id);
      if (!ctx.attackCard || !target) return false;
      const printed = Number(target.character?.stats?.ATK ?? target.atk) || 0;
      const ownWeapons = Object.values(game.sp().strikeMods[ctx.attackCard.instanceId]?.weaponGiven ?? {}).reduce((total, amount) => total + amount, 0);
      // "Replace your Character ATK with the target's printed Character ATK (maximum N); your Weapons add nothing":
      // the attacker's own ATK and the Weapon ATK already given are taken back as the capped value is added.
      ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + Math.min(cap, printed) - attacker.atk - ownWeapons;
      return true;
    },
    /** What this card paid under a name earlier in this strike (a Defense's cost, read again when it Blocks). */
    rememberPaid: (run, name, paid) => { if (game.sp().attack) game.sp().attack.paid[`${run.sourceId}|${name}`] = paid; },
    paidThisStrike: (run, name) => game.sp().attack?.paid?.[`${run.sourceId}|${name}`],
  };
}

/** Tempo on the strike, Power, Guard, Speed, Piercing, Flow and the next Attack and Defense riders. */
function strikeModifiers(game) {
  const seat = (id) => game.players[id];
  const strike = (run) => run.ctx;
  return {
    /** Did the struck fighter spend Tempo on its Defense against this strike (by the normal rule or a card's trade)? */
    defenderSpentTempoOnStrike: () => { const attack = game.sp().attack; return Boolean(attack?.defenseCard) && Boolean(attack.defenderTempoBefore) && !seat(attack.defenderId)?.tempo; },
    /** Did this Attack's player spend Tempo on it? */
    tempoSpentOnStrike: (run) => { const attack = game.sp().attack; return Boolean(attack) && attack.attackerId === run.actorId && Boolean(attack.attackerTempoBefore) && !seat(run.actorId)?.tempo; },
    modifyAttackPower: (run, op, amount, scope) => {
      const ctx = strike(run);
      const player = seat(run.actorId);
      // "Your next Attack this turn", granted as an Attack is declared: the Attack being declared has already taken its
      // riders and is not its own next Attack, so the bonus waits as a rider for the next declaration (riders end at Hide).
      // No source is named, so a later play of this same card can take it.
      if (scope === "nextAttackThisTurn" && run.trigger === "onAttackDeclared") { game.sp().riders.push({ player: player.id, sourceId: null, power: amount }); return; }
      // Otherwise turnBound lets the Hide take back a bonus no Attack used.
      if (scope === "nextAttackThisTurn") { player.nextAttackPower += amount; game.sp().turnBound[player.id] = (game.sp().turnBound[player.id] ?? 0) + amount; return; }
      // A Location's bonus for the event's Attack: held in that Attack's record until its strike.
      if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record && game.isCurrentScene(run)) record.power += amount; return; }
      // The Attack whose declaration this source heard: held for that Attack until its strike.
      if (scope === "heardAttack") { game.holdHeardAttackPower(ctx.attackCard ?? { instanceId: ctx.attackCardId }, amount); return; }
      if (scope === "nextAttack" || !ctx.attackCard) { player.nextAttackPower += amount; return; }
      if (op.target === "opponent") ctx.opponentAttackPowerModifier = (ctx.opponentAttackPowerModifier ?? 0) + amount;
      else ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + amount;
    },
    // "Your (or the opponent's) next Attack gets ±N Power": a status the core spends on that fighter's next strike.
    holdNextAttackPower: (run, id, amount) => { const fighter = seat(id); if (fighter && amount) game.addStatus(fighter, { action: "modifyAttackPower", amount, duration: "nextAttack", sourceId: run.sourceId }); },
    // "Gain +N Speed until the end of the round".
    modifySpeed: (run, id, amount) => { const fighter = seat(id); if (fighter && amount) game.changeSpeed(fighter, amount, "endOfRound", run.sourceId); },
    /** "You cannot make a Reversal from this Block": the core keeps this Block's Reversal window shut. */
    forgoBlockReversal: (run) => { seat(run.actorId).forgoBlockReversal = true; },
    modifyGuard: (run, op, amount) => {
      const ctx = strike(run);
      if (op.target === "opponent") ctx.opponentGuardModifier = (ctx.opponentGuardModifier ?? 0) + amount;
      else ctx.guardModifier = (ctx.guardModifier ?? 0) + amount;
    },
    piercing: (run, amount, scope) => {
      const ctx = strike(run);
      // A Location's Piercing for the event's Attack: held in that Attack's record until its strike.
      if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record && game.isCurrentScene(run)) record.piercing += amount; return; }
      // Outside a strike, Piercing waits on the fighter as a status for their next Attack.
      if (ctx.attackCard) ctx.piercing = (ctx.piercing ?? 0) + amount; else game.addStatus(seat(run.actorId), { action: "piercing", amount, duration: "nextAttack", sourceId: run.sourceId }); },
    grantFlow: (run, scope) => {
      const ctx = strike(run);
      if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record) record.flow = true; return; }
      if (ctx.attackCard) ctx.flow = true; else seat(run.actorId).nextAttackFlow = true;
    },
    speed: (id) => (seat(id) ? game.currentSpeed(seat(id)) : 0),
    /** A fighter's Speed as the event's Attack was declared (the scene's record of it), or undefined. */
    speedAtDeclaration: (run, id) => (run.ctx.declaredSpeeds ?? game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.speeds)?.[id],
    /** Does an Armor equipped to this fighter cover the zone? */
    armorCovers: (id, zone) => Boolean(zone) && (seat(id)?.equipment ?? []).some((card) => game.armorZones(card).includes(zone)),
    /** A Weapon's printed Attack Bonus: the amount its program contributes while equipped. */
    printedWeaponBonus: (catalogId) => {
      const op = plainProgram(game.data.secondPrinting.programs.get(catalogId) ?? [])?.find((entry) => entry.options?.handler === "paperfu.weaponContribution");
      return Number(op?.options?.amount) || 0;
    },
    addNextAttackRider: (run, rider) => { game.sp().riders.push({ player: run.actorId, sourceId: run.sourceId, ...rider }); },
    addNextDefenseGuard: (run, guard) => { (game.sp().defenseRiders ??= []).push({ player: run.actorId, sourceId: run.sourceId, guard }); },
  };
}

/** Guard trades and stamps, deferred follow-ups, exact prevention and strike procedures. */
function strikeProcedures(game) {
  const seat = (id) => game.players[id];
  return {
    /** Spend Tempo for Guard "instead of its normal benefit": when the normal benefit applies anyway (Tempo held and
     * unspent), only the difference is added; otherwise the Tempo is spent here. Returns the Guard to add. */
    spendTempoForGuard: (run, guard) => {
      const player = seat(run.actorId);
      if (!player?.tempo) return 0;
      const attacker = game.opponentOf(player);
      const normal = game.hasTempoAdvantage(player, attacker) ? game.tempoAmount(player, attacker, "guard") : 0;
      if (!normal) player.tempo = false;
      return guard - normal;
    },
    guardStamp: (run, zone, guard) => { game.sp().guardStamps.push({ player: run.actorId, zone, guard }); },
    /** Hold effects for the incoming strike a Reaction answered: when it is Blocked, or once it has resolved. */
    deferToStrike: (run, event, ops) => {
      const attackId = run.ctx.attackCard?.instanceId;
      if (!attackId) return false;
      game.sp().deferred.push({ player: run.actorId, attackId, event, ops: structuredClone(ops), sourceId: run.sourceId, catalogId: run.catalogId });
      return true;
    },
    /** "If this strike would deal exactly N after all other prevention, prevent it": read where the strike's damage is final. */
    preventExactStrikeDamage: (run, exact) => { if (game.sp().attack) game.sp().attack.preventExact = exact; },
    attackUsedBinding: (run, key) => (game.sp().attackBindings?.[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId] ?? []).includes(key),
    /** A strike procedure (engine/effects/strike-procedures.mjs): the game performs it. */
    performProcedure: (run, options) => performStrikeProcedure(game, run, options),
  };
}
