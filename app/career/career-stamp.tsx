// Said once, linked everywhere (docs/design/pages/design.md §3). The career card (Clearance Level, Merit, tickets,
// Diploma) lives in one place, the Collection's Dojo Record; every other page that wants to mention it carries this
// one-line stamp instead, which links there. (Home says it in its resource strip, app/home/home-strip.tsx.)
import type { CareerSummary } from "./career-summary";
import { useCareerSummary } from "./career-ui";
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
