// A fighter's deck, Focus and HP.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function shuffleDeck(run, task, op, kit) {
  const { host } = run;
  const { targetId } = kit;
  host.shuffleDeck(targetId(run, op.target), { includeDiscard: op.options?.includeDiscard === true });
}

function draw(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  // "Draw after combat" waits for the strike in progress to end; outside a strike there is nothing to wait for.
  if (op.duration === "afterCombat" && run.ctx.attackCard) host.afterStrike(run, () => host.draw(run.actorId, amount)); else host.draw(run.actorId, amount);
}

function gainFocus(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  // After-combat Focus is a plain gain, never printed Focus, so effects that reduce printed Focus do not touch it.
  // A negative amount is a payment ("spend 1 Focus"): one that cannot be paid halts what it pays for.
  if (amount > 0 && op.duration === "afterCombat" && run.ctx.attackCard) host.afterStrike(run, () => host.gainFocus(run, amount, { printed: false })); else if (amount < 0) { if (!host.spendFocus(run.actorId, -amount)) return HALT; } else host.gainFocus(run, amount, { printed: Boolean(op.options?.printed) });
}

function heal(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { ask } = kit;
  // "Recover N HP on one conscious active or benched fighter you control": asked only when there is more than one.
  if (op.options?.chooseFrom === "ownConsciousActiveOrBench") {
    const fighters = host.ownConsciousFighters(run.actorId);
    if (!fighters.length) return HALT;
    const picked = fighters.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: `Recover ${amount} HP on which fighter?`, options: fighters.map((fighter, index) => ({ index, label: fighter.name })) });
    if (picked === PENDING) return PENDING;
    host.healOwnFighter(run.actorId, (fighters[picked] ?? fighters[0]).key, amount);
    return;
  }
  // A heal marked cannotRevive or conscious-only skips a KO'd fighter: "A KO'd Character cannot be healed unless an
  // effect explicitly says Revive" (rules 16, Healing at 0 HP).
  if (host.hp(run.actorId) > 0 || !(op.options?.cannotRevive || op.options?.revive === false || op.options?.consciousOriginalSourceOnly)) host.heal(run.actorId, amount);
}

function loseHP(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { missesRecordedFighter, targetIds, wholeAttackOnce } = kit;
  if (missesRecordedFighter(run, op) || !wholeAttackOnce(run, op)) return HALT;
  // Each opponent in turn; once a hit ends the match, the rest of the list is not touched.
  for (const id of targetIds(run, op.target)) { if (host.isOver?.()) break; host.loseHP(run, id, amount, { noKoCredit: op.options?.koCredit === "none" }); }
}

function repair(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  // Kept for "equipmentConditionBeforeRepair" conditions, which read the condition the item had before this repair.
  const before = host.repair(run, amount, op.options ?? {}); if (before !== undefined) run.bindings.repairedFrom = before;
}

export const FIGHTER_OPS = { shuffleDeck, draw, gainFocus, heal, loseHP, repair };
