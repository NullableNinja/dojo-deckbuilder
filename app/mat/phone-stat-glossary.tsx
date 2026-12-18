// The phone mat's stat sheet: each fighter stat with the cards and effects that add up to it (the Loadout ledger).
import { useId, useRef } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import type { EngineGame, EngineSeat } from "./engine-session";
import { loadoutLedger, type LedgerLine } from "./mat-view";

function statSources(line: LedgerLine) {
  return line.parts.map((part, index) => {
    const value = index > 0 && part.value > 0 ? `+${part.value}` : part.value;
    return `${part.label} ${value}`;
  }).join(" · ");
}

export function PhoneStatGlossary({ game, seat, onClose }: { game: EngineGame; seat: EngineSeat | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialog, Boolean(seat));
  const ledger = seat ? loadoutLedger(game, seat, { equipmentEffects: true }) : null;
  return <dialog ref={dialog} className="pm-stat-glossary" aria-labelledby={titleId} onClose={onClose}
    onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
    {seat && ledger && <div className="pm-stat-glossary__paper">
      <header><h2 id={titleId}>{seat.character.name} stats</h2><button type="button" className="button ghost" autoFocus onClick={onClose}>Done</button></header>
      <dl>
        <div><dt>Attack (ATK) <b>{ledger.atk.total}</b></dt><dd>Add this to the Attack card’s Power.<small>{statSources(ledger.atk)}</small></dd></div>
        <div><dt>Defense (DEF)</dt><dd>Armor can protect different lanes. A Defense card adds its own Guard.
          <ul>{(["High", "Mid", "Low"] as const).map((zone) => <li key={zone}><b>{zone} {ledger.def[zone].total}</b><small>{statSources(ledger.def[zone])}</small></li>)}</ul>
        </dd></div>
        <div><dt>Speed (SPD) <b>{ledger.speed.total}</b></dt><dd>Honor uses Speed to choose who goes first.<small>{statSources(ledger.speed)}</small></dd></div>
        <div><dt>Equipment <b>{seat.equipment.length}</b></dt><dd>{seat.equipment.length ? seat.equipment.map((card) => card.name).join(", ") : "Nothing equipped."}</dd></div>
      </dl>
    </div>}
  </dialog>;
}
