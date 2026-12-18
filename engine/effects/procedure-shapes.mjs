// The exact shapes host procedures are printed in. A card's program names a procedure with `options.procedure`; the
// interpreter (engine/effects/effect-program.mjs) accepts it only when its options are exactly a registered shape, and the host
// then performs it. Shared by the Boss host's procedures (engine/bosses/boss-procedures.mjs) and the procedures any Second
// Printing card may print (engine/effects/strike-procedures.mjs). Nothing here knows a card's name or ID.

export const isWhole = (value, min = 0, max = Infinity) => Number.isInteger(value) && value >= min && value <= max;
export const isText = (value) => typeof value === "string" && value.length > 0;
export const isTextList = (value) => Array.isArray(value) && value.every(isText);
export const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right);
export const hasExactly = (object, keys) => Boolean(object) && typeof object === "object" && sameJson(Object.keys(object).sort(), [...keys].sort());

/** Fields every host procedure prints: it happens on its own, and the program only describes it. */
export const DESCRIPTIVE = /* @__PURE__ */ Object.freeze({ automatic: true, descriptiveOnly: true });
export const describes = (options) => options.automatic === DESCRIPTIVE.automatic && options.descriptiveOnly === DESCRIPTIVE.descriptiveOnly;

/**
 * A procedure printed in exactly these options (besides `procedure`, `automatic` and `descriptiveOnly`): `required`
 * maps each option to its value or a test of it; `optional` the same for options a card may leave out.
 */
export function exactly(required, optional = {}) {
  const accepts = (expected, value) => typeof expected === "function" ? expected(value) : sameJson(expected, value);
  return (op) => {
    const { procedure: _name, ...options } = op.options;
    // A procedure carries no condition, branch or limit of its own: the conditional around it does.
    if (!describes(options) || op.then || op.else || op.conditions?.length || op.limit) return false;
    const keys = Object.keys(options).filter((key) => !(key in DESCRIPTIVE));
    return Object.keys(required).every((key) => key in options && accepts(required[key], options[key]))
      && keys.every((key) => key in required || (key in optional && accepts(optional[key], options[key])));
  };
}
