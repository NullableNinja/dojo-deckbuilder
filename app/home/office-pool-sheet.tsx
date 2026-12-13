// The Office Pool's bracket sheet under the Bulletin's cork (app/home/bulletin-board.tsx opens it): pick a winner for
// every bout, lock the picks by playing the Quarterfinals, and watch each round's engine bouts in the shared bout reel.
// The Final is printed as a K.O. poster. The floor's pool ranks you against seeded staff picks until the cloud has rows.
// Loaded on demand (React.lazy), with the engine module behind it loaded only when a round is played or watched.
// The perfect-bracket prize is filed through the reward door for idea pay (careerStore.fileIdeaPay, rule "office-pool",
// receipt office-pool:<week>) when the Final settles a perfect bracket. The rule is off until the owner switches it on.
import { useEffect, useMemo, useRef, useState } from "react";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index.ts";
import type { ArtCard } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelFighter } from "../mat/bout-reel-stage";
import { KoPoster } from "../replay/ko-poster";
import { posterModel } from "../replay/ko-poster-model.ts";
import { matchHighlights } from "../replay/match-highlights.ts";
import {
  bracketComplete, entrantsFor, isOut, isPerfect, MAX_POINTS, pairsOf, filePoolPrize, pickWinner, poolFor, poolScore,
  ROUND_NAMES, ROUND_POINTS, roundsPlayed, standings, type PoolEntry, type PoolWeek,
} from "./office-pool.ts";
import { readPoolEntry, writePoolEntry } from "./office-pool-store.ts";
import { careerStore } from "../career/career.ts";
import type { PoolBout } from "./office-pool-bouts.ts";
import "../replay/ko-comic.css";
import "./office-pool.css";

type Table = { tempo: boolean; locations: boolean; balancedMarket: boolean; houseRules: string[] };
const FIGHTER_BY_ID = new Map(FIGHTER_CARDS.map((card) => [card.catalogId, card]));
const CARD_NAMES = new Map(SECOND_PRINTING_RUNTIME_CARDS.map((card) => [card.catalogId, card.name]));
const cardName = (id: string) => CARD_NAMES.get(id.split("#")[0]) ?? FIGHTER_BY_ID.get(id.split("#")[0])?.name ?? id.split("#")[0];
const shortName = (id: string | null) => (id ? (FIGHTER_BY_ID.get(id)?.name ?? id).split(",")[0] : "To be decided");
const artCard = (id: string) => FIGHTER_BY_ID.get(id) as unknown as ArtCard;
const loadBouts = () => import("./office-pool-bouts.ts");

