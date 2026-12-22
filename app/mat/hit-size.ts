// How big the floating HP number reads, by how many points it shows ("Every play lands"): a big hit reads big. Pure, so
// it is tested without a page; app/mat/hit-feedback.tsx sets it as --hit-scale.

/** How much bigger the number grows per point of HP it shows, up to a cap. */
const SCALE_PER_HP = 0.05;
const SCALE_CAP_HP = 12;

/** The HP number's size against a 1-point change. */
export const hitScale = (amount: number) => 1 + Math.min(Math.abs(amount), SCALE_CAP_HP) * SCALE_PER_HP;
