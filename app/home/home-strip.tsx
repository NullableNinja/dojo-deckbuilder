// Home's resource strip (design study W2-03): the player's standing in one row above the lead, as a game lobby shows it.
// The Clearance seal and Merit open the Dojo Record; a brass chip counts the packs to open (or the tickets saved while the
// Pack Counter is sealed); the Daily streak shows while one runs. It replaces the career stamp and the orange ticket note
// that sat below Today. While a new career's first pack is on offer (app/collection/first-pack-entry.ts), the pack chip
// opens it in place, in the Pack Counter's own ceremony, so leaving Orientation's result never loses it.
import { useRef } from "react";
import { careerStore } from "../career/career";
import { DOJO_RECORD_ROUTE } from "../career/career-stamp";
import { useCareerSummary } from "../career/career-ui";
import { packsLockedAt } from "../play/mode-gate";
import { ModeLink, useOpensAt } from "../play/mode-link";
import { serializeRoute } from "../shell/routing";
import { streaks } from "../today/daily-bout.ts";
import { useDailyRecord } from "../today/daily-store";
import { localDayNumber } from "../today/local-day.ts";
import { useFirstPackEntry } from "../collection/first-pack-entry";
import { packChipLabel } from "./home-lobby-words";
import "./home-strip.css";
import { formatAmount } from "../ui/amount.ts";

/** A brass stat chip: a count over its label ("28 / packs to open"), one link. */
function StatChip({ href, count, label }: { href: string; count: number; label: string }) {
  return <a className="home-strip-chip" href={href}><b>{formatAmount(count)}</b><small>{label}</small></a>;
}

export function HomeStrip() {
  const summary = useCareerSummary();
  const daily = useDailyRecord();
  // After the ceremony the offer is used and the chip is a link again: focus returns to whichever chip is there.
  const strip = useRef<HTMLElement>(null);
  const firstPack = useFirstPackEntry(() => strip.current?.querySelector<HTMLElement>(".home-strip-chip") ?? null);
  // The record opens with the Collection: before then the chip is the player's own level, plain, and points nowhere.
  const recordOpen = useOpensAt(DOJO_RECORD_ROUTE) === null;
  if (!summary) return null;
  const packs = packChipLabel(summary.tickets, packsLockedAt(careerStore.get()));
  const streak = streaks(daily, localDayNumber()).played;
  return <><nav ref={strip} className="home-strip" aria-label="Your standing">
    <ModeLink route={DOJO_RECORD_ROUTE} className="home-strip-record" saysWhen={false}>
      <span className="home-strip-seal" aria-hidden="true"><small>CL</small>{summary.level}</span>
      <span className="home-strip-merit"><b>{formatAmount(summary.merit)}</b><small>Merit</small></span>
      <span className="sr-only">Clearance Level {summary.level}, {summary.diploma}.{recordOpen && " Open your Dojo Record."}</span>
    </ModeLink>
    {firstPack.offered
      ? <button type="button" className="home-strip-chip" onClick={firstPack.open} aria-label="Open your pack: one pack to open now"><b>1</b><small>pack to open</small></button>
      : packs && <StatChip href={serializeRoute({ page: "collection", tab: "packs" })} count={summary.tickets} label={packs} />}
    {streak > 0 && <StatChip href={serializeRoute({ page: "daily" })} count={streak} label="day streak" />}
  </nav>
    {firstPack.opener}
  </>;
}
