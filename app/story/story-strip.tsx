// The run strip (framework S4/S11, SM2-041): chapter, lap, HP, level and XP, Receipts and tokens, the board goal and the
// gate, always visible on the board. Every number is the engine's describe().strip; nothing is computed here but a bar.
import { useId, useState, type CSSProperties } from "react";
import { useFirstVisit } from "../ui/first-visit";
import { navigate } from "../shell/routing";
import "./story-board-phone.css";

type Strip = { hp: number; maxHp: number; xp: number; level: number; nextLevelAt: number | null; receipts: number; lap: number; lapsMax: number; tokens: Record<string, number>; pocket: number[]; ious: { label: string; dueAt: string }[]; curses: string[] };

export function SagaStrip({ chapterLabel, strip, objective, gate, loan, onMenu }: {
  chapterLabel: string;
  strip: Strip;
  objective: { label: string; status: string | null; done: boolean; failed: boolean } | null;
  gate: { open: boolean; text: string };
  /** The protagonist's name when Story lends them (framework §1.10, SM2-216). */
  loan: string | null;
  onMenu?: () => void;
}) {
  const xpShare = strip.nextLevelAt ? Math.max(0, Math.min(1, strip.xp / strip.nextLevelAt)) : 1;
  const hpShare = Math.max(0, Math.min(1, strip.hp / Math.max(1, strip.maxHp)));
  // The first board a player sees says what its counters are, once (new-player pass: nobody knew what Receipts buy).
  const [firstBoard, gotIt] = useFirstVisit("story-board-counters");
  // On a phone held upright the goal and the gate fold behind one chip, so the map has the room (mobile app-feel #1;
  // story-board-phone.css): the chip says where they stand, a tap opens the full lines. Elsewhere they are always open.
  const [goalOpen, setGoalOpen] = useState(false);
  const goalId = useId();
  const goalChip = [objective && `Bonus ${objective.status ?? ""}`.trim(), gate.open ? "Gate open" : "Gate closed"].filter(Boolean).join(" · ");
  return <header className={`saga-strip${goalOpen ? " is-goal-open" : ""}`} aria-label="Run">
    <div className="saga-strip-top">
      <p className="saga-strip-title"><b>{chapterLabel}</b><span>Lap {strip.lap}/{strip.lapsMax}</span></p>
      {loan && <span className="saga-loan">Story loan<span className="sr-only">: {loan}</span></span>}
      <button type="button" className={`saga-goal-chip${gate.open ? " is-open" : ""}${objective?.done ? " is-done" : ""}`} aria-expanded={goalOpen} aria-controls={goalId} onClick={() => setGoalOpen((open) => !open)}>
        <span>{goalChip}</span><span className="saga-goal-chip__more" aria-hidden="true">{goalOpen ? "▴" : "▾"}</span>
      </button>
      {onMenu && <button type="button" className="saga-icon-button" onClick={onMenu} aria-label="Chapter menu and map legend"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>}
    </div>
    <dl className="saga-strip-facts">
      <div className={`is-hp${hpShare <= 0.35 ? " is-low" : ""}`} style={{ "--share": hpShare } as CSSProperties}><dt>HP</dt><dd>{strip.hp}<small>/{strip.maxHp}</small></dd></div>
      <div className="is-level" style={{ "--share": xpShare } as CSSProperties}><dt>Tier</dt><dd>{strip.level}<small>{strip.nextLevelAt ? ` · ${strip.xp}/${strip.nextLevelAt} XP` : " · max"}</small></dd></div>
      <div><dt>Receipts</dt><dd>{strip.receipts}</dd></div>
      <div><dt>Rerolls</dt><dd>{strip.tokens.reroll ?? 0}</dd></div>
      <div><dt>Nudges</dt><dd>{strip.tokens.nudge ?? 0}</dd></div>
    </dl>
    {firstBoard && <p className="saga-first-note">
      <span className="saga-first-long">Receipts are this case's money: spend them at the Bake Sale. A Reroll throws both dice again; a Nudge moves the die you keep one up or down. Tap any space to see what it does.</span>
      {/* A short landscape phone has no room above the dice for the full note: one line, and the Manual one tap away. */}
      <span className="saga-first-short">What are Receipts, Rerolls and Nudges?</span>
      <span className="saga-first-actions"><button type="button" className="saga-ghost" onClick={gotIt}>Got it</button><button type="button" className="saga-ghost" onClick={() => navigate({ page: "manual", tab: "mat", entry: "receipts" })}><span className="saga-first-long">Field Manual</span><span className="saga-first-short">More</span></button></span>
    </p>}
    <p id={goalId} className={`saga-goal${gate.open ? " is-open" : ""}`}>
      <span className="saga-goal-lap"><b>Lap</b> {strip.lap}/{strip.lapsMax}</span>
      {objective && <span className={objective.done ? "is-done" : objective.failed ? "is-missed" : undefined}><b>Board bonus</b> {objective.label} · {objective.status}</span>}
      <span><b>Gate</b> {gate.text}</span>
    </p>
    {(strip.ious.length > 0 || strip.curses.length > 0) && <p className="saga-slips">
      {strip.ious.map((iou, index) => <span key={`iou-${index}`} className="saga-slip">IOU: {iou.label}</span>)}
      {strip.curses.map((curse) => <span key={curse} className="saga-slip is-curse">{curse}</span>)}
    </p>}
  </header>;
}
