// Quick Start's first turn as a mini-mat drill (design study W2-22, QS-1): the I.Y.A.H. rail with the current phase lit,
// your hand, the mat a played card lands on, and your Focus. Three actions walk one turn; the briefing's ‹ › pager
// around it is the page's only step count.
import { useState } from "react";
import { drillState, DRILL_PHASES } from "./first-turn-drill-state";
import "./first-turn-drill.css";

function JabCard({ art }: { art?: string }) {
  return <span className="mini-mat-card">{art && <img src={art} alt="" loading="lazy" decoding="async" />}<b>Basic Jab</b><small>High · +1 Focus</small></span>;
}

export function FirstTurnDrill({ jabArt }: { jabArt?: string }) {
  const [taken, setTaken] = useState(0);
  const state = drillState(taken);
  return <section className="quickstart-first-turn mini-mat-drill paper-stack" aria-labelledby="first-turn-title">
    <h2 id="first-turn-title">Your first turn</h2>
    <ol className="mini-mat-phases" aria-label="Turn phases">
      {DRILL_PHASES.map((phase) => <li key={phase.name} aria-current={phase.name === state.phase ? "step" : undefined}><b aria-hidden="true">{phase.letter}</b><span>{phase.name}</span></li>)}
    </ol>
    <div className="mini-mat">
      <div className="mini-mat-table">
        <span className="mini-mat-label">The mat</span>
        <div className={`mini-mat-slot${state.jabPlayed ? " is-filled" : ""}`}>{state.jabPlayed ? <JabCard art={jabArt} /> : <span>Your strike lands here</span>}</div>
        <span className="mini-mat-focus" aria-label={`Focus ${state.focus}`}><small>Focus</small><b key={state.focus}>{state.focus}</b></span>
      </div>
      <div className="mini-mat-hand">
        <span className="mini-mat-label">Your hand</span>
        {state.jabPlayed ? <span className="mini-mat-empty">Empty</span> : <JabCard art={jabArt} />}
      </div>
    </div>
    <div role="status" className="mini-mat-say">
      {state.step ? <><span className="eyebrow">{state.step.phase}</span><p>{state.step.instruction}</p></> : <p>You’re in Ascend. In a real match, Finish turn takes you to Hide to draw a fresh hand before your opponent acts.</p>}
    </div>
    <div className="mini-mat-actions">
      {state.step ? <button type="button" className="button primary" onClick={() => setTaken(taken + 1)}>{state.step.action}</button> : <button type="button" className="button ghost" onClick={() => setTaken(0)}>Try the turn again</button>}
    </div>
  </section>;
}
