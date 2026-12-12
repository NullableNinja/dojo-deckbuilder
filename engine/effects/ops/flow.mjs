// Branching.
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { HALT } from "./outcomes.mjs";

function conditional(run, task, op, kit) {
  const { host } = run;
  const { after } = kit;
  if (op.options?.procedure === "forgoNormalReversalFromThisBlock") { host.forgoBlockReversal(run); return HALT; }
  // A host procedure (a strike procedure, or a Boss host's): the host performs it (one the Boss host's own loops
  // already perform needs nothing more).
  if (op.options?.procedure) { host.performProcedure?.(run, op.options); return HALT; }
  const branch = [].concat((task.branchPass ?? true) ? op.then ?? [] : op.else ?? []);
  after([...branch.map((child) => ({ t: "op", op: child })), ...(op.limit && branch.length ? [{ t: "spend", op }] : [])]);
  return HALT;
}

export const FLOW_OPS = { conditional };
