/**
 * The five Boss verbs of encounter revision 2 (docs/boss-encounter-v2.md). Each is generic: it reads its step's data
 * and the seat, and never branches on a Boss's or a card's name or ID.
 *
 * Turn verbs are planned at an announcement boundary and executed in the Boss Turn that follows:
 *   strike   reserve a legal Arsenal Attack (its card, zone, Power and target are announced), then play it
 *   guardUp  reserve a Boss Defense, then place it as the Boss Guard (the normal Guard path)
 *   status   give a registered status (stacks up to its cap, its own duration) to a fighter or the Boss
 * Standing verbs start when their phase begins and stay on the mat:
 *   deadline   a named clock: when it runs out, its due action happens; dealing actual damage postpones it (limited)
 *   armorPart  a targetable part with HP: while it holds, each strike on the core loses up to N damage
 *
 * `plan(game, step, planned)` may use the game's seeded RNG (it runs at an announcement, never in a preview) and
 * returns a plain entry; `execute(game, entry)` returns true when the Boss Turn pauses for a defender to answer.
 */
import { attackPower } from "../bots/bots.mjs";

const ZONES = new Set(["High", "Mid", "Low"]);
const TARGETS = new Set(["lowestHp", "highestHp"]);
/** When a registered status ends (engine/effects/status-service.mjs), in the memo's words. */
const STATUS_DURATIONS = { "Ink Blot": "ticks at each Honor", Scorch: "ticks at the next two Honors" };
const UNTIL_HIDE = "until that fighter's next Hide";

const isInt = (value) => Number.isInteger(value);
const between = (value, low, high) => isInt(value) && value >= low && value <= high;
const unknown = (step, keys) => Object.keys(step).filter((key) => !keys.includes(key)).map((key) => `unknown field "${key}"`);

// ---- Shared seat helpers -----------------------------------------------------------------------------

/** Set aside the next Arsenal card of `subtype` in `zone` (deck end first); the discard is shuffled in if needed. */
export function reserveCard(game, subtype, zone) {
  const boss = game.boss;
  const fits = (card) => card.subtype === subtype && (!zone || card.zone === zone);
  const find = () => boss.deck.findLastIndex(fits);
  let at = find();
  if (at < 0 && boss.discard.some(fits)) { boss.deck = game.rng.shuffle([...boss.deck, ...boss.discard.splice(0)]); game.reportShuffle(boss.id, "refill", boss.deck.length); at = find(); }
  return at < 0 ? null : boss.deck.splice(at, 1)[0];
}

/** The fighters the Boss may aim at now. */
const candidates = (game) => game.livingHumans().filter((player) => player.hp > 0 && !game.hasStatus(player, "untargetable"));

/** Choose a strike's target at the announcement: solo, the one fighter; co-op, by HP (ties by the seeded RNG). */
export function planTarget(game, spec = "lowestHp", avoid = []) {
  const pool = candidates(game);
  if (!pool.length) return null;
  if (!game.coop) return pool[0];
  // DDB-RUL-109: a turn's later strike goes to a different player's fighter if one exists; ties break randomly.
  const others = pool.filter((player) => !avoid.includes(player.id));
  const from = others.length ? others : pool;
  const pick = spec === "highestHp" ? Math.max(...from.map((player) => player.hp)) : Math.min(...from.map((player) => player.hp));
  return game.rng.pick(from.filter((player) => player.hp === pick));
}

/** The announced target if it can still be struck, else the lowest-HP fighter who can (first in seat order; no RNG). */
export function liveTarget(game, targetId) {
  const pool = candidates(game);
  const announced = pool.find((player) => player.id === targetId);
  if (announced || !pool.length) return announced ?? null;
  const min = Math.min(...pool.map((player) => player.hp));
  return pool.find((player) => player.hp === min);
}

// ---- Turn verbs ----------------------------------------------------------------------------------------

