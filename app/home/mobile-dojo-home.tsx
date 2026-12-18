// Home on a phone and a tablet: the lead card (app/home/home-lead.ts), other saved runs, Today's four cards and "More ways to play".
import { useOpenTasks } from "../today/use-open-tasks";
import { TaskDot } from "../ui/task-dot";
import { placeById } from "../shell/site-navigation";
import { useCallback, useEffect, useState } from "react";
import type { Docket } from "../story/story-docket";
import { facingProps, fighterIllustrationUrl, fighterPortraitUrl } from "../mat/fighter-art";
import { fighterById } from "../today/daily-roster";
import { useDailyChallenge } from "../today/use-daily-challenge";
import { dailyNumber } from "../today/daily-bout.ts";
import { localDayNumber } from "../today/local-day.ts";
import { useDailyRecord } from "../today/daily-store";
import { fieldTestStatus } from "../ladder/ladder-status";
import type { HomeHero } from "./home-hero";
import type { HomeLead, LeadVenue } from "./home-lead";
import { ShellHold } from "../shell/shell-busy-hooks";
import { boardFor, completedOn } from "../today/job-postings";
import { attemptsLeft, readReview, REVIEW, reviewFor } from "../today/quarterly-review";
import { serializeRoute } from "../shell/routing";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { useModeAccess } from "../play/mode-gate";
import { economy } from "../career/career";
import { useCareerSummary } from "../career/career-ui";
import mailroomArt from "../assets/locations/backdrops/pneumatic-records-transfer-room.webp";
import officeArt from "../assets/locations/backdrops/office-cubicle-maze.webp";
import storyArt from "../assets/locations/backdrops/corporate-conference-room.webp";
import "./mobile-dojo-home.css";
import { currentWorldFlags } from "../story/world-state.ts";
import { softFailure } from "../platform/soft-failure.ts";

const VENUE_ART: Record<LeadVenue, string> = { mailroom: mailroomArt, office: officeArt, story: storyArt };

/** The lead's one action (a page link, or a button when the lead is an action) and its quiet second choice; Home's phone card and wide stage both use it. */
export function LeadActions({ lead, actionClass, secondaryClass }: { lead: HomeLead; actionClass: string; secondaryClass: string }) {
  return <div className="home-lead-actions action-pair">
    {lead.onAct ? <button type="button" className={actionClass} onClick={lead.onAct}>{lead.action}<span aria-hidden="true">→</span></button>
      : <a className={actionClass} href={serializeRoute(lead.route)}>{lead.action}<span aria-hidden="true">→</span></a>}
    {lead.secondary && <button type="button" className={secondaryClass} onClick={lead.secondary.onAct}>{lead.secondary.label}</button>}
  </div>;
}

