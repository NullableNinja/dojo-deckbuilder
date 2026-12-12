// The choice op: special operations by rule, else a labelled "choose one".
// Effect-op handlers (engine/effects/ops/index.mjs): each takes (run, task, op, kit) and returns nothing when the
// operation happened, HALT when it did not (its follow-up and limit are skipped) or PENDING while it waits for an
// answer. kit holds the interpreter's helpers plus this step's queue and after().
import { PENDING, HALT } from "./outcomes.mjs";
import { SELECTION_CHOICES } from "./choice-selections.mjs";
import { HAND_AND_STRIKE_CHOICES } from "./choice-hand-and-strike.mjs";
import { EQUIPMENT_CHOICES } from "./choice-equipment.mjs";
import { COST_AND_SCENE_CHOICES } from "./choice-costs-and-scenes.mjs";

function labelledChoice(run, task, op, kit) {
  const { host } = run;
  const { ACTING_TARGET_CONTROLLER, actedByThem, after, ask, choiceOptions, labelledOptions, queue, targetId } = kit;
  const labelled = labelledOptions(op);
  if (!labelled) { host.contribution(run, op); return HALT; }
  if (op.options.actingController === ACTING_TARGET_CONTROLLER) { host.actAsFighter(run, targetId(run, "opponent"), [actedByThem(op, "actingController")]); return; }
  // The options on offer are fixed when the choice is asked, so a resumed answer means the same option.
  const available = task.offered ? task.offered.map((index) => ({ index, option: labelled[index] })) : choiceOptions(run, op);
  task.offered = available.map(({ index }) => index);
  if (!available.length) return HALT;
  const picked = available.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: available.map(({ index, option }) => ({ index, label: option.label })) });
  if (picked === PENDING) return PENDING;
  const chosen = available.find(({ index }) => index === picked) ?? available[picked] ?? available[0];
  // Costs were judged payable when the option was offered; each effect judges its own conditions (a conditional
  // among them picks its branch now).
  const work = [...(chosen.option.costs ?? []).map((child) => ({ t: "op", op: child, checked: true, cost: true })), ...(chosen.option.effects ?? []).map((child) => ({ t: "op", op: child }))];
  // "Spend the limit only on a paid exchange": a free option leaves the enclosing limit (queued after this
  // choice by its conditional) unspent.
  if (op.options?.spendLimitOnlyOnPaidExchange && !(chosen.option.costs ?? []).length) {
    const spend = queue.findIndex((queued) => queued.t === "spend");
    if (spend >= 0) queue.splice(spend, 1);
  }
  after([...work, ...(op.limit && work.length ? [{ t: "spend", op }] : [])]);
  return HALT;
}

const CHOICE_RULES = [...SELECTION_CHOICES, ...HAND_AND_STRIKE_CHOICES, ...EQUIPMENT_CHOICES, ...COST_AND_SCENE_CHOICES];

/** A choice op: the first special operation whose test matches, else a labelled "choose one". */
function choice(run, task, op, kit) {
  const rule = CHOICE_RULES.find((entry) => entry.when(op, kit));
  return (rule?.perform ?? labelledChoice)(run, task, op, kit);
}

export const CHOICE_OPS = { choice };