export default function OfficePoolSheet({ week, roster, table, onClose }: { week: number; roster: string[]; table: Table; onClose: () => void }) {
  const pool = useMemo(() => poolFor(week, roster), [week, roster]);
  const [entry, setEntry] = useState<PoolEntry>(() => readPoolEntry(week));
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const champion = useRef<HTMLSpanElement>(null);
  const played = roundsPlayed(entry.results);
  const locked = played > 0;
  const done = played === ROUND_NAMES.length;
  const reels = usePoolReels(() => { if (done) champion.current?.focus(); });
  const final = useFinalBout(done, pool, entry, table);
  const save = (next: PoolEntry) => { setEntry(next); writePoolEntry(next); };
  useEffect(() => { heading.current?.focus(); }, []);

  const pick = (round: number, match: number, fighter: string) => { if (!locked) save({ ...entry, picks: pickWinner(entry.picks, round, match, fighter) }); };
  const playRound = async () => {
    setBusy(true);
    const { settleRound } = await loadBouts();
    const settled = settleRound(pool, entry.results, played, table);
    const next = { ...entry, results: settled.results };
    save(next);
    filePoolPrize(careerStore, pool, next);
    setBusy(false);
    reels.play(settled.bouts);
  };
  const watch = async (round: number, match: number) => {
    const { replayBout } = await loadBouts();
    reels.play([replayBout(pool, entry.results, round, match, table)]);
  };
  const nextLabel = !bracketComplete(entry.picks) ? "Pick every bout first" : locked ? `Play the ${ROUND_NAMES[played]}` : "Lock my picks and play the Quarterfinals";

  return <section className="office-pool" aria-labelledby="office-pool-title">
    <header className="office-pool-head">
      <div>
        <span className="office-pool-kicker">Office Pool · this week's bracket</span>
        <h3 id="office-pool-title" ref={heading} tabIndex={-1}>Eight fighters, seven bouts</h3>
        <p>{locked ? "Your picks are locked. The engine settles each round; watch every bout in the reel." : `Pick who wins each bout. Later rounds fill in from your picks. ${MAX_POINTS} points for a perfect bracket.`}</p>
      </div>
      <button type="button" className="button ghost office-pool-close" onClick={onClose}>Close the pool</button>
    </header>
    <div className="office-pool-rounds">
      {ROUND_NAMES.map((name, round) => <PoolRound key={name} round={round} field={pool.field} entry={entry} locked={locked} frozen={busy} onPick={pick} onWatch={(match) => void watch(round, match)} />)}
    </div>
    {!done && <div className="office-pool-actions">
      <button type="button" className="button primary" disabled={!bracketComplete(entry.picks) || busy} onClick={() => void playRound()}>{busy ? "The engine is playing…" : nextLabel}</button>
    </div>}
    <FloorPool board={standings(pool, entry.picks, entry.results)} score={poolScore(entry.picks, entry.results)} perfect={done && isPerfect(entry.picks, entry.results)} />
    {done && <div className="office-pool-final">
      <span ref={champion} tabIndex={-1} className="office-pool-stamp">Champion: {shortName(entry.results[2][0])}</span>
      {final && <FinalPoster bout={final} />}
    </div>}
    {reels.showing && <PoolReel key={reels.key} bout={reels.showing} more={reels.left > 1} onNext={reels.next} onLeave={reels.leave} />}
  </section>;
}

/**
 * The reels to watch, one after another. Each bout gets its own reel (a fresh dialog), even when the browser closed the
 * last one on a repeated Escape. `onDone`: the queue ran out (the Final's button is gone by then, so focus moves on).
 */
function usePoolReels(onDone: () => void) {
  const [queue, setQueue] = useState<PoolBout[]>([]);
  const [serial, setSerial] = useState(0);
  const leaveWith = (left: PoolBout[]) => { setQueue(left); if (!left.length) window.setTimeout(onDone, 0); };
  return {
    showing: queue[0] as PoolBout | undefined, left: queue.length, key: `${serial}-${queue.length}`,
    play: (bouts: PoolBout[]) => { setSerial((count) => count + 1); setQueue(bouts); },
    next: () => leaveWith(queue.slice(1)),
    leave: () => leaveWith([]),
  };
}

/** The Final's bout for the poster: played again from its seed (the same bout) once the Final is settled. */
function useFinalBout(done: boolean, pool: PoolWeek, entry: PoolEntry, table: Table) {
  const [final, setFinal] = useState<PoolBout | null>(null);
  useEffect(() => {
    if (!done || final) return;
    let live = true;
    void loadBouts().then(({ replayBout }) => { if (live) setFinal(replayBout(pool, entry.results, 2, 0, table)); });
    return () => { live = false; };
  }, [done, final, pool, entry.results, table]);
  return final;
}

/**
 * One round's bouts: two pick buttons each (aria-pressed), the result marks once settled, and Watch. `frozen`: a round
 * is being played, so the bracket being submitted cannot change. A locked pick that is not in the matchup on screen is
 * still shown, struck through once that fighter is out.
 */
