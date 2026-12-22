// Home on a phone and a tablet, as a game lobby (W2-03): the resource strip, the lead card (app/home/home-lead.ts), other
// saved runs, Today's work and "More ways to play".
import { fighterPortraitUrl } from "../mat/fighter-art";
import { fieldTestStatus } from "../ladder/ladder-status";
import type { HomeHero } from "./home-hero";
import type { HomeLead, LeadVenue } from "./home-lead";
import { ShellHold } from "../shell/shell-busy-hooks";
import { serializeRoute, type SiteRoute } from "../shell/routing";
import { placeById } from "../shell/site-navigation";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { useModeAccess } from "../play/mode-gate";
import mailroomArt from "../assets/locations/backdrops/pneumatic-records-transfer-room.webp";
import officeArt from "../assets/locations/backdrops/office-cubicle-maze.webp";
import storyArt from "../assets/locations/backdrops/corporate-conference-room.webp";
import { CutoutArt, FighterArt } from "./home-fighter-art";
import { HomeStrip } from "./home-strip";
import { NextGoal } from "./home-goal";
import { TodaysWork } from "./home-work";
import "./mobile-dojo-home.css";

const VENUE_ART: Record<LeadVenue, string> = { mailroom: mailroomArt, office: officeArt, story: storyArt };

/** The lead's one action (a page link, or a button when the lead is an action) and its quiet second choice; Home's phone card and wide stage both use it. */
export function LeadActions({ lead, actionClass, secondaryClass }: { lead: HomeLead; actionClass: string; secondaryClass: string }) {
  return <div className="home-lead-actions action-pair">
    {lead.onAct ? <button type="button" className={actionClass} onClick={lead.onAct}>{lead.action}<span aria-hidden="true">→</span></button>
      : <a className={actionClass} href={serializeRoute(lead.route)}>{lead.action}<span aria-hidden="true">→</span></a>}
    {lead.secondary && <button type="button" className={secondaryClass} onClick={lead.secondary.onAct}>{lead.secondary.label}</button>}
  </div>;
}

/** One mode as a tile: the Desk's portrait for that place (app/shell/site-navigation.ts) over its name. */
function ModeTile({ route, label, placeId }: { route: SiteRoute; label: string; placeId: string }) {
  const art = placeById(placeId)?.art;
  return <a className="mobile-dojo-tile" href={serializeRoute(route)}>
    <span className="mobile-dojo-tile-art" aria-hidden="true">{art && <img src={fighterPortraitUrl(art)} alt="" loading="lazy" decoding="async" />}</span>
    <b>{label}</b>
  </a>;
}

/** Who stands opposite on the lead card: a guest by its picture folder, else a catalog fighter, else nobody. */
function LeadOpponent({ lead }: { lead: HomeLead }) {
  if (lead.guest) return <CutoutArt image={fighterPortraitUrl(lead.guest.cutout)} eager />;
  return lead.opponentId ? <FighterArt fighterId={lead.opponentId} eager /> : null;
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
    <HomeStrip />
    <NextGoal />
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

    <TodaysWork storyUrl={storyUrl} storyFighterId={hero.faceOff.fighterId} />

    {/* Story Mode and the Job Board live in Today now. The other modes are one row of tiles, as an app's home screen
        shows its sections, not a list of links (app-feel H4). */}
    <nav className="mobile-dojo-files" aria-label="More ways to play">
      {shown("cases") && <ModeTile route={{ page: "cases" }} label="Boss Blitz Cases" placeId="boss-blitz" />}
      <ModeTile route={{ page: "playtest" }} label="Quick Duel" placeId="playtest" />
      {lead.route.page !== "fieldtest" && !otherLadder && shown("fieldtest") && <ModeTile route={{ page: "fieldtest" }} label="Corporate Ladder" placeId="fieldtest" />}
      {shown("duel") && <ModeTile route={{ page: "duel" }} label="Fight a Friend" placeId="duel" />}
    </nav>
  </section>;
}
