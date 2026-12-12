// Paid Time Off (docs/proposals/progression-plan.md §3.2, milestone M3): time away banks a bonus that only hand play
// spends. It builds `perHour` Merit for each whole hour away, up to `bank` (three days), never decays, and pays `bonus`
// (+50%) on a hand-played match's Merit, scaled by the share of turns the player played themself, until it is spent.
// It is not on the Timesheet: nothing unattended spends it, so it cannot be farmed by doing nothing.
//
// Pure, framework-free and deterministic. The bank is plain data on the career record: { bank }.
// Rules (content/packs.json earnRules.paidTimeOff): { perHour, bank, bonus }.

const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));

/** Every reason a Paid Time Off rules block cannot be used (empty when it can). */
export function validatePaidTimeOffRules(rules) {
  const errors = [];
  if (!rules || typeof rules !== "object") return ["paidTimeOff: not an object"];
  if (!Number.isInteger(rules.perHour) || rules.perHour < 0) errors.push("paidTimeOff: perHour must be a whole number");
  if (!Number.isInteger(rules.bank) || rules.bank < 0) errors.push("paidTimeOff: bank must be a whole number");
  if (!(typeof rules.bonus === "number" && rules.bonus >= 0 && rules.bonus <= 1)) errors.push("paidTimeOff: bonus must be in [0, 1]");
  return errors;
}

/** The bank read from storage (a save is data): a career from before Paid Time Off has nothing banked. */
export const readPaidTimeOff = (raw) => ({ bank: whole(raw?.bank) });

/** The longest absence that can still add to the bank: past this many hours it is full from empty. */
export const fillHours = (rules) => (rules.perHour > 0 ? Math.ceil(rules.bank / rules.perHour) : 0);

/** Bank `hours` whole hours away, up to the cap. Returns { pto, credited }. */
export function creditPaidTimeOff(pto, rules, hours) {
  const before = readPaidTimeOff(pto).bank;
  const bank = Math.min(rules.bank, before + whole(hours) * rules.perHour);
  return { pto: { bank: Math.max(before, bank) }, credited: Math.max(0, bank - before) };
}

/**
 * What a hand-played match's Merit draws from the bank: `bonus` x `merit` x `selfShare` (the share of turns played by
 * hand), at most what is banked. Returns { pto, spent }.
 */
export function spendPaidTimeOff(pto, rules, { merit, selfShare = 1 }) {
  const bank = readPaidTimeOff(pto).bank;
  const share = Math.min(1, Math.max(0, Number(selfShare) || 0));
  const spent = Math.min(bank, Math.round(whole(merit) * rules.bonus * share));
  return { pto: { bank: bank - spent }, spent };
}

/** Two devices' banks merged (a career import or cloud sync): the smaller, so merging never mints Paid Time Off. */
export function mergePaidTimeOff(left, right) {
  if (!left) return right ? readPaidTimeOff(right) : undefined;
  if (!right) return readPaidTimeOff(left);
  return { bank: Math.min(readPaidTimeOff(left).bank, readPaidTimeOff(right).bank) };
}
