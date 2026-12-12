// Host capabilities: Combos, Learned Combo plays: the Attacks and Defenses a Combo may use, and those plays.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.

export function combosCapabilities(game) {
  return {
    comboAttackCandidates: (run, filter, targetId, flags) => game.comboAttackCandidates(run.actorId, filter, targetId, flags),
    playComboAttack: (run, cardId, play) => game.playComboAttack(run, cardId, play),
    replayZones: (run, cardId, options) => game.replayZones(run.actorId, cardId, options),
    replayComboAttack: (run, cardId, play) => game.replayComboAttack(run, cardId, play),
    comboDefenseCandidates: (run, options) => game.comboDefenseCandidates(run.actorId, run.ctx.defenseWindow, options),
    commitComboDefense: (run, defenseId, commit) => game.commitComboDefense(run, defenseId, commit),
  };
}
