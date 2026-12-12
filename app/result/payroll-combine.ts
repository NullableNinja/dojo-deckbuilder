// One receipt per result (docs/design/result-page/plan.md M4): a special match can pay twice, the match itself and its
// event (a Job Board contract fee and punch card, a Quarterly Review milestone). The result folds every eligible slip
// into one total, so Merit is stated once on the page; the payroll sheet still lists each slip. Pure, so node tests it.
import type { Payroll } from "../career/career.ts";

/** Every eligible slip as one payroll: summed pay, the lowest level before and the highest after, all lines kept. */
export function combinePayrolls(slips: readonly (Payroll | null | undefined)[]): Payroll | null {
  const paid = slips.filter((slip): slip is Payroll => Boolean(slip?.eligible));
  if (paid.length === 0) return slips.find((slip): slip is Payroll => Boolean(slip)) ?? null;
  if (paid.length === 1) return paid[0];
  const sum = (pick: (slip: Payroll) => number | undefined) => paid.reduce((total, slip) => total + (pick(slip) ?? 0), 0);
  const counted = paid.some((slip) => slip.counted !== undefined) ? sum((slip) => slip.counted ?? slip.merit) : undefined;
  const meritOnly = paid.some((slip) => slip.meritOnly) ? sum((slip) => slip.meritOnly) : undefined;
  return {
    eligible: true, reason: null,
    lines: paid.flatMap((slip) => slip.lines),
    merit: sum((slip) => slip.merit), tickets: sum((slip) => slip.tickets), stubs: sum((slip) => slip.stubs),
    ...(counted !== undefined ? { counted } : {}), ...(meritOnly !== undefined ? { meritOnly } : {}),
    levelBefore: Math.min(...paid.map((slip) => slip.levelBefore)), levelAfter: Math.max(...paid.map((slip) => slip.levelAfter)),
    levels: paid.flatMap((slip) => slip.levels),
    stubsExchanged: sum((slip) => slip.stubsExchanged), ticketsConverted: sum((slip) => slip.ticketsConverted), meritFromTickets: sum((slip) => slip.meritFromTickets),
    unlocked: { characters: [...new Set(paid.flatMap((slip) => slip.unlocked.characters))], bosses: [...new Set(paid.flatMap((slip) => slip.unlocked.bosses))] },
    stamps: paid.flatMap((slip) => slip.stamps ?? []),
  };
}
