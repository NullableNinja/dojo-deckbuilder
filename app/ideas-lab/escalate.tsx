// Idea 5, Escalate to HR (dev only): a real bout stepped round by round. Either side may stamp an escalation memo to
// double the stakes; the other side signs it (play on at double) or takes the meeting offline (settles now at the old
// stake). Only the side that did not escalate last may escalate next. The opponent's answer is a plain HP-lead rule.
import { useMemo, useState } from "react";
import { roundByRound, shortName } from "./engine-bouts.ts";
import { Versus } from "./parts.tsx";

const FIGHTERS: [string, string] = ["DDB-CHR-CORE-014", "DDB-CHR-CORE-009"];
const SEED = 31;
const BASE = 10;

type Settled = { by: "ko" | "fold"; winner: 0 | 1; stake: number; round: number };

export default function Escalate() {
  const { bout, rounds } = useMemo(() => roundByRound({ seed: SEED, fighters: FIGHTERS }), []);
  const [at, setAt] = useState(0);
  const [stake, setStake] = useState(1);
  const [holder, setHolder] = useState<0 | 1 | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [offer, setOffer] = useState<number | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const snapshot = rounds[at];
  const maxHp = bout.seats.map((seat) => seat.maxHp);
  const lead = snapshot.hp[0] - snapshot.hp[1];

  const next = () => {
    const after = at + 1;
    if (after >= rounds.length - 1 || rounds[after].hp.some((hp) => hp <= 0)) {
      setAt(rounds.length - 1);
      setSettled({ by: "ko", winner: bout.winner === 0 ? 0 : 1, stake, round: bout.rounds });
      return;
    }
    setAt(after);
    const theirLead = rounds[after].hp[1] - rounds[after].hp[0];
    // The opponent escalates when it leads by 6 or more and the memo is not already theirs.
    if (theirLead >= 6 && holder !== 1 && stake < 8) setOffer(stake * 2);
  };
  const escalate = () => {
    const doubled = stake * 2;
    // The opponent signs if it is not losing by 8 or more; otherwise it takes the meeting offline.
    if (lead >= 8) { setSettled({ by: "fold", winner: 0, stake, round: snapshot.round }); setNotes([...notes, `Round ${snapshot.round}: you escalated to ×${doubled}; they took it offline.`]); return; }
    setStake(doubled); setHolder(0); setNotes([...notes, `Round ${snapshot.round}: you escalated to ×${doubled}; they signed.`]);
  };
  const answer = (sign: boolean) => {
    if (!offer) return;
    if (sign) { setStake(offer); setHolder(1); setNotes([...notes, `Round ${snapshot.round}: they escalated to ×${offer}; you signed.`]); } else { setSettled({ by: "fold", winner: 1, stake, round: snapshot.round }); setNotes([...notes, `Round ${snapshot.round}: they escalated; you took it offline at ×${stake}.`]); }
    setOffer(null);
  };

  return <>
    <section className="il-sheet il-sheet--clip" aria-labelledby="es-title">
      <span className="il-tape" aria-hidden="true" />
      <h2 id="es-title">End of round {snapshot.round}</h2>
      <Versus left={{ name: shortName(FIGHTERS[0]), hp: Math.max(0, snapshot.hp[0]), maxHp: maxHp[0] }} right={{ name: shortName(FIGHTERS[1]), hp: Math.max(0, snapshot.hp[1]), maxHp: maxHp[1] }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
        <span><span className="il-small il-muted">On the table</span><br /><b style={{ font: "400 34px/1 var(--pf-display)" }}>×{stake}</b> <span className="il-small">({BASE * stake} Merit)</span></span>
        <span className={`il-stamp ${holder === null ? "" : holder === 0 ? "il-stamp--brass" : "il-stamp--ember"}`}>{holder === null ? "No memo yet" : holder === 0 ? "Your memo" : "Their memo"}</span>
      </div>
      {!settled && !offer && <div className="il-actions">
        <button type="button" className="il-btn il-btn--primary" disabled={holder === 0} onClick={escalate}>Escalate to ×{stake * 2}</button>
        <button type="button" className="il-btn" onClick={next}>Fight the next round</button>
      </div>}
      {!settled && holder === 0 && !offer && <p className="il-small il-muted">The memo is yours: only they can escalate next.</p>}
      {offer && !settled && <div className="il-sheet il-sheet--manila" role="group" aria-labelledby="es-offer" style={{ marginTop: 12 }}>
        <h3 id="es-offer" data-focus tabIndex={-1}>They escalated to ×{offer}</h3>
        <p className="il-small">Sign and play on for {BASE * offer} Merit, or take the meeting offline and give them {BASE * stake} now.</p>
        <div className="il-actions"><button type="button" className="il-btn il-btn--primary" onClick={() => answer(true)}>Sign it</button><button type="button" className="il-btn" onClick={() => answer(false)}>Take it offline</button></div>
      </div>}
    </section>
    {settled && <section className="il-sheet il-sheet--manila" aria-labelledby="es-end">
      <h2 id="es-end">{settled.winner === 0 ? "You collect" : "You pay"} {BASE * settled.stake} Merit</h2>
      <p className="il-small">{settled.by === "ko" ? `K.O. in round ${settled.round} at ×${settled.stake}.` : `Settled offline in round ${settled.round} at ×${settled.stake}.`} {settled.by === "fold" ? `Played out, the bout ended ${bout.winner === 0 ? "in your favour" : "against you"} in round ${bout.rounds}.` : ""}</p>
      <div className="il-actions"><button type="button" className="il-btn" onClick={() => { setAt(0); setStake(1); setHolder(null); setSettled(null); setOffer(null); setNotes([]); }}>Replay the bout</button></div>
    </section>}
    <section className="il-sheet" aria-labelledby="es-log">
      <h3 id="es-log">This round</h3>
      <ol className="il-log">{snapshot.log.map((line, index) => <li key={index}>{line}</li>)}</ol>
      {notes.length > 0 && <><h3 style={{ marginTop: 10 }}>Memos</h3><ol className="il-log">{notes.map((line, index) => <li key={index}>{line}</li>)}</ol></>}
    </section>
  </>;
}
