// The phone mat's stat sheet: each fighter stat with the cards and effects that add up to it (the Loadout ledger).
import { useId, useRef } from "react";
import { useFighterRank } from "../forge/fighter-rank";
import { useModalDialog } from "../ui/modal-dialog";
import type { EngineGame, EngineSeat } from "./engine-session";
import { isTempoChip, loadoutLedger, statusLabels, type LedgerLine } from "./mat-view";
import { Term } from "../ui/term-lazy";

function statSources(line: LedgerLine) {
  return line.parts.map((part, index) => {
    const value = index > 0 && part.value > 0 ? `+${part.value}` : part.value;
    return `${part.label} ${value}`;
  }).join(" · ");
}

/**
 * The strip's detail sheet (W1-01): the strip shows name, HP, Focus and the first effect; this holds the rest one tap away:
 * every effect, ATK/DEF/SPD with their sources, equipment, the opponent's hand count and (yours) the rank and Combos list.
 */
export function PhoneStatGlossary({ game, seat, mine = false, onCombos, onClose }: { game: EngineGame; seat: EngineSeat | null; mine?: boolean; onCombos?: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(dialog, Boolean(seat));
  const ledger = seat ? loadoutLedger(game, seat, { equipmentEffects: true }) : null;
  const statuses = seat ? statusLabels(seat, game, Infinity) : [];
  // Your strip shows only your name (M1), so your fighter's rank title is read here.
  const rank = useFighterRank(seat?.id ?? -1, seat?.character.catalogId);
  return <dialog ref={dialog} className="pm-stat-glossary" aria-labelledby={titleId} onClose={onClose}
    onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
    {seat && ledger && <div className="pm-stat-glossary__paper">
      <header><h2 id={titleId}>{seat.character.name} stats</h2><button type="button" className="button ghost" autoFocus onClick={onClose}>Done</button></header>
      <dl>
        <div><dt>Effects <b>{statuses.length}</b></dt><dd>{statuses.length ? <ul className="pm-stat-glossary__effects">{statuses.map((status) => <li key={status}><StatusWords label={status} /></li>)}</ul> : "No effects right now."}</dd></div>
        <div><dt>Attack (ATK) <b>{ledger.atk.total}</b></dt><dd>Add this to the Attack card’s Power.<small>{statSources(ledger.atk)}</small></dd></div>
        <div><dt>Defense (DEF)</dt><dd>Armor can protect different lanes. A Defense card adds its own Guard.
          <ul>{(["High", "Mid", "Low"] as const).map((zone) => <li key={zone}><b>{zone} {ledger.def[zone].total}</b><small>{statSources(ledger.def[zone])}</small></li>)}</ul>
        </dd></div>
        <div><dt>Speed (SPD) <b>{ledger.speed.total}</b></dt><dd>At the start of each round (Honor), the higher Speed goes first.<small>{statSources(ledger.speed)}</small></dd></div>
        <div><dt>Equipment <b>{seat.equipment.length}</b></dt><dd>{seat.equipment.length ? seat.equipment.map((card) => card.name).join(", ") : "Nothing equipped."}</dd></div>
        {rank && <div><dt>Rank <b>{rank}</b></dt><dd>Your fighter's rank from the Personnel Track.</dd></div>}
        {!mine && <div><dt>Cards in hand <b>{seat.hand.length}</b></dt><dd>How many cards they hold right now.</dd></div>}
        <div><dt>Words on the mat</dt><dd>Tap a word for its Field Manual entry.<ul className="pm-stat-glossary__words">{MAT_WORDS.map(([id, word]) => <li key={id}><Term id={id}>{word}</Term></li>)}</ul></dd></div>
      </dl>
      {mine && onCombos && <button type="button" className="button ghost pm-stat-glossary__combos" onClick={() => { onClose(); onCombos(); }}>Combos you know</button>}
    </div>}
  </dialog>;
}

/** The mat's own words a new player meets first (new-player pass, row 13), each opening its Field Manual entry. */
const MAT_WORDS = [["momentum", "Momentum"], ["learned-combo", "Combo"], ["breakthrough", "Breakthrough"], ["tempo", "Tempo"], ["reversal", "Reversal"], ["kata", "Kata"], ["gear", "Gear"], ["barrier", "Barrier"]] as const;

/**
 * A status line with its name as a tap-to-explain word (new-player pass, row 13): "Crumpled ×2" opens Crumpled's Field
 * Manual entry, "Tempo ready" opens Tempo's. A name the Manual has no entry for stays plain.
 */
function StatusWords({ label }: { label: string }) {
  const [, name, rest = ""] = /^(.+?)((?: ·| ×| \+).*)?$/.exec(label) ?? [label, label];
  const id = isTempoChip(label) ? "tempo" : name.toLowerCase().replace(/[^a-z]+/g, "-");
  return <><Term id={id}>{isTempoChip(label) ? label : name}</Term>{isTempoChip(label) ? "" : rest}</>;
}
