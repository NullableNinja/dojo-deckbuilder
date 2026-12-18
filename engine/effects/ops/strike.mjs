// The strike: Power, Guard, Speed, Piercing, Flow and zones.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING } from "./outcomes.mjs";

function modifyAttackPower(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { STRIKE_SCOPES, boundCount, formulaAmount, onPrintedStrike, targetId } = kit;
  // Held on the fighter until their next Attack, whichever turn it comes in: no strike needed now.
  if (op.duration === "nextAttack") { host.holdNextAttackPower(run, targetId(run, op.target), amount); return; }
  // A card that strikes more than once may name which of its strikes this applies to (options.strikeOrdinals).
  if (!onPrintedStrike(run, op)) return;
  if (op.options?.amountFormula !== undefined) { host.modifyAttackPower(run, op, formulaAmount(run, op.options), "strike"); return; }
  // "+1 per item exhausted this way, maximum +3": a count a Combo bound before playing the Attack.
  if (op.options?.amountFrom !== undefined) { const bonus = Math.min(op.options.max, boundCount(run, op.options.amountFrom) * (op.options.per ?? 1)); if (bonus > 0) host.modifyAttackPower(run, op, bonus, "strike"); return; }
  // "May use their summed printed Power (capped) instead of its own": the higher is used, so only a gain is added.
  if (op.options?.replacePrintedPowerFrom !== undefined) {
    const own = Number(run.ctx.attackCard?.stats?.["Attack Power"]) || 0;
    const gain = Math.min(op.options.max, boundCount(run, op.options.replacePrintedPowerFrom)) - own;
    if (gain > 0) host.modifyAttackPower(run, op, gain, "strike");
    return;
  }
  if (op.options?.eventAttack) { host.modifyAttackPower(run, op, amount, "heardAttack"); return; }
  if (op.duration === "nextAttackThisTurnFirstStrike") { host.modifyAttackPower(run, op, amount, "nextAttackThisTurn"); return; }
  // A Reaction's change to the Attack it answers: nothing to change outside that Attack.
  if (op.duration === "boundPendingAttackFirstStrike" && !run.ctx.attackCard) return;
  host.modifyAttackPower(run, op, amount, STRIKE_SCOPES[op.options?.scope] ?? "strike");
}

function modifyGuard(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  host.modifyGuard(run, op, amount);
}

function modifySpeed(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { targetId } = kit;
  host.modifySpeed(run, targetId(run, op.target), amount);
}

function piercing(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { STRIKE_SCOPES, onPrintedStrike } = kit;
  if (onPrintedStrike(run, op)) host.piercing(run, amount, STRIKE_SCOPES[op.options?.scope]);
}

// "Repeat its strike exactly once": the host reads the rider as the Attack is played (its strikes follow then).
function repeatStrike(run, task, op, kit) {

}

function grantFlow(run, task, op, kit) {
  const { host } = run;
  host.grantFlow(run, op.options?.scope);
}

function chooseZone(run, task, op, kit) {
  const { ask } = kit;
  if (op.target === "source") return; // asked with the Attack's declaration
  const zones = op.options.zones;
  // A single zone is no choice, so the player is not asked.
  const picked = zones.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose a zone", options: zones.map((zone, index) => ({ index, label: zone })) });
  if (picked === PENDING) return PENDING;
  run.bindings.zones = { ...(run.bindings.zones ?? {}), [op.options.bind]: zones[picked] ?? zones[0] };
}

export const STRIKE_OPS = { modifyAttackPower, modifyGuard, modifySpeed, piercing, repeatStrike, grantFlow, chooseZone };
