// The #play desk's building blocks (the three-step desk, app/play/play-stepper.tsx): the dice button, fighter tiles, the
// fight card with Belt-gated powers, saved teams, switches and segmented choices. Presentation only: SetupView
// (playtest.tsx) owns the choices and starts the match.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { artistUrl, fighterIllustrationUrl, type ArtCard } from "../cards/card-art";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { cardMotionDisabled } from "../cards/card-motion";
import { CharacterCard } from "../cards/character-card";
import { fighterPowers } from "../mat/fighter-abilities";
import { addSavedTeam, loadSavedTeams, removeSavedTeam, storeSavedTeams, type SavedTeam } from "./saved-teams";
import "./play-setup.css";

export type SetupFighter = ArtCard & { id: string; rulesText?: string | null; stats: Record<string, string | number | null | undefined> };

export const fighterStat = (fighter: SetupFighter, key: string) => Number.parseInt(String(fighter.stats[key] ?? 0), 10) || 0;
export const fighterArt = (fighter: SetupFighter) => fighterIllustrationUrl(fighter) ?? artistUrl(fighter) ?? cardPlaceholderUrl;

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
  return <button type="button" className={`play-fighter play-fighter--card${picked ? " is-picked" : ""}`} aria-pressed={picked} onClick={onPick} disabled={locked}
    aria-label={`${fighter.name}: ${fighterStat(fighter, "ATK")} Attack, ${fighterStat(fighter, "DEF")} Defense, ${fighterStat(fighter, "Speed")} Speed${powers.length > 1 ? `, ${powers.length} powers` : ""}`}>
    <CharacterCard fighter={fighter} decorative />
    {picked && <b className="play-fighter__mark" aria-hidden="true">{order ?? "✓"}</b>}
  </button>;
}

/** A fighter's powers, one row per Belt: what works from the start, and what a promotion unlocks. */
function PowerList({ fighter }: { fighter: SetupFighter }) {
  const powers = fighterPowers(fighter.rulesText);
  if (!powers.length) return <p className="play-powers__empty">No printed power. Pure fundamentals.</p>;
  return <ol className="play-powers">{powers.map((power, index) => <li key={index} className={`play-power belt-${(power.belt ?? "always").toLowerCase()}`}>
    <span className="play-power__belt">{power.belt ? (index === 0 ? `${power.belt} Belt · from the start` : `${power.belt} Belt · unlocks on promotion`) : "Always on"}</span>
    {power.name && <b className="play-power__name">{power.name}</b>}
    <p>{power.text}</p>
  </li>)}</ol>;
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

/** A fighter you have not unlocked: a silhouette and how to earn it, nothing more. */
export function MysteryTile({ fighter, hint, onReveal }: { fighter: SetupFighter; hint: string; onReveal: (hint: string) => void }) {
  return <button type="button" className="play-fighter play-fighter--mystery" aria-label={`Mystery fighter. ${hint}`} onClick={() => onReveal(hint)}>
    <span className="play-fighter__art"><img src={fighterArt(fighter)} alt="" loading="lazy" decoding="async" draggable={false} /><b aria-hidden="true">?</b></span>
    <span className="play-fighter__name">???</span>
    <span className="play-fighter__lock" aria-hidden="true">{hint.replace(/^Unlocks at Clearance Level /, "CL ").replace(/^Complete the (.*) series$/, "$1")}</span>
  </button>;
}

/** The fighter's unique ability as its own panel: the thing that makes this fighter play differently. */
export function SignatureAbility({ fighter }: { fighter: SetupFighter }) {
  const powers = fighterPowers(fighter.rulesText);
  return <section className="play-signature" aria-label={`${fighter.name}'s signature ability`}>
    <header><span className="play-signature__stamp" aria-hidden="true">★</span><span>Signature ability</span>{powers.length > 1 && <small>{powers.length} parts · grows with your Belt</small>}</header>
    <PowerList fighter={fighter} />
  </section>;
}

/**
 * An on/off switch. `badge` names a scope (a printing). A `disabled` switch stays focusable (aria-disabled), so a
 * keyboard or screen-reader user still reaches its description, which says why it cannot be changed.
 */
export function Switch({ checked, onChange, label, description, disabled, badge }: { checked: boolean; onChange: (value: boolean) => void; label: string; description?: string; disabled?: boolean; badge?: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-disabled={disabled || undefined} className="play-switch" onClick={() => { if (!disabled) onChange(!checked); }}>
    <span className="play-switch__text"><b>{label}{badge && <em className="play-switch__badge">{badge}</em>}</b>{description && <small>{description}</small>}</span>
    <span className="play-switch__track" aria-hidden="true"><i /></span>
  </button>;
}

/** A segmented single choice (radio group with arrow keys). */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string; hint?: string }[]; onChange: (value: T) => void }) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.id === value);
    const next = options[(index + step + options.length) % options.length];
    onChange(next.id);
    (event.currentTarget.querySelector(`[data-id="${next.id}"]`) as HTMLButtonElement | null)?.focus();
  };
  const current = options.find((option) => option.id === value);
  return <div className="play-segmented-field">
    <span className="play-field-label" id={`seg-${label.replace(/\W+/g, "-")}`}>{label}</span>
    <div className="play-segmented" role="radiogroup" aria-labelledby={`seg-${label.replace(/\W+/g, "-")}`} onKeyDown={move}>
      {options.map((option) => <button type="button" role="radio" aria-checked={option.id === value} tabIndex={option.id === value ? 0 : -1} data-id={option.id} key={option.id} onClick={() => onChange(option.id)}>{option.label}</button>)}
    </div>
    {current?.hint && <small className="play-field-hint">{current.hint}</small>}
  </div>;
}

