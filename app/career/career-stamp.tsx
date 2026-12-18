// Said once, linked everywhere (docs/design/pages/design.md §3). The career card (Clearance Level, Merit, tickets,
// Diploma) lives in one place, the Collection's Dojo Record; every other page that wants to mention it carries this
// one-line stamp instead, which links there. The Booster Ticket note is the lasting state the old "1 Booster Ticket
// waiting" toast announced on every page (B10): a quiet link on the page that wants it, never a toast over the first
// screen.
import { careerStore } from "./career";
import { ticketActionLabel } from "./career-labels";
import type { CareerSummary } from "./career-summary";
import { useCareerSummary } from "./career-ui";
import { packsLockedAt } from "../play/mode-gate";
import { navigate, type SiteRoute } from "../shell/routing";
import "./career-stamp.css";

/** Where the one Dojo Record lives: the Collection's Record tab. */
export const DOJO_RECORD_ROUTE: SiteRoute = { page: "collection", tab: "record" };

/** "4,200 Merit · 175 to Clearance Level 15", or the last line once the track ends. */
function stampLine(summary: Pick<CareerSummary, "merit" | "level" | "progress" | "nextLevel">) {
  const merit = `${summary.merit.toLocaleString()} Merit`;
  if (!summary.nextLevel || summary.progress.next === null) return merit;
  return `${merit} · ${(summary.progress.next - summary.merit).toLocaleString()} to Clearance Level ${summary.nextLevel.level}`;
}

/** The one-line career stamp: a level seal, "Dojo Record · Purple Diploma", the Merit line, ›. Links to the Dojo Record. */
export function CareerStamp({ summary = null, onOpen }: { summary?: CareerSummary | null; onOpen?: () => void }) {
  const live = useCareerSummary();
  const shown = summary ?? live;
  if (!shown) return null;
  return <button type="button" className="career-stamp" onClick={onOpen ?? (() => navigate(DOJO_RECORD_ROUTE))}>
    <span className="career-stamp-seal" aria-hidden="true"><small>CL</small>{shown.level}</span>
    <span className="career-stamp-text"><b>Dojo Record · {shown.diploma}</b><small>{stampLine(shown)}</small></span>
    <span className="sr-only">Clearance Level {shown.level}. Open your Dojo Record.</span>
    <i aria-hidden="true">›</i>
  </button>;
}

/** Where waiting Booster Tickets can be used, including the required Clearance when the counter is sealed. */
function ticketNoteText(tickets: number, packsAt: number | null) {
  if (tickets <= 0) return null;
  const count = `${tickets} Booster ${tickets === 1 ? "Ticket" : "Tickets"}`;
  return packsAt !== null
    ? { title: `${count} saved`, detail: `Pack Counter opens at Clearance Level ${packsAt}.`, action: "See requirement" }
    : { title: `${count} waiting`, detail: "Open them at the Pack Counter.", action: ticketActionLabel(null, tickets) };
}

/** A link to the Pack Counter or its Clearance seal while Booster Tickets wait. */
export function BoosterTicketNote() {
  const summary = useCareerSummary();
  const packsAt = summary ? packsLockedAt(careerStore.get()) : null;
  const note = ticketNoteText(summary?.tickets ?? 0, packsAt);
  if (!note) return null;
  return <button type="button" className={packsAt === null ? "ticket-note" : "ticket-note is-sealed"} onClick={() => navigate({ page: "collection", tab: "packs" })}>
    <span className="ticket-note-punch" aria-hidden="true" /><span className="ticket-note-text"><b>{note.title}</b><small>{note.detail}</small></span>
    <em>{note.action} <i aria-hidden="true">›</i></em>
  </button>;
}
