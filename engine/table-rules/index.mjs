// The table-rule registry (append-only: one line per rule, each on its own line; merge desks keep both sides).
//
// A table rule is a whole-table variant (a house rule or table option such as a quota or raised stakes) that hooks into
// the engine at fixed points instead of editing engine/game.mjs. Each rule is one module in this folder exporting an
// object of the shape documented in ./hooks.mjs (TableRule); it is listed here once and switched on per table by its
// own `enabled(game)`. With no rule enabled the engine behaves exactly as before (the equivalence digests hold).
//
// Add a rule: create engine/table-rules/<name>.mjs, import it below and add it to TABLE_RULES on its own line. A rule
// module must not import ./hooks.mjs (hooks.mjs imports this list; that would be an import cycle).

import { quotaRule } from "./quota.mjs";
import { stakesRule } from "./stakes.mjs";

/** @type {import("./hooks.mjs").TableRule[]} Every table rule the engine knows, in the order their hooks run. */
export const TABLE_RULES = [
  quotaRule,
  stakesRule,
];
