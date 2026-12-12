// Idea 9, Department Rivalry (dev only): a two-week rivalry between two departments. Pick a side; every bout you file
// adds to its total (a K.O. is 10, plus 1 per damage dealt). Your contributions come from real seeded engine bouts;
// the rest of the floor's totals are simulated. No power reward: the winning side gets a stamp for the ID card.
import { useMemo, useState } from "react";
import { FIGHTERS, pickSome, playBout, shortName, totalDamage } from "./engine-bouts.ts";

const SIDES = [
  { id: "ap", name: "Accounts Payable", motto: "We always settle." },
  { id: "legal", name: "Legal", motto: "Objection sustained." },
] as const;
const YOU = "DDB-CHR-CORE-005";
const SEED = 8800;
const DAY = 9;
const START = { ap: 14_220, legal: 14_975 };

export default function Rivalry() {
  const [side, setSide] = useState<"ap" | "legal" | null>(null);
  const [filed, setFiled] = useState<{ opponent: string; ko: boolean; damage: number; points: number }[]>([]);
  const opponents = useMemo(() => pickSome(FIGHTERS.filter((card) => card.catalogId !== YOU), 5, SEED), []);
  const mine = filed.reduce((sum, entry) => sum + entry.points, 0);
  const totals = { ap: START.ap + (side === "ap" ? mine : 0) + filed.length * 37, legal: START.legal + (side === "legal" ? mine : 0) + filed.length * 41 };
  const share = totals.ap / (totals.ap + totals.legal);

  const fileBout = () => {
    const opponent = opponents[filed.length % opponents.length].catalogId;
    const bout = playBout({ seed: SEED + filed.length, fighters: [YOU, opponent] });
    const ko = bout.winner === 0;
    const damage = totalDamage(bout, 0);
    setFiled([...filed, { opponent, ko, damage, points: (ko ? 10 : 0) + damage }]);
  };

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="rv-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="rv-title">Department Rivalry · day {DAY} of 14</h2>
      <div role="meter" aria-label="Rivalry totals" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={`Accounts Payable ${totals.ap}, Legal ${totals.legal}`}>
        <div style={{ display: "flex", justifyContent: "space-between", font: "700 13px/1.2 var(--pf-label)" }}><span>AP {totals.ap.toLocaleString()}{side === "ap" ? " (you)" : ""}</span><span>Legal {totals.legal.toLocaleString()}{side === "legal" ? " (you)" : ""}</span></div>
        <div className="rv-tug" data-you={side ?? undefined}><span style={{ width: `${share * 100}%` }} /><i aria-hidden="true" style={{ left: `${share * 100}%` }} /></div>
      </div>
      {!side ? <>
        <p className="il-small" style={{ marginTop: 10 }}>Pick a side for the fortnight. You cannot switch until the next rivalry.</p>
        <div className="il-choices" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {SIDES.map((entry) => <button key={entry.id} type="button" className="il-choice" onClick={() => setSide(entry.id)} style={{ minHeight: 72 }}><span className="il-choice-name">{entry.name}</span><span className="il-choice-meta">"{entry.motto}"</span></button>)}
        </div>
      </> : <>
        <p className="il-small" style={{ marginTop: 10 }}>You're with <b>{SIDES.find((entry) => entry.id === side)!.name}</b>. Every bout you file counts: a K.O. is 10, plus 1 per damage dealt.</p>
        <div className="il-actions"><button type="button" className="il-btn il-btn--primary il-btn--wide" onClick={fileBout}>Play and file a bout</button></div>
      </>}
    </section>
    {filed.length > 0 && <section className="il-sheet" aria-labelledby="rv-mine">
      <h3 id="rv-mine">Your contribution · {mine} points</h3>
      <ol className="il-rows" aria-live="polite">
        {filed.map((entry, index) => <li key={index}><span>{shortName(YOU)} vs {shortName(entry.opponent)}<br /><span className="il-small il-muted">{entry.ko ? "K.O. 10" : "No K.O."} · damage {entry.damage}</span></span><b>+{entry.points}</b></li>)}
      </ol>
    </section>}
    <p className="il-small il-muted">At the end the winning side's members get a department stamp for the ID card; both sides get the Bulletin's story of how it went.</p>
  </>;
}
