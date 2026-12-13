// The Office Pool's bracket sheet under the Bulletin's cork (app/home/bulletin-board.tsx opens it): pick a winner for
// every bout, lock the picks by playing the Quarterfinals, and watch each round's engine bouts in the shared bout reel.
// The Final is printed as a K.O. poster. The floor's pool ranks you against seeded staff picks until the cloud has rows.
// Loaded on demand (React.lazy), with the engine module behind it loaded only when a round is played or watched.
import { useEffect, useMemo, useRef, useState } from "react";
import { FIGHTER_CARDS, SECOND_PRINTING_RUNTIME_CARDS } from "../cards/card-index.ts";
import type { ArtCard } from "../cards/card-art";
import { cardMotionDisabled } from "../cards/card-motion";
import { careerStore } from "../career/career.ts";
import { BoutReelDialog } from "../mat/bout-reel-dialog";
import type { ReelFighter } from "../mat/bout-reel-stage";
import { KoPoster } from "../replay/ko-poster";
import { posterModel } from "../replay/ko-poster-model.ts";
import { matchHighlights } from "../replay/match-highlights.ts";
import packsJson from "../../content/packs.json" with { type: "json" };
import {
  bracketComplete, entrantsFor, isPerfect, MAX_POINTS, pairsOf, pickWinner, poolFor, poolPayout, poolReceiptId, poolScore,
  ROUND_NAMES, ROUND_POINTS, roundsPlayed, standings, type PoolEntry, type PoolRule, type Slot,
} from "./office-pool.ts";
import { readPoolEntry, writePoolEntry } from "./office-pool-store.ts";
import type { PoolBout } from "./office-pool-bouts.ts";
import "../replay/ko-comic.css";
import "./office-pool.css";

type Table = { tempo: boolean; locations: boolean; balancedMarket: boolean; houseRules: string[] };
const FIGHTER_BY_ID = new Map(FIGHTER_CARDS.map((card) => [card.catalogId, card]));
const CARD_NAMES = new Map(SECOND_PRINTING_RUNTIME_CARDS.map((card) => [card.catalogId, card.name]));
const cardName = (id: string) => CARD_NAMES.get(id.split("#")[0]) ?? FIGHTER_BY_ID.get(id.split("#")[0])?.name ?? id.split("#")[0];
const shortName = (id: string | null) => (id ? (FIGHTER_BY_ID.get(id)?.name ?? id).split(",")[0] : "To be decided");
const artCard = (id: string) => FIGHTER_BY_ID.get(id) as unknown as ArtCard;
const RULE = (packsJson.earnRules as Record<string, unknown>).officePool as PoolRule;
const PERFECT_MERIT = Math.max(0, RULE?.perfect?.merit ?? 0);
const loadBouts = () => import("./office-pool-bouts.ts");