/** Choice cards for the opponent's difficulty: the label, its eyebrow and what it means. */
export function ChoiceCards<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; title: string; eyebrow: string; detail: string; estimate?: string; badge?: string }[]; onChange: (value: T) => void }) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.id === value);
    const next = options[(index + step + options.length) % options.length];
    onChange(next.id);
    (event.currentTarget.querySelector(`[data-id="${next.id}"]`) as HTMLButtonElement | null)?.focus();
  };
  return <div className="play-choice-cards" role="radiogroup" aria-label={label} onKeyDown={move}>
    {options.map((option) => <button type="button" role="radio" aria-checked={option.id === value} tabIndex={option.id === value ? 0 : -1} data-id={option.id} key={option.id} onClick={() => onChange(option.id)}>
      <span className="play-choice-cards__eyebrow">{option.eyebrow}</span><b>{option.title}</b><small>{option.detail}</small>{option.estimate && <small className="play-choice-cards__estimate">{option.estimate}</small>}{option.badge && <em>{option.badge}</em>}
    </button>)}
  </div>;
}

export type SettingsTab = { id: string; label: string; badge?: string | number; content: ReactNode };

/** The dialog's sections as tabs (vertical on wide screens, a scroller on phones), with arrow-key navigation. */
export function SettingsTabs({ tabs, initial }: { tabs: SettingsTab[]; initial?: string }) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id);
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === current.id);
    const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[tabs.length - 1] : tabs[(index + step + tabs.length) % tabs.length];
    setActive(next.id);
    (event.currentTarget.querySelector(`#play-tab-${next.id}`) as HTMLButtonElement | null)?.focus();
  };
  return <div className="play-tabs">
    <div className="play-tabs__list" role="tablist" aria-orientation="vertical" aria-label="Settings sections" onKeyDown={move}>
      {tabs.map((tab) => <button type="button" role="tab" id={`play-tab-${tab.id}`} aria-selected={tab.id === current.id} aria-controls={`play-panel-${tab.id}`} tabIndex={tab.id === current.id ? 0 : -1} key={tab.id} onClick={() => setActive(tab.id)}>
        <span>{tab.label}</span>{tab.badge !== undefined && tab.badge !== 0 && tab.badge !== "" && <em>{tab.badge}</em>}
      </button>)}
    </div>
    <div className="play-tabs__panel" role="tabpanel" id={`play-panel-${current.id}`} aria-labelledby={`play-tab-${current.id}`} tabIndex={0}>{current.content}</div>
  </div>;
}
