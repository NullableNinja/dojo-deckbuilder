// The Pay stub's lines (content/pay-stub.json): each currency a career holds, with its name and one-line gist as the
// Field Manual words them (copied into the stub's content, and held equal to the Manual by tests/career/pay-stub.test.mjs,
// so opening the stub loads no rules), and the amount held where the stub reads one. Framework-free, so Node tests hand
// in a career.
import stub from "../../content/pay-stub.json" with { type: "json" };
import type { CareerState } from "./career.ts";
import { formatAmount } from "../ui/amount.ts";

export type PayStubLine = { id: string; name: string; gist: string; amount: number | null };
type Holds = "merit" | "merit-only" | "petty-cash" | "wallet" | null;
type StubLine = { term: string; holds: Holds; label?: string; name: string; gist: string };

/** Where each kind of amount is read. Petty Cash is handed in: the Supply Cabinet's balance, negative when owed. */
export type Holdings = { pettyCash: (state: CareerState) => number };

function amountOf(line: StubLine, state: CareerState | null, holdings: Holdings): number | null {
  if (!state || line.holds === null) return null;
  if (line.holds === "merit") return state.merit;
  if (line.holds === "merit-only") return state.meritOnly ?? 0;
  if (line.holds === "petty-cash") return holdings.pettyCash(state);
  return state.wallet[line.term] ?? 0;
}

/** The stub's lines, in content order. */
export function payStubLines(state: CareerState | null, holdings: Holdings): PayStubLine[] {
  return (stub.lines as StubLine[]).map((line) => ({ id: line.term, name: line.label ?? line.name, gist: line.gist, amount: amountOf(line, state, holdings) }));
}

/** An amount as the stub prints it; a balance below nothing is owed, as the Supply Cabinet says it ("You owe 40"). */
export const amountWords = (amount: number) => (amount < 0 ? `You owe ${formatAmount(-amount)}` : formatAmount(amount));
