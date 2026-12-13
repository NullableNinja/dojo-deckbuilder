// The run strip (framework S4/S11, SM2-041): chapter, lap, HP, level and XP, Receipts and tokens, the board goal and the
// gate, always visible on the board. Every number is the engine's describe().strip; nothing is computed here but a bar.
import type { CSSProperties } from "react";

type Strip = { hp: number; maxHp: number; xp: number; level: number; nextLevelAt: number | null; receipts: number; lap: number; lapsMax: number; tokens: Record<string, number>; pocket: number[]; ious: { label: string; dueAt: string }[]; curses: string[] };

export function SagaStrip({ chapterLabel, strip, objective, gate, loan, onMenu }: {
  chapterLabel: string;
  strip: Strip;
  objective: { label: string; progress: number; count: number; done: boolean } | null;
  gate: { open: boolean; text: string };
  /** The protagonist's name when Story lends them (framework §1.10, SM2-216). */
  loan: string | null;
  onMenu?: () => void;
}) {
  const xpShare = strip.nextLevelAt ? Math.max(0, Math.min(1, strip.xp / strip.nextLevelAt)) : 1;
  const hpShare = Math.max(0, Math.min(1, strip.hp / Math.max(1, strip.maxHp)));
  return <header className="saga-strip" aria-label="Run">
    <div className="saga-strip-top">
      <p className="saga-strip-title"><b>{chapterLabel}</b><span>Lap {strip.lap}/{strip.lapsMax}</span></p>
      {loan && <span className="saga-loan" title={`Story lends you ${loan} for this arc; it does not join your collection.`}>Story loan</span>}
      {onMenu && <button type="button" className="saga-icon-button" onClick={onMenu} aria-label="Chapter menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>}
    </div>
    <dl className="saga-strip-facts">
      <div className={`is-hp${hpShare <= 0.35 ? " is-low" : ""}`} style={{ "--share": hpShare } as CSSProperties}><dt>HP</dt><dd>{strip.hp}<small>/{strip.maxHp}</small></dd></div>
      <div className="is-level" style={{ "--share": xpShare } as CSSProperties}><dt>Level</dt><dd>{strip.level}<small>{strip.nextLevelAt ? ` · ${strip.xp}/${strip.nextLevelAt} XP` : " · max"}</small></dd></div>
      <div><dt>Receipts</dt><dd>{strip.receipts}</dd></div>
      <div><dt>Rerolls</dt><dd>{strip.tokens.reroll ?? 0}</dd></div>
      <div><dt>Nudges</dt><dd>{strip.tokens.nudge ?? 0}</dd></div>
    </dl>
    <p className={`saga-goal${gate.open ? " is-open" : ""}`}>
      {objective && <span className={objective.done ? "is-done" : undefined}><b>Board bonus</b> {objective.label} {objective.progress}/{objective.count}</span>}
      <span><b>Gate</b> {gate.text}</span>
    </p>
    {(strip.ious.length > 0 || strip.curses.length > 0) && <p className="saga-slips">
      {strip.ious.map((iou, index) => <span key={`iou-${index}`} className="saga-slip">IOU: {iou.label}</span>)}
      {strip.curses.map((curse) => <span key={curse} className="saga-slip is-curse">{curse}</span>)}
    </p>}
  </header>;
}