function PoolRound({ round, field, entry, locked, frozen, onPick, onWatch }: { round: number; field: string[]; entry: PoolEntry; locked: boolean; frozen: boolean; onPick: (round: number, match: number, fighter: string) => void; onWatch: (match: number) => void }) {
  const name = ROUND_NAMES[round];
  return <div className="office-pool-round">
    <h4>{name} <span>· {ROUND_POINTS[round]} {ROUND_POINTS[round] === 1 ? "point" : "points"} each</span></h4>
    {pairsOf(entrantsFor(round, field, locked ? entry.results : entry.picks)).map(([a, b], match) => {
      const result = entry.results[round][match];
      const picked = entry.picks[round][match];
      return <div key={match} className="office-pool-bout" role="group" aria-label={`${name}, bout ${match + 1}`}>
        {[a, b].map((fighter, side) => {
          const chosen = fighter !== null && picked === fighter;
          const won = result !== null && result === fighter;
          const mark = result && chosen ? (won ? "Your pick · won" : "Your pick · lost") : won ? "Won" : chosen ? "Your pick" : null;
          return <button key={side} type="button" className={`office-pool-pick${won ? " is-winner" : ""}${result && chosen && !won ? " is-miss" : ""}`} aria-pressed={chosen} disabled={!fighter || locked || frozen} onClick={() => fighter && onPick(round, match, fighter)}>
            <span className="office-pool-name">{shortName(fighter)}</span>
            {mark && <span className="office-pool-mark">{mark}</span>}
          </button>;
        })}
        {picked && locked && ![a, b].includes(picked) && <p className="office-pool-standing-pick">Your pick: <span className={isOut(field, entry.results, picked) ? "is-out" : undefined}>{shortName(picked)}</span>{isOut(field, entry.results, picked) ? " · knocked out earlier" : ""}</p>}
        {result && <button type="button" className="office-pool-watch" onClick={() => onWatch(match)} aria-label={`Watch ${shortName(a)} vs ${shortName(b)}`}>Watch</button>}
      </div>;
    })}
  </div>;
}

/** The floor's pool: you and the staff entries, best first, and your score. */
function FloorPool({ board, score, perfect }: { board: ReturnType<typeof standings>; score: number; perfect: boolean }) {
  return <div className="office-pool-floor">
    <h4>The floor's pool</h4>
    <p className="office-pool-note">Staff entries until real agents file theirs.</p>
    <ol aria-live="polite">
      {board.map((row) => <li key={row.handle} className={row.you ? "is-you" : undefined}><span>{row.you ? <b>You</b> : row.handle}</span><b>{row.points} pts</b></li>)}
    </ol>
    <p>Your score: <b>{score} of {MAX_POINTS}</b>{perfect ? " — a perfect bracket." : ""}</p>
  </div>;
}

/** One bout in the shared bout reel: a watch-it-back reel, so it can be left at any moment. */
function PoolReel({ bout, more, onNext, onLeave }: { bout: PoolBout; more: boolean; onNext: () => void; onLeave: () => void }) {
  const fighters = [0, 1].map((side) => ({ card: artCard(bout.ids[side]), name: shortName(bout.ids[side]), maxHp: bout.maxHp[side] })) as [ReelFighter, ReelFighter];
  return <BoutReelDialog beats={bout.beats} start={bout.start} place="Office Pool" cardName={cardName} fighters={fighters}
    eyebrow={`Office Pool · ${fighters[0].name} vs ${fighters[1].name}`} stamp={`${shortName(bout.winner)} wins`}
    finishLabel={more ? "Next bout" : "Back to the bracket"} onClose={onNext} onDismiss={onLeave} />;
}

/** The Final as a K.O. poster: the winner standing over the loser, nobody at the table is "you". */
function FinalPoster({ bout }: { bout: PoolBout }) {
  const fighters = [0, 1].map((side) => ({ name: FIGHTER_BY_ID.get(bout.ids[side])?.name ?? bout.ids[side], short: shortName(bout.ids[side]), maxHp: bout.maxHp[side] })) as [{ name: string; short: string; maxHp: number }, { name: string; short: string; maxHp: number }];
  const [still] = useState(() => cardMotionDisabled());
  const model = useMemo(() => {
    const hl = matchHighlights({ beats: bout.beats, start: bout.start, fighters, cardName }, null);
    return hl && posterModel({ hl, fighters, you: null, mode: "Office Pool", place: "The Final", cardName, quote: null });
  }, [bout]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!model) return null;
  return <div className="office-pool-poster"><KoPoster model={model} fighters={[artCard(bout.ids[0]), artCard(bout.ids[1])]} backdrop={null} still={still} /></div>;
}