const strike = {
  validate(step) {
    const errors = unknown(step, ["verb", "zone", "power", "target"]);
    if (step.zone !== undefined && !ZONES.has(step.zone)) errors.push("zone must be High, Mid or Low");
    if (step.power !== undefined && !between(step.power, 0, 5)) errors.push("power must be 0 to 5");
    if (step.target !== undefined && !TARGETS.has(step.target)) errors.push("target must be lowestHp or highestHp");
    return errors;
  },
  plan(game, step, planned) {
    // Any zone is the last resort, so the strike still happens; the memo then shows the card's real zone
    // (docs/boss-encounter-v2.md, The five verbs).
    const card = reserveCard(game, "Boss Attack", step.zone) ?? reserveCard(game, "Boss Attack", null);
    if (!card) return null;
    const struck = planned.filter((entry) => entry.verb === "strike").map((entry) => entry.targetId);
    const target = planTarget(game, step.target, struck);
    // A deadline's due Power rides on the first strike announced after it fired.
    const due = struck.length ? 0 : game.takeDuePower();
    const bonus = (step.power ?? 0) + due;
    // `power` is the Boss's base for this strike (printed + ATK + announced bonuses). The card's own riders ("+2 if the
    // target holds 6 cards") and the defender's answers are decided as it is played, so the memo shows the card's rules.
    return { verb: "strike", card, cardId: card.catalogId, cardName: card.name, rulesText: card.rulesText ?? null, zone: card.zone, bonus, due, power: attackPower(card) + game.boss.atk + bonus, targetId: target?.id ?? null };
  },
  execute(game, entry) {
    const boss = game.boss;
    const target = liveTarget(game, entry.targetId);
    if (!target) { boss.discard.push(entry.card); return false; }
    if (target.id !== entry.targetId) game.emit({ type: "boss-retarget", card: entry.cardId, from: entry.targetId, to: target.id });
    if (entry.bonus) game.addStatus(boss, { action: "modifyAttackPower", amount: entry.bonus, duration: "nextAttack", sourceId: "plan" });
    if (game.bossTurn.attacks === 0) game.bossTurn.firstTargetId = target.id;
    game.bossTurn.attacks += 1;
    boss.hand.push(entry.card);
    if (game.beginAttack(boss.id, entry.card, { targetId: target.id, zone: entry.zone })) return true; // the defender answers
    boss.hand.splice(boss.hand.indexOf(entry.card), 1); boss.discard.push(entry.card);
    return false;
  },
};

const guardUp = {
  validate(step) {
    const errors = unknown(step, ["verb", "zone"]);
    if (step.zone !== undefined && !ZONES.has(step.zone)) errors.push("zone must be High, Mid or Low");
    return errors;
  },
  plan(game, step) {
    const card = reserveCard(game, "Boss Defense", step.zone) ?? reserveCard(game, "Boss Defense", null);
    if (!card) return null;
    const rule = game.guardRule(card);
    return { verb: "guardUp", card, cardId: card.catalogId, cardName: card.name, rulesText: card.rulesText ?? null, zone: rule?.zone ?? card.zone, reduction: rule?.reduction ?? 0 };
  },
  execute(game, entry) { game.replaceGuard(entry.card); return false; },
};

const status = {
  validate(step, context = {}) {
    const errors = unknown(step, ["verb", "status", "stacks", "target", "zone"]);
    const caps = context.statusRules?.caps ?? {};
    if (!Object.hasOwn(caps, step.status)) errors.push(`status must be a registered status (${Object.keys(caps).join(", ") || "none loaded"})`);
    else if (!between(step.stacks ?? 1, 1, caps[step.status])) errors.push(`stacks must be 1 to ${caps[step.status]} (the cap of ${step.status})`);
    if (step.target !== undefined && !["player", "boss"].includes(step.target)) errors.push("target must be player or boss");
    if (step.status === "Stapled" && !ZONES.has(step.zone)) errors.push("Stapled needs a zone: High, Mid or Low");
    return errors;
  },
  plan(game, step) {
    const onBoss = step.target === "boss";
    const target = onBoss ? game.boss : planTarget(game);
    const cap = game.statusRules.caps[step.status];
    // A planned status lands in the Boss turn whatever the players do (`conditional: false`): the memo must not offer a
    // way to avoid it. A Profile's printed trigger ("after your first Block…") is the conditional kind, and is not a step.
    return { verb: "status", status: step.status, stacks: Math.min(step.stacks ?? 1, cap), cap, duration: STATUS_DURATIONS[step.status] ?? UNTIL_HIDE, zone: step.zone ?? null, targetId: target?.id ?? null, conditional: false };
  },
  execute(game, entry) {
    const target = entry.targetId === game.boss.id ? game.boss : liveTarget(game, entry.targetId);
    if (target) game.giveStatus(target, entry.status, entry.stacks, entry.zone ? { zone: entry.zone } : {});
    return false;
  },
};

// ---- Standing verbs ----------------------------------------------------------------------------------------

/** One postponement, while any remain: +1 Boss Turn, and the count towards the next starts again. */
function postponed(clock) {
  if (clock.postponesLeft <= 0) return false;
  Object.assign(clock, { postponesLeft: clock.postponesLeft - 1, left: clock.left + 1, damage: 0, zones: [] });
  return true;
}

