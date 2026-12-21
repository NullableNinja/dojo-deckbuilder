// The Pay stub's lines (content/pay-stub.json): each currency a career holds, named and explained by its Field Manual
// term (content/field-manual.json), with the amount held where the stub reads one. Names live in one place, so renaming a
// currency is one Field Manual edit. Framework-free, so Node tests hand in a career.
import stub from "../../content/pay-stub.json" with { type: "json" };
import { fillFacts, manualEntry } from "../learn/field-manual.ts";
import type { CareerState } from "./career.ts";

export type PayStubLine = { id: string; name: string; gist: string; amount: number | null };
type Holds = "merit" | "merit-only" | "petty-cash" | "wallet" | null;
type StubLine = { term: string; holds: Holds };

/** Where each kind of amount is read. Petty Cash is handed in: the Supply Cabinet's balance (app/collection/shop.ts). */
export type Holdings = { pettyCash: (state: CareerState) => number };

function amountOf(line: StubLine, state: CareerState | null, holdings: Holdings): number | null {
  if (!state || line.holds === null) return null;
  if (line.holds === "merit") return state.merit;
  if (line.holds === "merit-only") return state.meritOnly ?? 0;
  if (line.holds === "petty-cash") return holdings.pettyCash(state);
  return state.wallet[line.term] ?? 0;
}

/** The stub's lines, in content order. A line whose term the Field Manual does not know is a content error: it throws. */
export function payStubLines(state: CareerState | null, holdings: Holdings): PayStubLine[] {
  return (stub.lines as StubLine[]).map((line) => {
    const entry = manualEntry(line.term);
    if (!entry) throw new Error(`content/pay-stub.json names "${line.term}", which is not a Field Manual term`);
    return { id: entry.id, name: entry.term, gist: fillFacts(entry.gist), amount: amountOf(line, state, holdings) };
  });
}
