// The effect-op handler table: one handler per effectProgram action (the one-engine "generic resolver" shape).
// A new action is a handler in one of these modules plus its entry in that module's table; step() in
// effect-program.mjs looks the action up here and never grows an if-chain. Handlers never read a card's name or ID.
import { CARDS_OPS } from "./cards.mjs";
export { readsRemainderOrder } from "./cards.mjs";
import { CHOICE_OPS } from "./choice.mjs";
import { FIGHTER_OPS } from "./fighter.mjs";
import { FLOW_OPS } from "./flow.mjs";
import { STATUS_OPS } from "./status.mjs";
import { STRIKE_OPS } from "./strike.mjs";

export { HALT, PENDING } from "./outcomes.mjs";

/** action -> handler(run, task, op, kit) */
export const OP_HANDLERS = /* @__PURE__ */ Object.freeze({ ...FLOW_OPS, ...CHOICE_OPS, ...STATUS_OPS, ...FIGHTER_OPS, ...STRIKE_OPS, ...CARDS_OPS });
