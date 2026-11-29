// The Department Bulletin on Home: a cork board with this week's notices pinned to it. The Incident launches
// a match with that week's table; the other notices lead to a puzzle, a fighter's file and a rivalry.
import cardsJson from "./data/cards.json";
import { fighterIllustrationUrl } from "./card-art";
import { bulletinFor } from "./bulletin.ts";
import { dayLabel, utcDay } from "./daily-bout.ts";
import kataJson from "../content/kata-problems.json";
import type { KataProblem } from "./kata-problems.ts";
import { allRivalries } from "./fighter-voices.ts";
import { launchKata } from "./kata-launch.ts";
import { queueLaunch } from "./launch-queue.ts";
import { navigate } from "./routing";

type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null };
const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character" && fighterIllustrationUrl(card));
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
// The puzzle list straight from its JSON, so Home does not load the engine.
const KATA_PROBLEMS = kataJson.problems as unknown as KataProblem[];

export function BulletinBoard() {
  const day = utcDay();
  const rivalries = allRivalries();
  const board = bulletinFor(day, { fighters: FIGHTERS.length, problems: KATA_PROBLEMS.length, rivalries: rivalries.length });
  const you = FIGHTERS[board.fighterIndex];
  const them = FIGHTERS[board.opponentIndex];
  const featured = FIGHTERS[(board.fighterIndex + board.problemIndex + 7) % FIGHTERS.length];
  const problem = KATA_PROBLEMS[board.problemIndex];
  const rivalry = rivalries[board.rivalryIndex];
  const answer = () => {
    queueLaunch({ mode: "quick-duel", fighterId: you.catalogId, opponentId: them.catalogId, seed: board.seed, table: board.incident.table, difficulty: "certified", event: { kind: "incident", id: `${board.incident.id}-${board.week}` } });
    navigate({ page: "playtest" });
  };
  return <section className="shell bulletin" aria-labelledby="bulletin-title">
    <header className="bulletin-head"><span className="home-block-tab">★</span><div><h2 id="bulletin-title">Department Bulletin</h2><p>Week of {dayLabel(board.startDay)}. New notices every Monday, the same for every agent.</p></div></header>
    <div className="bulletin-cork">
      <article className="bulletin-notice bulletin-notice--incident">
        <i className="bulletin-pin" aria-hidden="true" />
        <span className="bulletin-kicker">Incident of the week</span>
        <h3>{board.incident.title}</h3>
        <p>{board.incident.notice}</p>
        <p className="bulletin-matchup">This week's case: <b>{you.name}</b> vs <b>{them.name}</b>.</p>
        <button type="button" className="button primary" onClick={answer}>Answer the incident</button>
      </article>
      {problem && <article className="bulletin-notice bulletin-notice--kata">
        <i className="bulletin-pin" aria-hidden="true" />
        <span className="bulletin-kicker">Practice form of the week</span>
        <h3>No. {problem.number}: {problem.title}</h3>
        <p>{problem.brief}</p>
        <button type="button" className="button ghost" onClick={() => launchKata(problem)}>Solve it</button>
      </article>}
      {featured && <article className="bulletin-notice bulletin-notice--fighter">
        <i className="bulletin-pin" aria-hidden="true" />
        <span className="bulletin-kicker">Employee of the week</span>
        <img src={fighterIllustrationUrl(featured)} alt="" loading="lazy" />
        <h3>{featured.name}</h3>
        {featured.flavorText && <p>“{featured.flavorText}”</p>}
        <button type="button" className="button ghost" onClick={() => navigate({ page: "cards", cardId: featured.catalogId })}>Read their file</button>
      </article>}
      {rivalry && <article className="bulletin-notice bulletin-notice--rivalry">
        <i className="bulletin-pin" aria-hidden="true" />
        <span className="bulletin-kicker">Grievance on file</span>
        <h3>{rivalry.name}</h3>
        <p><b>{byId.get(rivalry.fighters[0])?.name}</b>: “{rivalry.lines[0]}”</p>
        <p><b>{byId.get(rivalry.fighters[1])?.name}</b>: “{rivalry.lines[1]}”</p>
      </article>}
    </div>
  </section>;
}
