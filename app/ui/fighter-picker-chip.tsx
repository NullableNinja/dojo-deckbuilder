// The one fighter picker (design study W2-07) for Fundamentals, the Job Board, the Quarterly Review and the friend
// Duel. A portrait chip names the chosen fighter; pressing it opens the file sheet (app/ui/file-sheet.tsx: a bottom
// sheet on phones, a centred dialog on wider screens) with a search box and the roster as a real listbox. Arrow keys,
// Home and End move through the options, Enter or a tap picks one, and the sheet closes with focus back on whatever
// opened it. Presentation only: each page still decides who is on its roster and what choosing a fighter does.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { FileSheet } from "./file-sheet";
import { fightersMatching, optionAfterKey, portraitInitial, type PickerFighter } from "./fighter-picker";
import "./fighter-picker-chip.css";

type FighterPickerChipProps = {
  /** What the choice is for ("Taking jobs as", "Player 1 fights as"); also the sheet's title and the listbox's name. */
  label: string;
  fighters: readonly PickerFighter[];
  value: string;
  onChange: (id: string) => void;
  /** The small line above the sheet's title (the page it belongs to). */
  eyebrow?: string;
  disabled?: boolean;
  /** A Random button beside the search: returns the fighter to pick. */
  random?: () => string;
  chipRef?: Ref<HTMLButtonElement>;
  className?: string;
};

function Portrait({ fighter }: { fighter?: PickerFighter }) {
  if (fighter?.art) return <img className="fighter-pick-portrait" src={fighter.art} alt="" loading="lazy" decoding="async" />;
  return <span className="fighter-pick-portrait is-blank" aria-hidden="true">{fighter ? portraitInitial(fighter.name) : "?"}</span>;
}

/** The roster inside the sheet: one tab stop, arrow keys between portraits, the chosen one marked. */
function FighterListbox({ label, fighters, value, onPick }: { label: string; fighters: PickerFighter[]; value: string; onPick: (id: string) => void }) {
  const ids = fighters.map((fighter) => fighter.id);
  const [focusId, setFocusId] = useState(ids.includes(value) ? value : ids[0]);
  const roving = ids.includes(focusId) ? focusId : ids.includes(value) ? value : ids[0];
  const optionId = useId();
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = optionAfterKey(ids, roving, event.key);
    if (!next) return;
    event.preventDefault();
    setFocusId(next);
    document.getElementById(`${optionId}-${next}`)?.focus();
  };
  return <div className="fighter-pick-list" role="listbox" aria-label={label} onKeyDown={move}>
    {fighters.map((fighter) => <button key={fighter.id} id={`${optionId}-${fighter.id}`} type="button" role="option" aria-selected={fighter.id === value}
      tabIndex={fighter.id === roving ? 0 : -1} className="fighter-pick-option" onFocus={() => setFocusId(fighter.id)} onClick={() => onPick(fighter.id)}>
      <Portrait fighter={fighter} /><b>{fighter.name}</b>{fighter.note && <small>{fighter.note}</small>}
    </button>)}
  </div>;
}

export function FighterPickerChip({ label, fighters, value, onChange, eyebrow, disabled = false, random, chipRef, className = "" }: FighterPickerChipProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const chipId = useId();
  const chosen = fighters.find((fighter) => fighter.id === value);
  const shown = fightersMatching(fighters, search);
  const pick = (id: string) => { onChange(id); setOpen(false); };
  const openSheet = () => { setSearch(""); setOpen(true); };
  // The sheet opens on the chosen fighter (scrolled into view), not on the search box: no keyboard pops up on a phone.
  // The sheet is a child, so its dialog is already showing when this runs.
  useEffect(() => { if (open) listRef.current?.querySelector<HTMLElement>("[role=option][tabindex='0']")?.focus(); }, [open]);
  // Down from the search box goes into the roster, as it would from a combobox.
  const intoList = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    listRef.current?.querySelector<HTMLElement>("[role=option][tabindex='0']")?.focus();
  };
  return <div className={`fighter-pick${className ? ` ${className}` : ""}`}>
    <span className="fighter-pick-label" id={labelId}>{label}</span>
    <button ref={chipRef} id={chipId} type="button" className="fighter-pick-chip" aria-haspopup="dialog" aria-labelledby={`${labelId} ${chipId}`} disabled={disabled} onClick={openSheet}>
      <Portrait fighter={chosen} />
      <span className="fighter-pick-name"><b>{chosen?.name ?? "Choose a fighter"}</b>{chosen?.note && <small>{chosen.note}</small>}</span>
      <span className="fighter-pick-change">Change <i aria-hidden="true">›</i></span>
    </button>
    <FileSheet open={open} onClose={() => setOpen(false)} title={label} eyebrow={eyebrow} className="fighter-pick-sheet">
      <div className="fighter-pick-tools">
        <input type="search" aria-label={`Find a fighter: ${label}`} placeholder="Find a fighter" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={intoList} />
        {random && <button type="button" className="button ghost" onClick={() => pick(random())}>Random</button>}
      </div>
      {shown.length
        ? <div ref={listRef}><FighterListbox label={label} fighters={shown} value={value} onPick={pick} /></div>
        : <p role="status">No fighters match that search.</p>}
    </FileSheet>
  </div>;
}