export default function OfficePoolSheet({ week, roster, table, onClose }: { week: number; roster: string[]; table: Table; onClose: () => void }) {
  const pool = useMemo(() => poolFor(week, roster), [week, roster]);
  const [entry, setEntry] = useState<PoolEntry>(() => readPoolEntry(week));
  const [queue, setQueue] = useState<PoolBout[]>([]);
  // Each queued bout gets its own reel (a fresh dialog), even when the browser closed the last one on a repeated Escape.
  const [serial, setSerial] = useState(0);
  const play = (bouts: PoolBout[]) => { setSerial((count) => count + 1); setQueue(bouts); };
  const [busy, setBusy] = useState(false);
  const [final, setFinal] = useState<PoolBout | null>(null);
  const [paid, setPaid] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const champion = useRef<HTMLSpanElement>(null);
  const played = roundsPlayed(entry.results);
  const locked = played > 0;
  const done = played === ROUND_NAMES.length;
  const save = (next: PoolEntry) => { setEntry(next); writePoolEntry(next); };

  useEffect(() => { heading.current?.focus(); }, []);
  // The Final's poster: the bout is played again from its seed (the same bout), only once the Final is settled.
  useEffect(() => {
    if (!done || final) return;
    let live = true;
    void loadBouts().then(({ replayBout }) => { if (live) setFinal(replayBout(pool, entry.results, 2, 0, table)); });
    return () => { live = false; };
  }, [done, final, pool, entry.results, table]);

  const pick = (round: number, match: number, fighter: Slot) => {
    if (locked || !fighter) return;
    save({ ...entry, picks: pickWinner(entry.picks, round, match, fighter) });
  };

  const playRound = async () => {
    setBusy(true);
    const { settleRound } = await loadBouts();
    const settled = settleRound(pool, entry.results, played, table);
    const next = { ...entry, results: settled.results };
    save(next);
    setBusy(false);
    play(settled.bouts);
    if (played === ROUND_NAMES.length - 1) fileThePay(next);
  };

  // A perfect bracket pays once a week (receipt `office-pool:<week>`): the career refuses a second payment itself.
  const fileThePay = (next: PoolEntry) => {
    const rewards = poolPayout(RULE, next.picks, next.results);
    if (!rewards.length) return;
    const payroll = careerStore.grantRewards({ receiptId: poolReceiptId(pool), mode: "office-pool", rewards });
    setPaid(payroll.merit);
  };

  const watch = async (round: number, match: number) => {
    const { replayBout } = await loadBouts();
    play([replayBout(pool, entry.results, round, match, table)]);
  };

  // Once the Final's reel is left, the button that opened it is gone: focus goes to the champion instead.
  const leaveReel = (left: PoolBout[]) => {
    setQueue(left);
    if (!left.length && done) window.setTimeout(() => champion.current?.focus(), 0);
  };
  const showing = queue[0];
  const score = poolScore(entry.picks, entry.results);
  const board = standings(pool, entry.picks, entry.results);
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
      {ROUND_NAMES.map((name, round) => {
        return <div key={name} className="office-pool-round">
          <h4>{name} <span>· {ROUND_POINTS[round]} {ROUND_POINTS[round] === 1 ? "point" : "points"} each</span></h4>
          {pairsOf(entrantsFor(round, pool.field, locked ? entry.results : entry.picks)).map(([a, b], match) => {
            const result = entry.results[round][match];
            const picked = entry.picks[round][match];
            return <div key={match} className="office-pool-bout" role="group" aria-label={`${name}, bout ${match + 1}`}>
              {[a, b].map((fighter, side) => {
                const chosen = fighter !== null && picked === fighter;
                const won = result !== null && result === fighter;
                const mark = result && chosen ? (won ? "Your pick · won" : "Your pick · lost") : won ? "Won" : chosen ? "Your pick" : null;
                return <button key={side} type="button" className={`office-pool-pick${won ? " is-winner" : ""}${result && chosen && !won ? " is-miss" : ""}`} aria-pressed={chosen} disabled={!fighter || locked} onClick={() => pick(round, match, fighter)}>
                  <span className="office-pool-name">{shortName(fighter)}</span>
                  {mark && <span className="office-pool-mark">{mark}</span>}
                </button>;
              })}
              {result && <button type="button" className="office-pool-watch" onClick={() => void watch(round, match)} aria-label={`Watch ${shortName(a)} vs ${shortName(b)}`}>Watch</button>}
            </div>;
          })}
        </div>;
      })}
    </div>
    {!done && <div className="office-pool-actions">
      <button type="button" className="button primary" disabled={!bracketComplete(entry.picks) || busy} onClick={() => void playRound()}>{busy ? "The engine is playing…" : nextLabel}</button>
      {PERFECT_MERIT > 0 && <p>A perfect bracket pays {PERFECT_MERIT} Merit, once a week.</p>}
    </div>}
    <div className="office-pool-floor">
      <h4>The floor's pool</h4>
      <p className="office-pool-note">Staff entries until real agents file theirs.</p>
      <ol aria-live="polite">
        {board.map((row) => <li key={row.handle} className={row.you ? "is-you" : undefined}><span>{row.you ? <b>You</b> : row.handle}</span><b>{row.points} pts</b></li>)}
      </ol>
      <p>Your score: <b>{score} of {MAX_POINTS}</b>{done && isPerfect(entry.picks, entry.results) ? " — a perfect bracket." : ""}{paid !== null && paid > 0 ? ` Filed: ${paid} Merit.` : ""}</p>
    </div>
    {done && <div className="office-pool-final">
      <span ref={champion} tabIndex={-1} className="office-pool-stamp">Champion: {shortName(entry.results[2][0])}</span>
      {final && <FinalPoster bout={final} />}
    </div>}
    {showing && <BoutReelDialog key={`${serial}-${queue.length}`} beats={showing.beats} start={showing.start} place="Office Pool" cardName={cardName}
      fighters={[0, 1].map((side) => ({ card: artCard(showing.ids[side]), name: shortName(showing.ids[side]), maxHp: showing.maxHp[side] })) as [ReelFighter, ReelFighter]}
      eyebrow={`Office Pool · ${shortName(showing.ids[0])} vs ${shortName(showing.ids[1])}`} stamp={`${shortName(showing.winner)} wins`}
      finishLabel={queue.length > 1 ? "Next bout" : "Back to the bracket"}
      onClose={() => leaveReel(queue.slice(1))} onDismiss={() => leaveReel([])} />}
  </section>;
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
