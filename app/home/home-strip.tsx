// Home's resource strip (design study W2-03): the player's standing in one row above the lead, as a game lobby shows it.
// The Clearance seal and Merit open the Dojo Record; a brass chip counts the packs to open (or the tickets saved while the
// Pack Counter is sealed); the Daily streak shows while one runs. It replaces the career stamp and the orange ticket note
// that sat below Today. While a new career's first pack is on offer (content/packs.json boosterRules.firstPack), the
// pack chip opens it in place, in the Pack Counter's own ceremony, so leaving Orientation's result never loses it.
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { careerStore } from "../career/career";
import { useCareer } from "../career/use-career";
import { DOJO_RECORD_ROUTE } from "../career/career-stamp";
import { useCareerSummary } from "../career/career-ui";
import { packsLockedAt } from "../play/mode-gate";
import { serializeRoute } from "../shell/routing";
import { streaks } from "../today/daily-bout.ts";
import { useDailyRecord } from "../today/daily-store";
import { localDayNumber } from "../today/local-day.ts";
import { firstPackOfferFor } from "../collection/first-pack-offer";
import { softFailure } from "../platform/soft-failure";
import { packChipLabel } from "./home-lobby-words";
import "./home-strip.css";

const FirstPackOpener = lazy(() => import("../collection/first-pack").then((module) => ({ default: module.FirstPackOpener })));

/** A brass stat chip: a count over its label ("28 / packs to open"), one link. */
function StatChip({ href, count, label }: { href: string; count: number; label: string }) {
  return <a className="home-strip-chip" href={href}><b>{count.toLocaleString()}</b><small>{label}</small></a>;
}

export function HomeStrip() {
  const summary = useCareerSummary();
  const daily = useDailyRecord();
  const offered = Boolean(firstPackOfferFor(useCareer()));
  const [opening, setOpening] = useState(false);
  // While it is on offer, the opener's code is fetched ahead of the tap.
  useEffect(() => { if (offered) import("../collection/first-pack").catch((error) => softFailure("first-pack-prefetch", error)); }, [offered]);
  // After the ceremony the offer is used and the chip is a link again: focus returns to whichever chip is there.
  const strip = useRef<HTMLElement>(null);
  if (!summary) return null;
  const packs = packChipLabel(summary.tickets, packsLockedAt(careerStore.get()));
  const streak = streaks(daily, localDayNumber()).played;
  return <><nav ref={strip} className="home-strip" aria-label="Your standing">
    <a className="home-strip-record" href={serializeRoute(DOJO_RECORD_ROUTE)}>
      <span className="home-strip-seal" aria-hidden="true"><small>CL</small>{summary.level}</span>
      <span className="home-strip-merit"><b>{summary.merit.toLocaleString()}</b><small>Merit</small></span>
      <span className="sr-only">Clearance Level {summary.level}, {summary.diploma}. Open your Dojo Record.</span>
    </a>
    {offered
      ? <button type="button" className="home-strip-chip" onClick={() => setOpening(true)} aria-label="Open your pack: one pack to open now"><b>1</b><small>pack to open</small></button>
      : packs && <StatChip href={serializeRoute({ page: "collection", tab: "packs" })} count={summary.tickets} label={packs} />}
    {streak > 0 && <StatChip href={serializeRoute({ page: "daily" })} count={streak} label="day streak" />}
  </nav>
    {opening && <Suspense fallback={null}><FirstPackOpener returnFocus={() => strip.current?.querySelector<HTMLElement>(".home-strip-chip") ?? null} onClosed={() => setOpening(false)} /></Suspense>}
  </>;
}
