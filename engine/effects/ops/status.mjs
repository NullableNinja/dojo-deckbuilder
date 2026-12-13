// Statuses.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";

function applyStatus(run, task, op, kit) {
  const { host } = run;
  const amount = op.amount ?? 1;
  const { ZONES, ask, missesRecordedFighter, targetId } = kit;
  if (missesRecordedFighter(run, op)) return HALT;
  if (op.options?.optional) {
    const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: `Apply ${op.status}?`, options: [{ index: 0, label: `Apply ${op.status}` }, { index: 1, label: "Not now" }] });
    if (picked === PENDING) return PENDING;
    if (picked !== 0) return HALT;
  }
  // "Recording the triggering strike's zone": the zone of the strike this runs in.
  const named = op.options?.recordedZone;
  const recorded = named === "eventStrikeZone" ? run.ctx.zone ?? null : ZONES.includes(named) ? named : run.bindings.zones?.[named] ?? null;
  const zone = ZONES.includes(op.options?.zone) ? op.options.zone : recorded;
  if (op.status === "Stapled" && !zone) return HALT; // no zone was recorded: nothing to staple
  const apply = () => host.applyStatus(run, targetId(run, op.target), op.status, amount, { zone });
  // "After this strike": during an Attack the status waits for the strike to resolve.
  if (op.duration === "afterThisStrike" && run.ctx.attackCard) host.afterStrike(run, apply); else apply();
}

function removeStatus(run, task, op, kit) {
  const { host } = run;
  const { after, missesRecordedFighter, targetId, wholeAttackOnce } = kit;
  if (missesRecordedFighter(run, op) || !wholeAttackOnce(run, op)) return HALT;
  const subject = targetId(run, op.target);
  run.bindings.removed = { ...(run.bindings.removed ?? {}), [subject]: { ...(run.bindings.removed?.[subject] ?? {}), [op.status]: host.statusStacks(subject, op.status) } };
  const had = host.statusStacks(subject, op.status);
  host.removeStatus(run, subject, op.status, op.amount ?? "all");
  const bound = op.options?.bindRemovedCount ?? op.options?.bindActualRemoved;
  if (bound) run.bindings.removedCounts = { ...(run.bindings.removedCounts ?? {}), [bound]: (run.bindings.removedCounts?.[bound] ?? 0) + had - host.statusStacks(subject, op.status) };
  // "Remove X: Y" and "remove X, then Y": the follow-up needs something removed, unless it reads the bound count itself.
  if (op.then && (had > 0 || bound)) after([].concat(op.then).map((child) => ({ t: "op", op: child })));
}

export const STATUS_OPS = { applyStatus, removeStatus };
