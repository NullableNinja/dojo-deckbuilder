// The #play setup desk's building blocks: the format switcher, the dice button, fighter tiles, the fight card with
// Belt-gated powers, saved teams and the match-settings dialog. Presentation only: SetupView (playtest.tsx) owns the
// choices and starts the match.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { artistUrl, fighterIllustrationUrl, type ArtCard } from "./card-art";
import cardPlaceholderUrl from "./assets/art/card-placeholder-v2.webp";
import { cardMotionDisabled } from "./card-motion";
import { fighterPowers } from "./fighter-abilities";
import { addSavedTeam, loadSavedTeams, removeSavedTeam, storeSavedTeams, type SavedTeam } from "./saved-teams";
import "./play-setup.css";

export type SetupFighter = ArtCard & { id: string; rulesText?: string | null; stats: Record<string, string | number | null | undefined> };
export type SetupMode = { id: string; title: string; players: string; fighters: string; win: string };

const stat = (fighter: SetupFighter, key: string) => Number.parseInt(String(fighter.stats[key] ?? 0), 10) || 0;
export const fighterArt = (fighter: SetupFighter) => fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;

/** The four formats as one compact radio group (arrow keys move between them). */
export function ModeSwitcher({ modes, value, onChange, numberFor }: { modes: SetupMode[]; value: string; onChange: (id: string) => void; numberFor: (id: string) => string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const index = modes.findIndex((mode) => mode.id === value);
    const next = modes[(index + keys[event.key] + modes.length) % modes.length];
    onChange(next.id);
    refs.current[modes.indexOf(next)]?.focus();
  };
  return <div className="play-mode-switch" role="radiogroup" aria-label="Game format" onKeyDown={onKey}>
    {modes.map((mode, index) => {
      const on = mode.id === value;
      return <button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} ref={(node) => { refs.current[index] = node; }} key={mode.id} data-mode={mode.id} className={on ? "is-on" : ""} onClick={() => onChange(mode.id)}>
        <b>{numberFor(mode.id)}</b><span>{mode.title}</span><small>{mode.players}</small>
      </button>;
    })}
  </div>;
}

/** The dice: a big, obvious way to let fate pick. Rolls for half a second unless motion is reduced. */
export function RandomButton({ label, hint, onRoll, motion }: { label: string; hint: string; onRoll: () => void; motion?: string }) {
  const [rolling, setRolling] = useState(0);
  useEffect(() => { if (!rolling) return; const timer = window.setTimeout(() => setRolling(0), 520); return () => window.clearTimeout(timer); }, [rolling]);
  const roll = () => { onRoll(); if (!cardMotionDisabled(motion)) setRolling((value) => value + 1); };
  return <button type="button" className={`play-random${rolling ? " is-rolling" : ""}`} onClick={roll} aria-keyshortcuts="R" title={`${hint} (shortcut: R)`}>
    <span className="play-random__die" aria-hidden="true" key={rolling}><i /><i /><i /><i /><i /></span>
    <span className="play-random__text"><b>{label}</b><small>{hint}</small></span>
  </button>;
}

export function FighterTile({ fighter, picked, order, locked, onPick }: { fighter: SetupFighter; picked: boolean; order?: number; locked?: boolean; onPick: () => void }) {
  const powers = fighterPowers(fighter.rulesText);
  return <button type="button" className={`play-fighter${picked ? " is-picked" : ""}`} aria-pressed={picked} onClick={onPick} disabled={locked}
    aria-label={`${fighter.name}: ${stat(fighter, "ATK")} Attack, ${stat(fighter, "DEF")} Defense, ${stat(fighter, "Speed")} Speed${powers.length > 1 ? `, ${powers.length} powers` : ""}`}>
    <span className="play-fighter__art"><img src={fighterArt(fighter)} alt="" loading="lazy" decoding="async" /></span>
    <span className="play-fighter__name">{fighter.name}</span>
    <span className="play-fighter__stats" aria-hidden="true"><i>{stat(fighter, "ATK")}</i><i>{stat(fighter, "DEF")}</i><i>{stat(fighter, "Speed")}</i></span>
    {picked && <b className="play-fighter__mark" aria-hidden="true">{order ?? "✓"}</b>}
  </button>;
}

