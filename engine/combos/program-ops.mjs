// What a card's effect program prints, read without running it: shared by the Combo rules (combo-programs.mjs) and the
// mat, which warns before a tap (mat-clunky PR 3). Kept small on purpose: the mat loads it, not the Combo rules.

/** Every operation a program prints, nested ones included (modes, then/else branches, delayed effects). */
export function programOps(program) {
  const ops = [];
  const walk = (node) => { if (Array.isArray(node)) node.forEach(walk); else if (node && typeof node === "object") { if (node.action) ops.push(node); Object.values(node).forEach(walk); } };
  walk(program);
  return ops;
}
/** Whether a program prints "you cannot play more Attacks" for its player (an endAttacks choice, or a restriction on
 * playing Attacks), so a button can warn before the tap (mat-clunky PR 3). Read from the program, never from an ID. */
export const programEndsAttacks = (program = []) => programOps(program).some((op) => op.action === "choice"
  && (op.options?.operation === "endAttacks" || (op.options?.kind === "restrictActions" && op.options.actions?.includes("playAttack") && op.target !== "opponent")));
