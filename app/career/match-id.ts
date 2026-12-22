// A match's stable id (mode, seed, fighters), shared by the career's payroll and the Personnel File. Dependency-free, so
// the bout worker can name a match the way the main thread does.

/** A stable id for a match, so each match pays once even if its result is shown twice. */
export function matchIdFor(setup: { mode: string; seed: number; fighters: string[] }) {
  return `${setup.mode}:${setup.seed}:${setup.fighters.join("+")}`;
}
