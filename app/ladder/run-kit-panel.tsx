// The run kit panel, shared by the Corporate Ladder (app/ladder/ladder-page.tsx) and Story Mode (app/story-run-panel.tsx):
// the fighter carrying the run and the agent playing it (avatar, name, board token), HP, the reroll and the Spare Uniform, then whatever the run has picked up (Focus,
// the Locker, cards added and shredded). Each mode adds its own rows (`rows`, after the Spare Uniform) and anything
// below the list (`children`). Presentation only: it reads the kit (app/ladder/run-kit.ts).
import type { ReactNode } from "react";
import { AgentBadge } from "../story/board-token";
import { cardName, type RunKit } from "./run-kit";
import "./run-kit.css";

type KitRow = { term: string; text: ReactNode };

export function RunKitPanel({ kit, fighterName, portrait, rerolls, rerollText, rows = [], label = "Your kit", eyebrow = "Field agent", className = "", nameOf = cardName, children }: {
  kit: Pick<RunKit, "hp" | "maxHp" | "focus" | "equipment" | "added" | "removed" | "spares">;
  fighterName: string; portrait?: string; rerolls: number;
  /** What a reroll does in this mode ("swap all three finds at a stop for new ones"). */
  rerollText: string;
  rows?: KitRow[]; label?: string; eyebrow?: string; className?: string; children?: ReactNode;
  /** A card's name in the run's printing (the two printings share catalog IDs); the First Printing's when left out. */
  nameOf?: (catalogId: string) => string;
}) {
  const nothingYet = !kit.focus && !kit.equipment.length && !kit.added.length && !kit.removed.length;
  return <aside className={`field-kit paper-stack${className ? ` ${className}` : ""}`} aria-label={label}>
    <div className="field-kit-head">
      <img src={portrait} alt="" />
      <div><span className="eyebrow">{eyebrow}</span><b>{fighterName}</b></div>
    </div>
    <AgentBadge />
    <div className="field-hp" role="img" aria-label={`${kit.hp} of ${kit.maxHp} HP`}><span>HP</span><b>{kit.hp}</b><small>/ {kit.maxHp}</small><i style={{ width: `${(kit.hp / kit.maxHp) * 100}%` }} aria-hidden="true" /></div>
    <dl className="field-perks">
      <div><dt>Reroll</dt><dd>{rerolls ? `${rerolls} left: ${rerollText}` : "Used this run"}</dd></div>
      <div><dt>Spare Uniform</dt><dd>{kit.spares ? `${kit.spares} packed: after your next knockout you're back up at half HP, and the opponent keeps the damage` : "None left: the next knockout ends the run"}</dd></div>
      {rows.map((row) => <div key={row.term}><dt>{row.term}</dt><dd>{row.text}</dd></div>)}
      {kit.focus > 0 && <div><dt>Pep Talk</dt><dd>+{kit.focus} Focus at the start of each bout</dd></div>}
      {kit.equipment.length > 0 && <div><dt>Locker</dt><dd>{kit.equipment.map((id) => nameOf(id)).join(", ")}</dd></div>}
      {kit.added.length > 0 && <div><dt>Added to deck</dt><dd>{kit.added.map((id) => nameOf(id)).join(", ")}</dd></div>}
      {kit.removed.length > 0 && <div><dt>Shredded</dt><dd>{kit.removed.map((id) => nameOf(id)).join(", ")}</dd></div>}
      {nothingYet && <div><dt>Perks</dt><dd>None yet. Pick them up along the way.</dd></div>}
    </dl>
    {children}
  </aside>;
}
