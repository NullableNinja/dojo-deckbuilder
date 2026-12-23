// Said once, linked everywhere (docs/design/pages/design.md §3). The career card (Clearance Level, Merit, tickets,
// Diploma) lives in one place, the Collection's Dojo Record; every other page that wants to mention it carries this
// one-line stamp instead, which links there. (Home says it in its resource strip, app/home/home-strip.tsx.)
import type { CareerSummary } from "./career-summary";
import { useCareerSummary } from "./career-ui";
import { navigate, type SiteRoute } from "../shell/routing";
import { useOpensAt } from "../play/mode-link";
import "./career-stamp.css";
import { formatAmount } from "../ui/amount";

/** Where the one Dojo Record lives: the Collection's Record tab. */
export const DOJO_RECORD_ROUTE: SiteRoute = { page: "collection", tab: "record" };

/** "4,200 Merit · 175 to Clearance Level 15", or the last line once the track ends. */
function stampLine(summary: Pick<CareerSummary, "merit" | "level" | "progress" | "nextLevel">) {
  const merit = `${formatAmount(summary.merit)} Merit`;
  if (!summary.nextLevel || summary.progress.next === null) return merit;
  return `${merit} · ${formatAmount(summary.progress.next - summary.merit)} to Clearance Level ${summary.nextLevel.level}`;
}

/**
 * The one-line career stamp: a level seal, "Dojo Record · Purple Diploma", the Merit line, ›. Links to the Dojo Record;
 * before the Collection opens it is the same line with nowhere to go.
 */
export function CareerStamp({ summary = null, onOpen }: { summary?: CareerSummary | null; onOpen?: () => void }) {
  const live = useCareerSummary();
  const recordOpen = useOpensAt(DOJO_RECORD_ROUTE) === null;
  const shown = summary ?? live;
  if (!shown) return null;
  const face = <>
    <span className="career-stamp-seal" aria-hidden="true"><small>CL</small>{shown.level}</span>
    <span className="career-stamp-text"><b>Dojo Record · {shown.diploma}</b><small>{stampLine(shown)}</small></span>
  </>;
  if (!onOpen && !recordOpen) return <div className="career-stamp">{face}<span className="sr-only">Clearance Level {shown.level}.</span></div>;
  return <button type="button" className="career-stamp" onClick={onOpen ?? (() => navigate(DOJO_RECORD_ROUTE))}>
    {face}
    <span className="sr-only">Clearance Level {shown.level}. Open your Dojo Record.</span>
    <i aria-hidden="true">›</i>
  </button>;
}
