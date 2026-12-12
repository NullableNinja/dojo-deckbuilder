// A term slip for the shell's own components (app/career/level-meter.tsx, shown on sealed pages, the Desk and the ID card).
// The slip's file carries the Field Manual and the rulebook, which Home's first paint never loads
// (docs/performance-audit.md): the word reads as plain text until that file arrives, then becomes the dotted, tappable
// word of app/ui/term.tsx. If the file cannot load, the word stays plain.
import { lazy, Suspense, type ReactNode } from "react";

type TermProps = { id: string; children: ReactNode };
const PlainWord = ({ children }: TermProps) => <>{children}</>;
const LazyTerm = lazy(() => import("./term").then((module) => ({ default: module.Term }), () => ({ default: PlainWord })));

export function Term({ id, children }: TermProps) {
  return <Suspense fallback={children}><LazyTerm id={id}>{children}</LazyTerm></Suspense>;
}
