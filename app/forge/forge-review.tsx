// The Card Forge's Performance Review: what one forged card did in your real matches (app/forge/forge-ledger.ts), since its
// last rules edit or across every edition, its best match, and the pride stamps it has earned or can still earn. It
// opens from the binder card's record strip, in the shared paper modal (focus trap, Escape, focus restored).
import { useState } from "react";
import { DetailModal } from "../ui/detail-modal";
import { serialLabel, type BinderEntry } from "./forge-binder";
import { allEditions, currentField, earnedStamps, editionCount, FORGE_STAMPS, type ForgeField, type ForgeLedger } from "./forge-ledger";
import "./forge-stamps.css";
import "./forge-record.css";

type Scope = "current" | "all";

const dateOf = (at: string) => { const date = new Date(at); return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
const split = ({ you, them }: { you: number; them: number }) => `${you + them} (you ${you}, them ${them})`;

/** The record's numbers, as a definition list. */
function FieldFigures({ field }: { field: ForgeField }) {
  const rows: [string, string][] = [
    ["Matches in the Market", `${field.matches}${field.auto ? ` (${field.auto} auto-battled: your agent used it)` : ""}`],
    ["Bought", split(field.buys)],
    ["Played", split(field.plays)],
    ["Won when you played it", field.playedMatches ? `${field.playedWins} of ${field.playedMatches}` : "Not played by you yet"],
    ["Hits", String(field.hits)],
    ["Blocks", String(field.blocks)],
    ["Damage dealt", String(field.damage)],
    ["Damage stopped", String(field.prevented)],
  ];
  return <dl className="forge-review-figures">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

/** Every stamp in the data: the earned ones inked, the rest dashed, each with what earns it. */
function StampSheet({ field }: { field: ForgeField | null }) {
  const earned = new Set(earnedStamps(field).map((stamp) => stamp.id));
  return <ul className="forge-review-stamps" aria-label="Pride stamps">
    {FORGE_STAMPS.map((stamp) => <li key={stamp.id}>
      <span className={`forge-pride-stamp${earned.has(stamp.id) ? "" : " is-locked"}`} data-ink={stamp.ink}>{stamp.label}</span>
      <small>{earned.has(stamp.id) ? "Earned. " : "Not yet. "}{stamp.blurb}</small>
    </li>)}
  </ul>;
}

export function ForgePerformanceReview({ entry, ledger, onClose }: { entry: BinderEntry; ledger: ForgeLedger; onClose: () => void }) {
  const editions = editionCount(ledger, entry.uid);
  const [scope, setScope] = useState<Scope>("current");
  const current = currentField(ledger, entry.uid, entry.design);
  const field = scope === "all" ? allEditions(ledger, entry.uid) : current;
  const best = field?.best;
  return <DetailModal eyebrow={`Performance Review · ${serialLabel(entry.serial)}`} title={entry.design.name} accent="gold" onClose={onClose}>
    <div className="forge-review">
      {editions > 1 && <div className="forge-chips" role="group" aria-label="Which record">
        <button type="button" aria-pressed={scope === "current"} onClick={() => setScope("current")}>Since the last edit</button>
        <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>All {editions} editions</button>
      </div>}
      {field ? <>
        <FieldFigures field={field} />
        {best && <p className="forge-review-best"><b>Best match:</b> {best.damage ? `${best.damage} damage` : `${best.prevented} damage stopped`}{best.damage && best.prevented ? `, ${best.prevented} stopped` : ""}, {best.won ? "a win" : "a loss"}{dateOf(best.at) ? `, ${dateOf(best.at)}` : ""}.</p>}
      </> : <p className="forge-hint">{editions ? "No match since you last changed its rules. The older record is under All editions." : "No real match yet. Star it into your Forge Five and it joins the Market in your own matches; the record starts with its first one."}</p>}
      <h3 className="forge-group-title">Pride stamps</h3>
      <StampSheet field={allEditions(ledger, entry.uid)} />
      <p className="forge-hint">Counted from your own matches on this device: Quick Duel and the other Play formats, career matches, Story Mode chapters and the Corporate Ladder. Changing a card's rules starts a new record; renaming it or redrawing its art does not.</p>
    </div>
  </DetailModal>;
}
