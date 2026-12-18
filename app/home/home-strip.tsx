// Home's resource strip (design study W2-03): the player's standing in one row above the lead, as a game lobby shows it.
// The Clearance seal and Merit open the Dojo Record; a brass chip counts the packs to open (or the tickets saved while the
// Pack Counter is sealed); the Daily streak shows while one runs. It replaces the career stamp and the orange ticket note
// that sat below Today.
import { careerStore } from "../career/career";
import { DOJO_RECORD_ROUTE } from "../career/career-stamp";
import { useCareerSummary } from "../career/career-ui";
import { packsLockedAt } from "../play/mode-gate";
import { serializeRoute } from "../shell/routing";
import { streaks } from "../today/daily-bout.ts";
import { useDailyRecord } from "../today/daily-store";
import { localDayNumber } from "../today/local-day.ts";
import { packChipLabel } from "./home-lobby-words";
import "./home-strip.css";

/** A brass stat chip: a count over its label ("28 / packs to open"), one link. */
function StatChip({ href, count, label }: { href: string; count: number; label: string }) {
  return <a className="home-strip-chip" href={href}><b>{count.toLocaleString()}</b><small>{label}</small></a>;
}

export function HomeStrip() {
  const summary = useCareerSummary();
  const daily = useDailyRecord();
  if (!summary) return null;
  const packs = packChipLabel(summary.tickets, packsLockedAt(careerStore.get()));
  const streak = streaks(daily, localDayNumber()).played;
  return <nav className="home-strip" aria-label="Your standing">
    <a className="home-strip-record" href={serializeRoute(DOJO_RECORD_ROUTE)}>
      <span className="home-strip-seal" aria-hidden="true"><small>CL</small>{summary.level}</span>
      <span className="home-strip-merit"><b>{summary.merit.toLocaleString()}</b><small>Merit</small></span>
      <span className="sr-only">Clearance Level {summary.level}, {summary.diploma}. Open your Dojo Record.</span>
    </a>
    {packs && <StatChip href={serializeRoute({ page: "collection", tab: "packs" })} count={summary.tickets} label={packs} />}
    {streak > 0 && <StatChip href={serializeRoute({ page: "daily" })} count={streak} label="day streak" />}
  </nav>;
}
