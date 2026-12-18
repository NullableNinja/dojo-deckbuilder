// What an effect-op handler returns (engine/effects/ops/index.mjs).
//   nothing  the operation happened: its "then" follow-up and its limit come next;
//   HALT     it did not happen (or it queued its own follow-up): nothing more for this operation;
//   PENDING  it waits for an answer; the run is suspended and resumed later.

/** A run that waits for an answer (re-exported by effect-program.mjs; one object, compared by identity). */
export const PENDING = /* @__PURE__ */ Object.freeze({ pending: true });
/** The operation stops here: no follow-up, no limit spent. */
export const HALT = /* @__PURE__ */ Object.freeze({ halt: true });
