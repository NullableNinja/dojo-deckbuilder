// Candidate Speed / Tempo rules for the options study. Study-only subclasses of the exported origin/main engine.
// Every rule reads stats and turn order only: nothing names a card or a fighter, and no RNG is added.
const speedOf = (game, side) => (side.isBoss ? side.speed : game.currentSpeed(side));
const leadOf = (game, a, b) => speedOf(game, a) - speedOf(game, b);
const noArenaTempo = (game, fighter) => Boolean(game.arenaHas?.(fighter, "noTempo"));
const holdsInitiative = (game, fighter) => !fighter.isBoss && game.turnOrder?.[0] === fighter.id;
// "Acts before" in this round's locked order; in a two-fighter match this is the same as holding Initiative.
const actsBefore = (game, fighter, opposing) => { const order = game.turnOrder ?? []; const a = order.indexOf(fighter.id), b = order.indexOf(opposing?.id); return !fighter.isBoss && a >= 0 && (b < 0 || a < b); };

// Tempo's Attack bonus grows with the Speed lead: +1 at a lead of 1, +2 at a lead of 2 or more.
const leadScaledTempo = (Base, cap = 2) => class extends Base {
  attackTempoSpent(attacker, defender, card, zone) {
    const printedExtra = super.attackTempoSpent?.(attacker, defender, card, zone) ?? 0;
    return printedExtra + Math.max(0, Math.min(cap, leadOf(this, attacker, defender)) - 1);
  }
};
// The faster fighter gains 1 Focus at the start of each of its turns ("Quick Hands").
const quickFocus = (Base, who = "faster") => class extends Base {
  startTurn(player) {
    super.startTurn(player);
    const opponent = this.opponentOf?.(player);
    const earns = who === "initiative" ? holdsInitiative(this, player) : Boolean(opponent) && !player.isBoss && leadOf(this, player, opponent) > 0;
    if (earns) player.focus += 1;
  }
};
// A faster defender gets +1 Guard on every Defense card it plays, without spending its Tempo ("Evade").
const evade = (Base, by = "speed") => class extends Base {
  resolveAttack(attacker, defender, card, options = {}) {
    const ahead = by === "initiative" ? actsBefore(this, defender, attacker) : leadOf(this, defender, attacker) > 0;
    const evades = options.defenseCard && this.tableOptions.tempo && !defender.isBoss && ahead;
    if (!evades) return super.resolveAttack(attacker, defender, card, options);
    const saved = defender.tempo; defender.tempo = true;
    try { return super.resolveAttack(attacker, defender, card, options); } finally { defender.tempo = saved; }
  }
};
// Tempo belongs to whoever acts first this round (Initiative); a Speed tie alternates with the referee marker.
const initiativeTempo = (Base) => class extends Base {
  hasTempoAdvantage(fighter, opposing) { return Boolean(fighter.tempo) && !noArenaTempo(this, fighter) && actsBefore(this, fighter, opposing); }
};
// No Speed at all: every fighter counts as Speed 3, turn order follows the referee marker, no Tempo.
const noSpeed = (Base) => class extends Base {
  currentSpeed(player) { return player.isBoss ? super.currentSpeed(player) : 3; }
  trainingSpeed(player) { return player.isBoss ? (super.trainingSpeed?.(player) ?? super.currentSpeed(player)) : 3; }
  hasTempoAdvantage() { return false; }
};

export const RULES = {
  baseline: { label: "As printed", make: (B) => B },
  "A-lead": { label: "Tempo = Speed lead (max +2)", make: (B) => leadScaledTempo(B) },
  "A-focus": { label: "Faster fighter +1 Focus each turn", make: (B) => quickFocus(B) },
  "A-evade": { label: "Faster defender +1 Guard on every Defense", make: (B) => evade(B) },
  "A-lead+evade": { label: "Tempo = lead (max +2) and Evade", make: (B) => evade(leadScaledTempo(B)) },
  "A-focus+evade": { label: "Quick Hands and Evade", make: (B) => evade(quickFocus(B)) },
  "A-lead+focus": { label: "Tempo = lead and Quick Hands", make: (B) => quickFocus(leadScaledTempo(B)) },
  "B-nospeed": { label: "No Speed: referee order, no Tempo", make: (B) => noSpeed(B) },
  "C-init": { label: "Initiative holds Tempo (ties alternate)", make: (B) => initiativeTempo(B) },
  "C-init+lead": { label: "Initiative holds Tempo, +2 at lead 2", make: (B) => leadScaledTempo(initiativeTempo(B)) },
  "C-full": { label: "Initiative holds Tempo (+2 at lead 2) and Evade", make: (B) => evade(leadScaledTempo(initiativeTempo(B)), "initiative") },
  "C-init+focus": { label: "Initiative holds Tempo and +1 Focus", make: (B) => quickFocus(initiativeTempo(B), "initiative") },
};