/** A cut-out picture; a plain paper silhouette holds its place until the art arrives on a slow connection (W2-04). */
function CutoutArt({ image, eager = false }: { image: string | undefined; eager?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (!image) return null;
  return <span className="home-fighter-art" data-loaded={loaded || undefined}>
    <img key={image} src={image} alt="" {...facingProps(image)} loading={eager ? "eager" : "lazy"} decoding="async" onLoad={() => setLoaded(true)} />
  </span>;
}

function FighterArt({ fighterId, eager = false }: { fighterId: string; eager?: boolean }) {
  const fighter = fighterById.get(fighterId);
  return <CutoutArt image={fighter && fighterIllustrationUrl(fighter)} eager={eager} />;
}

/** Who stands opposite on the lead card: a guest by its picture folder, else a catalog fighter, else nobody. */
function LeadOpponent({ lead }: { lead: HomeLead }) {
  if (lead.guest) return <CutoutArt image={fighterPortraitUrl(lead.guest.cutout)} eager />;
  return lead.opponentId ? <FighterArt fighterId={lead.opponentId} eager /> : null;
}

/**
 * The Saga's "Next on the docket" (app/story/story-docket.ts), loaded after Home has painted so Home's own bundle carries none
 * of the story files; until then the card shows the line below.
 */
function useSagaDocket(): Docket | null {
  const [docket, setDocket] = useState<Docket | null>(null);
  useEffect(() => {
    let live = true;
    import("../story/story-docket").then((module) => { if (live) setDocket(module.sagaDocket()); }).catch((error) => softFailure("saga-docket-load", error));
    return () => { live = false; };
  }, []);
  return docket;
}

/** Story Mode's card in Today until the docket has loaded: the run in progress, else the way in. */
function storyCaption(): string {
  const { active } = sagaStatus();
  return active ? sagaRunLine(active) : "Follow a fighter’s chapters";
}

/** Today: four even cards (owner's mockup; outside UX review, points 6 and 13), so Story Mode and the Job Board are
 * one tap from Home without a fifth tab in the bottom bar. */
function Today({ storyUrl, storyFighterId }: { storyUrl: string; storyFighterId: string }) {
  const docket = useSagaDocket();
  const storyLine = storyCaption();
  const today = localDayNumber();
  const bout = useDailyChallenge(today);
  const daily = useDailyRecord();
  const review = readReview();
  const left = attemptsLeft(review);
  const { bossId } = reviewFor(review.week);
  const board = boardFor(undefined, currentWorldFlags());
  const done = completedOn();
  const open = board.filter((contract) => !done.has(contract.id));
  // A closed mode has no card here at all: it arrives with the unlock reveal (app/mode-reveal.tsx), not as a teaser.
  const access = useModeAccess();
  const shown = (page: string) => access.forPage(page)?.open !== false;
  const reachable = useCallback((placeId: string) => { const page = placeById(placeId)?.page; return Boolean(page) && access.forPage(page!)?.open !== false; }, [access]);
  const work = useOpenTasks(reachable);
  // UX-06: below the level the day's work opens at, the Today link carries a brass stamp naming that level.
  const dailyAccess = access.forPage("daily");
  const opensAt = dailyAccess && !dailyAccess.open ? dailyAccess.level : null;
  const summary = useCareerSummary();
  const openingLevel = economy.levels.find(({ level }) => level === opensAt);
  const meritLeft = openingLevel && summary ? Math.max(0, openingLevel.meritTotal - summary.merit) : null;
  const dot = (...places: string[]) => <TaskDot tasks={work.tasks.filter((task) => places.includes(task.place))} />;

  return <section className="mobile-dojo-today" aria-labelledby="mobile-dojo-today-title">
    <h2 id="mobile-dojo-today-title"><a href={serializeRoute({ page: "today" })}>Today <span aria-hidden="true">→</span></a>{opensAt && <small className="mobile-dojo-opens">Daily Bout at L{opensAt}{meritLeft !== null && <span>{meritLeft.toLocaleString()} Merit to go</span>}</small>}</h2>
    <div className="mobile-dojo-today-grid">
      {shown("daily") && <a className="mobile-dojo-today-card" href={serializeRoute({ page: "daily" })}>
        <div className="mobile-dojo-today-art mobile-dojo-today-art--duel" aria-hidden="true">
          {bout && <><FighterArt fighterId={bout.fighterId} /><b>VS</b><FighterArt fighterId={bout.opponentId} /></>}
        </div>
        <span className="mobile-dojo-today-caption"><strong>Daily Bout</strong><small>{daily.results[today] ? "Filed today" : bout ? `${bout.type.name} · ${bout.card.name}` : `Bout #${dailyNumber(today)}`}</small></span>
        {dot("daily", "today")}
      </a>}
      {shown("review") && <a className="mobile-dojo-today-card" href={serializeRoute({ page: "review" })}>
        <div className="mobile-dojo-today-art mobile-dojo-today-art--review" aria-hidden="true"><FighterArt fighterId={bossId} /></div>
        <span className="mobile-dojo-today-caption"><strong>{REVIEW.title}</strong><small>{left ? `${left} ${left === 1 ? "attempt" : "attempts"} left` : "Back tomorrow"}</small></span>
      </a>}
      <a className="mobile-dojo-today-card" href={docket ? serializeRoute(docket.route) : storyUrl}>
        <div className="mobile-dojo-today-art mobile-dojo-today-art--story" aria-hidden="true"><img className="mobile-dojo-today-venue" src={storyArt} alt="" loading="lazy" decoding="async" /><FighterArt fighterId={docket?.fighterId ?? storyFighterId} /></div>
        <span className="mobile-dojo-today-caption"><strong>Story Mode</strong><small>{storyLine}</small>{docket && docket.line !== storyLine && <small>{docket.line}</small>}</span>
        {dot("campaigns")}
      </a>
      {shown("jobs") && <a className="mobile-dojo-today-card" href={serializeRoute({ page: "jobs" })}>
        <div className="mobile-dojo-today-art mobile-dojo-today-art--jobs" aria-hidden="true">{(open[0] ?? board[0])?.client && <FighterArt fighterId={(open[0] ?? board[0]).client} />}</div>
        <span className="mobile-dojo-today-caption"><strong>Job Board</strong><small>{open.length ? `${open.length} of ${board.length} open` : "All done today"}</small></span>
      </a>}
    </div>
  </section>;
}

export function MobileDojoHome({ hero, lead }: { hero: HomeHero; lead: HomeLead }) {
  const duel = Boolean(lead.guest || lead.opponentId);
  const ladder = fieldTestStatus();
  const access = useModeAccess();
  const shown = (page: string) => access.forPage(page)?.open !== false;
  const story = sagaStatus().active;
  const storyUrl = serializeRoute({ page: "campaigns", story: story ? { view: "board" } : {} });
  const otherStory = lead.route.page !== "campaigns" ? story : null;
  const otherLadder = lead.route.page !== "fieldtest" && shown("fieldtest") ? ladder.active : null;
  return <section className="mobile-dojo-home shell" aria-label="Dojo home">
    <section className="mobile-dojo-feature" aria-labelledby="mobile-dojo-title">
      {lead.intro && <ShellHold reason="intro" />}
      <div className="mobile-dojo-feature-art" aria-hidden="true">
        <img className="mobile-dojo-venue" src={VENUE_ART[lead.venue]} alt="" fetchPriority="high" decoding="async" />
        <div className={`mobile-dojo-feature-fighter${duel ? " mobile-dojo-feature-fighter--duel" : ""}`}>
          <FighterArt fighterId={lead.fighterId} eager />{duel && <><b>VS</b><LeadOpponent lead={lead} /></>}
        </div>
        {lead.stamp && <span className="mobile-dojo-feature-stamp">{lead.stamp}</span>}
      </div>
      <div className="mobile-dojo-feature-copy">
        <h1 id="mobile-dojo-title">{lead.title}</h1>
        <p>{lead.detail}{lead.stamp && <span className="sr-only">{lead.detail ? ". " : ""}{lead.stamp}.</span>}</p>
        <LeadActions lead={lead} actionClass="mobile-dojo-feature-action button primary" secondaryClass="mobile-dojo-feature-secondary button ghost" />
      </div>
    </section>

    {(otherStory || otherLadder) && <nav className="mobile-dojo-return" aria-label="Other saved runs">
      {otherStory && <a href={storyUrl} className="button ghost"><strong>Continue Story Mode</strong><small>{sagaRunLine(otherStory)}</small></a>}
      {otherLadder && <a href={serializeRoute({ page: "fieldtest" })} className="button ghost"><strong>Continue Corporate Ladder</strong><small>Floor {otherLadder.floor} · {otherLadder.hp}/{otherLadder.maxHp} HP</small></a>}
    </nav>}

    <Today storyUrl={storyUrl} storyFighterId={hero.faceOff.fighterId} />

    {/* Story Mode and the Job Board live in Today now; a lone last link spans the row (no orphan). */}
    <nav className="mobile-dojo-files" aria-label="More ways to play">
      {shown("cases") && <a href={serializeRoute({ page: "cases" })}>Boss Blitz Cases <span aria-hidden="true">→</span></a>}
      {lead.route.page !== "playtest" && <a href={serializeRoute({ page: "playtest" })}>Quick Duel <span aria-hidden="true">→</span></a>}
      {lead.route.page !== "fieldtest" && !otherLadder && shown("fieldtest") && <a href={serializeRoute({ page: "fieldtest" })}>Corporate Ladder <span aria-hidden="true">→</span></a>}
      {shown("duel") && <a href={serializeRoute({ page: "duel" })}>Fight a Friend <span aria-hidden="true">→</span></a>}
    </nav>
  </section>;
}
