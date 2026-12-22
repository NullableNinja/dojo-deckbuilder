// The mat's one-line note about the table a new player is dealt (P1-06): every basic-table match says what is left out
// and how to reach the full table; the first full-table Quick Duel afterwards says, once, what is now in play. It rides
// on the mat's existing `briefing` strip, so the mat itself does not change.
import type { ReactNode } from "react";
import type { QuickDuelStart } from "../mat/use-match-session.ts";
import { FIRST_EXAMINER_NAME } from "./basic-table.ts";
import "../mat/event-context-strip.css";

function TableNote({ title, children }: { title: string; children: ReactNode }) {
  return <aside className="event-context table-note" aria-label={title}>
    <p className="event-context-title"><b>{title.toLocaleUpperCase()}</b><span>{children}</span></p>
  </aside>;
}

/** The note for a match's start, or nothing (so an event's own strip still shows). */
export function tableNote(start: QuickDuelStart): ReactNode | undefined {
  if (start === "resume" || start.event) return undefined;
  if (start.basicTable) return <TableNote title="Basic table">No scenes, Tempo or Combos yet. Pass {FIRST_EXAMINER_NAME} in The Fundamentals to play the full table.</TableNote>;
  if (start.fullTableNote) return <TableNote title="Full table">Locations, Tempo and Combos are in play from now on. Tap the Location or Combos chip to read one.</TableNote>;
  return undefined;
}
