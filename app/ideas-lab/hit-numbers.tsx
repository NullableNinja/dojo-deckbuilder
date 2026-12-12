// Idea 3, Hit Your Numbers (dev only): a real bout's damage, counted against a quota every quarter (two rounds). Between
// quarters you pick one Perk; Perks are scoring data that re-count the engine's own attack events, never rules.
import { useMemo, useState } from "react";
import type { EngineEvent } from "../engine-session.ts";
import { playBout, shortName } from "./engine-bouts.ts";

const FIGHTERS: [string, string] = ["DDB-CHR-CORE-016", "DDB-CHR-CORE-031"];
const SEED = 21;
const QUOTAS = [3, 6, 9];
const ROUNDS_PER_QUARTER = 2;

type Hit = { round: number; damage: number; zone: string; attack: number; blocked: boolean };
type Perk = { id: string; name: string; memo: string; score: (hit: Hit, index: number, hits: Hit[]) => number };

const PERKS: Perk[] = [
  { id: "low", name: "Low Expectations", memo: "Low-zone hits count double.", score: (hit) => (hit.zone === "Low" ? hit.damage : 0) },
  { id: "paper", name: "Paper Trail", memo: "Every blocked hit still files 1.", score: (hit) => (hit.blocked ? 1 : 0) },
  { id: "close", name: "Close of Business", memo: "The last hit of each round counts +2.", score: (hit, index, hits) => (hits[index + 1]?.round !== hit.round ? 2 : 0) },
  { id: "bulk", name: "Bulk Rate", memo: "Hits of 3 or more count +50%.", score: (hit) => (hit.damage >= 3 ? Math.floor(hit.damage / 2) : 0) },
  { id: "overhead", name: "Overhead", memo: "Every swing files 1, hit or not.", score: () => 1 },
];

const hitsOf = (events: EngineEvent[]): Hit[] => events.filter((event) => event.type === "attack" && Number(event.attacker) === 0)
  .map((event) => ({ round: Number(event.round) || 1, damage: Number(event.damage) || 0, zone: String(event.zone ?? ""), attack: Number(event.attack) || 0, blocked: Boolean(event.defense) && Number(event.damage) === 0 }));

function quarterScore(hits: Hit[], quarter: number, perks: Perk[]) {
  const mine = hits.filter((hit) => Math.ceil(hit.round / ROUNDS_PER_QUARTER) === quarter + 1);
  const base = mine.reduce((sum, hit) => sum + hit.damage, 0);
  const lines = perks.map((perk) => ({ perk, extra: mine.reduce((sum, hit, index) => sum + perk.score(hit, index, mine), 0) }));
  return { base, lines, total: base + lines.reduce((sum, line) => sum + line.extra, 0), hits: mine.length };
}

export default function HitNumbers() {
  const bout = useMemo(() => playBout({ seed: SEED, fighters: FIGHTERS }), []);
  const hits = useMemo(() => hitsOf(bout.events), [bout]);
  const quarters = Math.min(QUOTAS.length, Math.ceil(bout.rounds / ROUNDS_PER_QUARTER));
  const [perks, setPerks] = useState<Perk[]>([]);
  const [shown, setShown] = useState(1);
  const offer = useMemo(() => PERKS.filter((perk) => !perks.includes(perk)).slice((shown - 1) % 2, ((shown - 1) % 2) + 3), [perks, shown]);
  const results = Array.from({ length: shown }, (_, quarter) => quarterScore(hits, quarter, perks.slice(0, quarter)));
  const failed = results.findIndex((result, quarter) => result.total < QUOTAS[quarter]);
  const choosing = failed < 0 && shown < quarters && perks.length < shown;
  const done = failed >= 0 || (shown >= quarters && !choosing);

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="hn-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="hn-title">Q{shown} targets</h2>
      <p className="il-small">{shortName(FIGHTERS[0])} vs {shortName(FIGHTERS[1])}. Hit each quarter's damage quota or get restructured. A quarter is two rounds.</p>
      <ol className="il-rows">
        {results.map((result, quarter) => <li key={quarter} style={{ flexWrap: "wrap" }}>
          <span><b>Q{quarter + 1}</b> · quota {QUOTAS[quarter]}<br /><span className="il-small il-muted">{result.hits} swings · {result.base} damage{result.lines.filter((line) => line.extra).map((line) => ` · ${line.perk.name} +${line.extra}`).join("")}</span></span>
          <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><b style={{ fontSize: 22 }}>{result.total}</b>{result.total >= QUOTAS[quarter] ? <span className="il-stamp il-stamp--brass">Met</span> : <span className="il-stamp il-stamp--danger">Missed</span>}</span>
          <span className={`il-meter ${result.total >= QUOTAS[quarter] ? "il-meter--brass" : "il-meter--ember"}`} style={{ flex: "1 1 100%" }}><span style={{ width: `${Math.min(100, (result.total / QUOTAS[quarter]) * 100)}%` }} /></span>
        </li>)}
      </ol>
    </section>
    {choosing && <section className="il-sheet" aria-labelledby="hn-perk">
      <h2 id="hn-perk">Pick a Perk for Q{shown + 1}</h2>
      <p className="il-small il-muted">Perks stack and change how the next quarters are counted.</p>
      <div className="il-choices">
        {offer.map((perk) => <button key={perk.id} type="button" className="il-choice" onClick={() => { setPerks([...perks, perk]); setShown(shown + 1); }}>
          <span className="il-choice-name">{perk.name}</span><span className="il-choice-meta">{perk.memo}</span>
        </button>)}
      </div>
    </section>}
    {done && <section className="il-sheet il-sheet--manila" aria-labelledby="hn-end">
      <h2 id="hn-end">{failed >= 0 ? `Restructured in Q${failed + 1}` : bout.winner === 0 ? "Books closed early: K.O." : "All targets met"}</h2>
      <p className="il-small">Perks this shift: {perks.map((perk) => perk.name).join(", ") || "none"}. Bout result: {bout.winner === 0 ? "win" : "loss"} in round {bout.rounds}.</p>
      <div className="il-actions"><button type="button" className="il-btn" onClick={() => { setPerks([]); setShown(1); }}>Run the shift again</button></div>
    </section>}
    <p className="il-small il-muted">The bout is fixed here so you can see Perks re-count it. In the mode you would pick a Perk first and then play the quarter on the mat.</p>
  </>;
}