/** A fighter's powers, one row per Belt: what works from the start, and what a promotion unlocks. */
export function PowerList({ fighter }: { fighter: SetupFighter }) {
  const powers = fighterPowers(fighter.rulesText);
  if (!powers.length) return <p className="play-powers__empty">No printed power. Pure fundamentals.</p>;
  return <ol className="play-powers">{powers.map((power, index) => <li key={index} className={`play-power belt-${(power.belt ?? "always").toLowerCase()}`}>
    <span className="play-power__belt">{power.belt ? (index === 0 ? `${power.belt} Belt · from the start` : `${power.belt} Belt · unlocks on promotion`) : "Always on"}</span>
    {power.name && <b className="play-power__name">{power.name}</b>}
    <p>{power.text}</p>
  </li>)}</ol>;
}

export function FighterStats({ fighter }: { fighter: SetupFighter }) {
  return <dl className="play-stats">
    <div><dt>ATK</dt><dd>{stat(fighter, "ATK")}</dd></div>
    <div><dt>DEF</dt><dd>{stat(fighter, "DEF")}</dd></div>
    <div><dt>SPD</dt><dd>{stat(fighter, "Speed")}</dd></div>
  </dl>;
}

/** Saved teams for the team formats: save the current three, load one with a tap, remove with ×. */
export function SavedTeams({ team, fighterById, available, onLoad }: { team: string[]; fighterById: (id: string) => SetupFighter | undefined; available: (id: string) => boolean; onLoad: (fighters: string[]) => void }) {
  const [teams, setTeams] = useState<SavedTeam[]>(loadSavedTeams);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (naming) inputRef.current?.focus(); }, [naming]);
  const commit = (next: SavedTeam[]) => { setTeams(next); storeSavedTeams(next); };
  const ready = team.length === 3;
  const current = teams.find((entry) => entry.fighters.join("|") === team.join("|"));
  const startNaming = () => { setName(current?.name ?? `Team ${teams.length + 1}`); setNaming(true); };
  const save = () => { commit(addSavedTeam(teams, team, name)); setNaming(false); };
  return <section className="play-teams" aria-label="Saved teams">
    <div className="play-teams__head">
      <span className="play-label">Saved teams</span>
      {!naming && <button type="button" className="play-teams__save" onClick={startNaming} disabled={!ready} title={ready ? "Save these three for next time" : "Pick three fighters first"}>{current ? "Rename team" : "Save this team"}</button>}
    </div>
    {naming && <form className="play-teams__form" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <label><span className="sr-only">Team name</span><input ref={inputRef} value={name} maxLength={40} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setNaming(false); } }} placeholder="Team name" /></label>
      <button type="submit" className="button primary">Save</button>
      <button type="button" className="button ghost" onClick={() => setNaming(false)}>Cancel</button>
    </form>}
    {teams.length ? <ul className="play-teams__list">{teams.map((entry) => {
      const usable = entry.fighters.every((id) => available(id) && fighterById(id));
      const active = entry.fighters.join("|") === team.join("|");
      return <li key={entry.id} className={`play-team${active ? " is-active" : ""}`}>
        <button type="button" className="play-team__load" onClick={() => onLoad(entry.fighters)} disabled={!usable} aria-pressed={active} title={usable ? `Load ${entry.name}` : "A fighter in this team is locked in My Collection"}>
          <span className="play-team__faces" aria-hidden="true">{entry.fighters.map((id) => { const fighter = fighterById(id); return fighter ? <img key={id} src={fighterArt(fighter)} alt="" loading="lazy" /> : <i key={id} />; })}</span>
          <span className="play-team__name"><b>{entry.name}</b><small>{entry.fighters.map((id) => fighterById(id)?.name ?? "Unknown").join(" · ")}</small></span>
        </button>
        <button type="button" className="play-team__remove" onClick={() => commit(removeSavedTeam(teams, entry.id))} aria-label={`Delete saved team ${entry.name}`}>×</button>
      </li>;
    })}</ul> : <p className="play-teams__empty">Pick three fighters and save them here to reuse the team next time.</p>}
  </section>;
}

/** Match settings in a native modal dialog: focus stays inside, Escape closes, and focus returns to the opener. */
export function SettingsDialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className="play-settings" aria-labelledby="play-settings-title" onClose={onClose} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    <div className="play-settings__sheet">
      <header><span className="play-label">Match settings</span><h2 id="play-settings-title">{title}</h2><button type="button" className="play-settings__close" onClick={onClose} aria-label="Close match settings">×</button></header>
      <div className="play-settings__body">{children}</div>
      <footer><button type="button" className="button primary" onClick={onClose}>Done</button></footer>
    </div>
  </dialog>;
}
