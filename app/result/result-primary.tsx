// One primary and one receipt per result (docs/design/result-page/plan.md §2). A special match's verdict hands the
// result two things instead of printing its own: the way it leads on (back to the run, the board, the Job Board), which
// becomes the dock's primary, and any pay of its own (a contract fee, a Quarterly Review milestone), which the result
// folds into its one receipt. Inside a match result both render nothing; anywhere else they render as before.
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import type { Payroll } from "../career/career";

export type ClaimedPrimary = { label: string; onPress: () => void };
export type FoldedPay = { id: string; label: string; payroll: Payroll };
type Scope = { claim: (primary: ClaimedPrimary | null) => void; fold: (id: string, pay: FoldedPay | null) => void };

const ScopeContext = createContext<Scope | null>(null);

/** Wraps a result's verdicts: `onClaim` hears the way a verdict leads, `onFold` the pay it adds (null when it goes). */
export function ResultPrimaryScope({ onClaim, onFold, children }: { onClaim: Scope["claim"]; onFold: Scope["fold"]; children: ReactNode }) {
  const scope = useRef<Scope>({ claim: onClaim, fold: onFold });
  scope.current.claim = onClaim;
  scope.current.fold = onFold;
  const stable = useRef<Scope>({ claim: (primary) => scope.current.claim(primary), fold: (id, pay) => scope.current.fold(id, pay) });
  return <ScopeContext.Provider value={stable.current}>{children}</ScopeContext.Provider>;
}

/** The verdict's way onward: the dock's primary inside a match result, else a primary button of its own. */
export function LeadOn({ label, onPress }: ClaimedPrimary) {
  const scope = useContext(ScopeContext);
  const press = useRef(onPress);
  press.current = onPress;
  useEffect(() => {
    if (!scope) return;
    scope.claim({ label, onPress: () => press.current() });
    return () => scope.claim(null);
  }, [scope, label]);
  if (scope) return null;
  return <button type="button" className="button primary" onClick={onPress}>{label} <span aria-hidden="true">→</span></button>;
}

/** A verdict's own pay: folded into the result's one receipt, else shown as `children` (its own slip). */
export function FoldPay({ id, label, payroll, children }: { id: string; label: string; payroll: Payroll | null | undefined; children: ReactNode }) {
  const scope = useContext(ScopeContext);
  useEffect(() => {
    if (!scope || !payroll?.eligible) return;
    scope.fold(id, { id, label, payroll });
    return () => scope.fold(id, null);
  }, [scope, id, label, payroll]);
  if (scope) return null;
  return <>{children}</>;
}