const deadline = {
  validate(step) {
    const errors = unknown(step, ["verb", "id", "turns", "postpone", "due", "repeat"]);
    if (typeof step.id !== "string" || !step.id) errors.push("id is required");
    if (!between(step.turns, 1, 6)) errors.push("turns must be 1 to 6");
    const postpone = step.postpone ?? {};
    const by = (postpone.damage !== undefined) + (postpone.zones !== undefined);
    if (by !== 1 || Object.keys(postpone).length !== 2 || !between(postpone.times, 1, 3) || (postpone.damage !== undefined && !between(postpone.damage, 1, 20)) || (postpone.zones !== undefined && !between(postpone.zones, 2, 3))) errors.push("postpone must be { damage: 1-20, times: 1-3 } or { zones: 2-3, times: 1-3 }");
    if (!step.due || !between(step.due.nextStrikePower, 1, 5) || Object.keys(step.due).length !== 1) errors.push("due must be { nextStrikePower: 1-5 }");
    if (step.repeat !== undefined && typeof step.repeat !== "boolean") errors.push("repeat must be true or false");
    return errors;
  },
  /** A fresh clock: `left` Boss Turns until it fires. What counts towards a postponement since it (re)started: actual
   * damage to the Boss (`postpone.damage`), or the distinct zones of player strikes that dealt it (`postpone.zones`). */
  start(step) { return { id: step.id, turns: step.turns, left: step.turns, damage: 0, postponeDamage: step.postpone.damage ?? null, postponeZones: step.postpone.zones ?? null, zones: [], postponesLeft: step.postpone.times, duePower: step.due.nextStrikePower, repeat: Boolean(step.repeat), fired: 0, done: false }; },
  /** Actual damage reached the Boss: a running clock may be postponed by one Boss Turn (while postponements remain). */
  damaged(clock, amount) {
    if (clock.done || amount <= 0 || clock.postponeDamage === null) return false;
    clock.damage += amount;
    return clock.damage >= clock.postponeDamage && postponed(clock);
  },
  /** A player strike in `zone` dealt actual damage to the Boss: a zones clock may be postponed. */
  hitInZone(clock, zone) {
    if (clock.done || !zone || clock.postponeZones === null) return false;
    if (!clock.zones.includes(zone)) clock.zones.push(zone);
    return clock.zones.length >= clock.postponeZones && postponed(clock);
  },
  /** One Boss Turn passed: returns true when the clock fires now (it restarts when it repeats). */
  tick(clock) {
    if (clock.done) return false;
    clock.left -= 1;
    if (clock.left > 0) return false;
    clock.fired += 1;
    if (clock.repeat) Object.assign(clock, { left: clock.turns, damage: 0, zones: [] }); else clock.done = true;
    return true;
  },
};

const armorPart = {
  validate(step) {
    const errors = unknown(step, ["verb", "id", "hp", "reduction", "zone"]);
    if (step.zone !== undefined && !ZONES.has(step.zone)) errors.push("zone must be High, Mid or Low");
    if (typeof step.id !== "string" || !step.id) errors.push("id is required");
    if (!between(step.hp, 1, 40)) errors.push("hp must be 1 to 40");
    if (!between(step.reduction, 1, 5)) errors.push("reduction must be 1 to 5");
    return errors;
  },
  /** `zone`: the part protects the core only against strikes declared there (left out, against every strike). */
  start(step) { return { id: step.id, hp: step.hp, maxHp: step.hp, reduction: step.reduction, zone: step.zone ?? null, broken: false }; },
  /**
   * A strike's damage meets the part. Aimed at the part: the part takes it, up to its HP (the excess is discarded) and
   * the core takes none. Aimed at the core: the part takes up to `reduction` of it. Returns { core, part, broke }.
   */
  strike(part, damage, aimed, zone = null) {
    if (part.broken || damage <= 0 || (!aimed && part.zone && zone !== part.zone)) return { core: damage, part: 0, broke: false };
    if (!aimed) { const absorbed = Math.min(part.reduction, damage); return { core: damage - absorbed, part: 0, absorbed, broke: false }; }
    const taken = Math.min(part.hp, damage);
    part.hp -= taken;
    part.broken = part.hp === 0;
    return { core: 0, part: taken, discarded: damage - taken, broke: part.broken };
  },
};

export const VERBS = /* @__PURE__ */ Object.freeze({ strike, guardUp, status, deadline, armorPart });
/** The verbs a Boss Turn's steps may use (the others are standing verbs a phase starts). */
export const STEP_VERBS = new Set(["strike", "guardUp", "status"]);
