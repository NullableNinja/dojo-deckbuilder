// Home's card of the day: the Daily Bout's card and its challenge (docs/design/daily-bout-v2.md). The card is earned by
// meeting the challenge on the Daily Bout, never claimed here. The rotation and the Second Printing's card faces load
// after Home has painted (app/today/use-daily-challenge.ts, app/today/daily-challenge-ui.tsx), so Home's own bundle
// carries neither; until then a paper skeleton holds the place.
import { lazy, Suspense } from "react";
import { navigate } from "../shell/routing";
import { useModeAccess } from "../play/mode-gate";
import { useDailyChallenge } from "../today/use-daily-challenge";
import { useNearViewport } from "../ui/use-near-viewport";

const ChallengeCard = lazy(() => import("../today/daily-challenge-ui").then((module) => ({ default: module.ChallengeCardFace })));
const ChallengeBrief = lazy(() => import("../today/daily-challenge-ui").then((module) => ({ default: module.ChallengeBrief })));

const Pending = () => <div className="cotd-print cotd-print--pending" aria-hidden="true"><i /><i /><i /><i /></div>;

/**
 * `inFolder`: inside Home's lower folder on a phone (app/home/home-folder.tsx). The folder tab names it, so the heading is
 * the card's name, and the card prints small beside its words instead of a whole screen tall. `onBrowse`: the Card
 * Library button, on the stacked Home only (a phone has the CARDS tab, app-feel H2).
 */
export function HomeCardOfTheDay({ onBrowse, inFolder = false }: { onBrowse?: () => void; inFolder?: boolean }) {
  const [ref, near] = useNearViewport<HTMLElement>("800px 0px");
  const access = useModeAccess();
  const libraryOpen = access.forMode("card-library")?.open !== false;
  const dailyOpen = access.forPage("daily")?.open !== false;
  const challenge = useDailyChallenge();
  const shown = near && challenge;
  return <section ref={ref} className={inFolder ? "cotd is-in-folder" : "shell home-block cotd"} aria-labelledby="cotd-title" aria-busy={!challenge}>
    <div className="cotd-card">
      {shown ? <Suspense fallback={<Pending />}><ChallengeCard catalogId={challenge.card.catalogId} /></Suspense> : <Pending />}
      <span className="cotd-pin" aria-hidden="true" />
    </div>
    <div className="cotd-copy">
      {!inFolder && <span className="home-block-tab" aria-hidden="true" />}
      {inFolder
        ? <h3 id="cotd-title"><span className="sr-only">Card of the day: </span>{challenge ? challenge.card.name : <span className="sr-only">loading today's card</span>}</h3>
        : <h2 id="cotd-title">Card of the day{challenge ? <>: <em>{challenge.card.name}</em></> : <span className="sr-only">: loading today's card</span>}</h2>}
      {shown ? <Suspense fallback={<p className="cotd-skeleton" aria-hidden="true"><i /><i /></p>}><ChallengeBrief challenge={challenge} named={false} compact={inFolder} /></Suspense>
        : <p className="cotd-skeleton" aria-hidden="true"><i /><i /></p>}
      <div className="cotd-actions">
        {dailyOpen && <button type="button" className="button primary" onClick={() => navigate({ page: "daily" })}>Take the challenge <span aria-hidden="true">→</span></button>}
        {libraryOpen && onBrowse && <button type="button" className="button ghost" onClick={onBrowse}>Browse the Card Library</button>}
      </div>
    </div>
  </section>;
}
