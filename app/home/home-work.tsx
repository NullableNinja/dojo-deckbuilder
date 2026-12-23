// Home's "Today's work" (design study W2-03): the day's modes as one rail of state medallions, chained in the order a
// player works through them (Daily Bout → Job Board → Quarterly Review → Story Mode). Each medallion says its state in
// words ("Back tomorrow · Bout #21", "2 jobs left") and a filed one carries a brass check. A closed mode has no medallion:
// it arrives with the unlock reveal (app/mode-reveal.tsx), not as a teaser.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { Docket } from "../story/story-docket";
import { useOpenTasks } from "../today/use-open-tasks";
import { TaskDot } from "../ui/task-dot";
import { placeById } from "../shell/site-navigation";
import { useDailyChallenge } from "../today/use-daily-challenge";
import { localDayNumber } from "../today/local-day.ts";
import { useDailyRecord } from "../today/daily-store";
import { boardFor, completedOn } from "../today/job-postings";
import { attemptsLeft, readReview, REVIEW, reviewFor } from "../today/quarterly-review";
import { serializeRoute } from "../shell/routing";
import { sagaRunLine, sagaStatus } from "../story/story-status";
import { useModeAccess } from "../play/mode-gate";
import { ModeLink } from "../play/mode-link";
import { economy } from "../career/career";
import { useCareerSummary } from "../career/career-ui";
import { currentWorldFlags } from "../story/world-state.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { CutoutArt, DESK_FACES, deskFace, fighterArtUrl } from "./home-fighter-art";
import { dailyState, jobsState, reviewState } from "./home-lobby-words";
import "./home-work.css";
import { formatAmount } from "../ui/amount.ts";

/**
 * The Saga's "Next on the docket" (app/story/story-docket.ts), loaded after Home has painted so Home's own bundle carries none
 * of the story files; until then the medallion shows the line below.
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

/** Story Mode's line until the docket has loaded: the run in progress, else the way in. */
function storyCaption(): string {
  const { active } = sagaStatus();
  return active ? sagaRunLine(active) : "Follow a fighter’s chapters";
}

/** One stop of the day. `said`: the state in full for screen readers, where `state` is cut to fit the caption. */
function Medallion({ href, label, state, said, done = false, art, dot }: { href: string; label: string; state: string; said?: string; done?: boolean; art: ReactNode; dot?: ReactNode }) {
  return <li className="home-medallion" data-done={done || undefined}>
    <a href={href}>
      <span className="home-medallion-disc" aria-hidden="true">{art}{done && <i className="home-medallion-check">✓</i>}</span>
      <strong>{label}</strong>{said ? <><small aria-hidden="true">{state}</small><span className="sr-only">{said}</span></> : <small>{state}</small>}
      {dot}
    </a>
  </li>;
}

/** Below the level the day's work opens at, the heading carries a brass stamp naming that level (UX-06). */
function OpensAtStamp() {
  const access = useModeAccess();
  const summary = useCareerSummary();
  const dailyAccess = access.forPage("daily");
  const opensAt = dailyAccess && !dailyAccess.open ? dailyAccess.level : null;
  if (!opensAt) return null;
  const openingLevel = economy.levels.find(({ level }) => level === opensAt);
  const meritLeft = openingLevel && summary ? Math.max(0, openingLevel.meritTotal - summary.merit) : null;
  return <small className="mobile-dojo-opens">Daily Bout at L{opensAt}{meritLeft !== null && <span>{formatAmount(meritLeft)} Merit to go</span>}</small>;
}

/** What Today's work shows, read once by Home (app/home/mobile-dojo-home.tsx), which also picks every face on the screen. */
export function useWorkStops(storyFighterId: string) {
  const docket = useSagaDocket();
  const today = localDayNumber();
  const bout = useDailyChallenge(today);
  const filed = Boolean(useDailyRecord().results[today]);
  const review = readReview();
  const board = boardFor(undefined, currentWorldFlags());
  const finished = completedOn();
  const open = board.filter((contract) => !finished.has(contract.id));
  const access = useModeAccess();
  const shown = (page: string) => access.forPage(page)?.open !== false;
  return { docket, today, bout, filed, review, left: attemptsLeft(review), open, client: (open[0] ?? board[0])?.client, shown, storyFighterId };
}
export type WorkStops = ReturnType<typeof useWorkStops>;

/**
 * The faces each medallion would show, best first (app/home/home-faces.ts): its own fighter, its place's Desk portrait,
 * then any Desk portrait, so no face repeats. A medallion that is not shown asks for none.
 */
export function workFaceWishes(stops: WorkStops): (string | undefined)[][] {
  const wish = (own: string | null | undefined, placeId: string) => [fighterArtUrl(own), deskFace(placeId), ...DESK_FACES];
  return [
    stops.shown("daily") && stops.bout ? wish(stops.bout.fighterId, "today") : [],
    stops.shown("jobs") && stops.client ? wish(stops.client, "jobs") : [],
    stops.shown("review") ? wish(reviewFor(stops.review.week).bossId, "review") : [],
    wish(stops.docket?.fighterId ?? stops.storyFighterId, "campaigns"),
  ];
}

/** Today's work, one medallion per mode; `faces` are the ones Home picked for them, in the order of workFaceWishes. */
export function TodaysWork({ storyUrl, stops, faces }: { storyUrl: string; stops: WorkStops; faces: readonly (string | undefined)[] }) {
  const { docket, today, bout, filed, left, open, client, shown } = stops;
  const [dailyFace, jobsFace, reviewFace, storyFace] = faces;
  const access = useModeAccess();
  const reachable = useCallback((placeId: string) => { const page = placeById(placeId)?.page; return Boolean(page) && access.forPage(page!)?.open !== false; }, [access]);
  const work = useOpenTasks(reachable);
  const dot = (...places: string[]) => <TaskDot tasks={work.tasks.filter((task) => places.includes(task.place))} />;

  return <section className="home-work" aria-labelledby="home-work-title">
    <h2 id="home-work-title"><ModeLink route={{ page: "today" }} className="home-work-link" arrow saysWhen={false}>Today’s work</ModeLink><OpensAtStamp /></h2>
    <ol className="home-work-chain">
      {shown("daily") && <Medallion href={serializeRoute({ page: "daily" })} label="Daily Bout" state={dailyState(today, filed)} done={filed}
        art={bout && <CutoutArt image={dailyFace} />} dot={dot("daily", "today")} />}
      {shown("jobs") && <Medallion href={serializeRoute({ page: "jobs" })} label="Job Board" state={jobsState(open.length)} done={!open.length}
        art={client && <CutoutArt image={jobsFace} />} />}
      {shown("review") && <Medallion href={serializeRoute({ page: "review" })} label={REVIEW.title} state={reviewState(left)} done={!left}
        art={<CutoutArt image={reviewFace} />} />}
      <Medallion href={docket ? serializeRoute(docket.route) : storyUrl} label="Story Mode" state={docket?.state ?? storyCaption()} said={docket?.line}
        art={<CutoutArt image={storyFace} />} dot={dot("campaigns")} />
    </ol>
  </section>;
}
