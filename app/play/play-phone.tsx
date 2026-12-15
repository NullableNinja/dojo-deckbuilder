// #play on a phone: the whole match on one screen, as a ticket. Your fighter's Character card (decision 283) and first
// power, a Change and a dice button; the Game and Rules rows; one big Fight. Each Change opens a bottom sheet (a native
// modal dialog: focus kept inside, Escape closes, focus returns to the button that opened it). A closed mode is never
// drawn (decision 287): with one game open, Game is a plain row. Presentation only: SetupView (playtest.tsx) owns the
// choices and starts the match; wider screens keep the three-step desk (app/play/play-stepper.tsx).
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { fighterPowers } from "../mat/fighter-abilities";
import { useModalDialog } from "../ui/modal-dialog";
import { useModeAccess } from "./mode-gate";
import { fighterArt, type SetupFighter } from "./play-setup-parts";
import { PLAIN, type FormatCard, type SpecialCard } from "./play-stepper";
import { useArchivedMatches } from "../replay/replay-archive";
import { CollectionMode } from "./collection-mode";
import "./play-phone.css";

type Fighter = SetupFighter & { catalogId?: string };
type Props = {
  formats: FormatCard[]; mode: string; onMode: (id: string) => void; specials: SpecialCard[];
  fighters: Fighter[]; roster: Fighter[]; mysteryCount: number; selected: Fighter; tagMode: boolean; team: string[];
  isPicked: (id: string) => boolean; onPick: (id: string) => void; onRoll: () => void; onStarter: (id: string) => void;
  fighterById: (id: string) => Fighter | undefined; query: string; onQuery: (query: string) => void;
  savedTeams: ReactNode; notes: ReactNode; matchBrief?: ReactNode;
  rulesChanged: string[]; difficulty: string | null; settingsPanel: ReactNode;
  opponentCount?: { value: number; change: (count: number) => void };
  launchLabel: string; disabled: boolean; onLaunch: () => void; onReplays: () => void; motion: string;
};
type Sheet = "game" | "fighter" | "rules" | null;
type OpenMode = { id: string; name: string; line: string; who: string; badge?: string };

const RECENT = 5;
const firstName = (fighter?: SetupFighter) => fighter?.name.split(",")[0] ?? "";

/** The open formats in play order, with their plain names. A closed mode is not drawn at all. */
function useOpenModes(formats: FormatCard[]): OpenMode[] {
  const access = useModeAccess();
  const closed = (id: string) => access.forPlayCard(id)?.open === false;
  return formats.filter((format) => !closed(format.id)).sort((a, b) => (PLAIN[a.id]?.order ?? 9) - (PLAIN[b.id]?.order ?? 9))
    .map((format) => ({ id: format.id, name: PLAIN[format.id]?.name ?? format.title, line: PLAIN[format.id]?.line ?? format.hook, who: PLAIN[format.id]?.who ?? format.players, badge: PLAIN[format.id]?.badge }));
}

/** The fighters you played most recently (the Incident Archive's matches, newest first), that you can pick now. */
function useRecentFighters(roster: Fighter[]): Fighter[] {
  const matches = useArchivedMatches();
  const recent: Fighter[] = [];
  for (const match of matches) {
    const id = match.fighters[match.human];
    const fighter = roster.find((entry) => entry.id === id || entry.catalogId === id);
    if (fighter && !recent.includes(fighter)) recent.push(fighter);
    if (recent.length === RECENT) break;
  }
  return recent;
}

/** Arrow keys move through a radio group and choose, as a native radio group does. */
function radioKeys(event: KeyboardEvent<HTMLElement>, ids: string[], current: string, choose: (id: string) => void) {
  const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const next = ids[(ids.indexOf(current) + step + ids.length) % ids.length];
  choose(next);
  (event.currentTarget.querySelector(`[data-id="${next}"]`) as HTMLElement | null)?.focus();
}

/** A bottom sheet over the page. Tapping the scrim or Done closes it, as Escape does. */
function PhoneSheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(ref, open);
  return <dialog ref={ref} className="play-sheet" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    {open && <div className="play-sheet__paper">
      <header className="play-sheet__head"><h2 id={titleId}>{title}</h2><button type="button" className="play-sheet__done" onClick={onClose}>Done</button></header>
      <div className="play-sheet__body">{children}</div>
    </div>}
  </dialog>;
}

const Die = () => <span className="play-phone-die" aria-hidden="true"><i /><i /><i /><i /><i /></span>;

/** One fighter as a portrait tile: tap to pick (or, in a team format, to add or drop). */
function FaceTile({ fighter, on, order, onPick }: { fighter: Fighter; on: boolean; order: number; onPick: () => void }) {
  return <button type="button" className={`play-face${on ? " is-on" : ""}`} aria-pressed={on} onClick={onPick}>
    <img src={fighterArt(fighter)} alt="" loading="lazy" /><b>{firstName(fighter)}</b>
    {on && <span className="play-face__mark" aria-hidden="true">{order || "✓"}</span>}
  </button>;
}

/** The Game sheet: one tile per open format, its edge in the format's colour. Choosing closes the sheet. */
function GameTiles({ modes, mode, onChoose }: { modes: OpenMode[]; mode: string; onChoose: (id: string) => void }) {
  const [focusId, setFocusId] = useState(mode);
  return <div className="play-game-tiles" role="radiogroup" aria-label="Games" onKeyDown={(event) => radioKeys(event, modes.map((m) => m.id), focusId, setFocusId)}>
    {modes.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === mode} tabIndex={m.id === focusId ? 0 : -1} data-id={m.id} data-mode={m.id}
      className={`play-game-tile${m.id === mode ? " is-on" : ""}`} onClick={() => onChoose(m.id)}>
      <b>{m.name}</b><small>{m.line}</small><span className="play-game-tile__who">{m.who}</span>{m.badge && <em className="play-phone-badge">{m.badge}</em>}
    </button>)}
  </div>;
}

/** The Fighter sheet: search, then every fighter as a portrait grid with the dice first; a team's order beneath. */
function FighterSheet(props: Props) {
  const [mysteryOpen, setMysteryOpen] = useState(false);
  const { tagMode, team } = props;
  return <div className="play-fighter-sheet">
    <label className="play-search play-phone-search"><span aria-hidden="true">⌕</span><input value={props.query} onChange={(event) => props.onQuery(event.target.value)} placeholder="Find a fighter or power" aria-label="Search fighters" /></label>
    {tagMode && <TeamSlots {...props} />}
    <ul className="play-face-grid" aria-label={tagMode ? "Fighters: pick three" : "Fighters: pick one"}>
      <li><button type="button" className="play-face is-dice" onClick={props.onRoll} aria-keyshortcuts="R"><Die /><b>{tagMode ? "Random team" : "Random"}</b></button></li>
      {props.fighters.map((fighter) => <li key={fighter.id}><FaceTile fighter={fighter} on={props.isPicked(fighter.id)} order={tagMode ? team.indexOf(fighter.id) + 1 : 0} onPick={() => props.onPick(fighter.id)} /></li>)}
      {props.mysteryCount > 0 && <li><button type="button" className="play-face is-more" aria-expanded={mysteryOpen} onClick={() => setMysteryOpen(!mysteryOpen)}><span aria-hidden="true">+{props.mysteryCount}</span><b>Still a mystery</b></button></li>}
    </ul>
    {!props.fighters.length && <p className="play-roster__empty">No fighter matches “{props.query}”. <button type="button" className="text-link" onClick={() => props.onQuery("")}>Clear the search</button></p>}
    {mysteryOpen && <p className="play-roster__mystery-note" role="status"><b>{props.mysteryCount} fighters are still a mystery.</b> Finish matches to earn Merit; the Collection shows the whole track. <button type="button" className="text-link" onClick={() => { window.location.hash = "#collection"; }}>Open the Collection →</button></p>}
    {props.notes}
    {props.savedTeams}
  </div>;
}

/** A team's three places: the first starts on the mat; tap another to make it the starter. */
function TeamSlots({ team, fighterById, onStarter }: Props) {
  return <ol className="play-phone-slots" aria-label={`Your team: ${team.length} of 3`}>{[0, 1, 2].map((slot) => {
    const fighter = team[slot] ? fighterById(team[slot]) : undefined;
    if (!fighter) return <li key={slot} className="play-phone-slot"><span aria-hidden="true">{slot + 1}</span><small>Empty</small></li>;
    return <li key={slot} className="play-phone-slot is-filled"><button type="button" onClick={() => onStarter(fighter.id)} aria-label={slot === 0 ? `${fighter.name} starts on the mat` : `Make ${fighter.name} the starter`} aria-current={slot === 0 ? "true" : undefined}>
      <img src={fighterArt(fighter)} alt="" /><small>{slot === 0 ? "Starts" : firstName(fighter)}</small>
    </button></li>;
  })}</ol>;
}

/** The other ways to play, and your replays, as one sideways row of chips. */
function Elsewhere({ specials, onReplays }: { specials: SpecialCard[]; onReplays: () => void }) {
  const access = useModeAccess();
  const open = specials.filter((special) => access.forPlayCard(special.id)?.open !== false);
  return <nav className="play-phone-more" aria-label="Other ways to play"><h2 className="play-phone-label">More ways to play</h2>
    <ul>{open.map((special) => <li key={special.id}><button type="button" className="play-phone-chip" onClick={special.onSelect}>{special.title}{special.badge ? <i>{special.badge}</i> : null}</button></li>)}
      <li><button type="button" className="play-phone-chip" onClick={onReplays}>Your replays</button></li></ul>
  </nav>;
}

export function PlayPhone(props: Props) {
  const { mode, onMode, tagMode, team, selected, launchLabel, disabled, onLaunch } = props;
  const modes = useOpenModes(props.formats);
  const recent = useRecentFighters(props.roster).filter((fighter) => fighter.id !== selected.id || tagMode);
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = () => setSheet(null);
  const current = modes.find((m) => m.id === mode) ?? modes[0];
  const power = fighterPowers(selected.rulesText)[0];
  const teamNames = team.map((id) => firstName(props.fighterById(id))).join(", ");
  const rules = props.rulesChanged.length ? props.rulesChanged.join(" · ") : "Standard rules";
  const [powerOpen, setPowerOpen] = useState(false);
  const missing = 3 - team.length;
  return <main className="playtest-shell playtest-shell--setup shell play-phone">
    <h1 className="play-phone__title">Choose your fight</h1>
    <section className="play-ticket-phone" aria-label="Your match">
      <span className="play-ticket-phone__tape" aria-hidden="true" />
      <div className="play-ticket-phone__art">
        {tagMode ? <span className="play-phone-team" aria-hidden="true">{[0, 1, 2].map((slot) => { const fighter = team[slot] ? props.fighterById(team[slot]) : undefined; return <span key={slot} className={`play-phone-team__slot${fighter ? " is-filled" : ""}`}>{fighter ? <img src={fighterArt(fighter)} alt="" /> : <b>{slot + 1}</b>}</span>; })}</span>
          : <CharacterCard fighter={selected as unknown as CharacterCardData} className="play-ticket-phone__card" lazy={false} />}
      </div>
      <div className="play-ticket-phone__who">
        <span className="play-phone-label">{tagMode ? `Your team · ${team.length} of 3` : "Your fighter"}</span>
        <b className={`play-ticket-phone__name${tagMode ? " is-team" : ""}`}>{tagMode ? (team.length ? teamNames : "Pick three") : firstName(selected)}</b>
        {!tagMode && power && <div className={`play-ticket-phone__ability${powerOpen ? " is-open" : ""}`}>
          <small className="play-ticket-phone__power" id="play-phone-power">{power.name ? <b>{power.name}. </b> : null}{power.text}</small>
          <button type="button" className="play-ticket-phone__info" aria-expanded={powerOpen} aria-controls="play-phone-power" aria-label={powerOpen ? "Show less of the fighter's power" : "Read the fighter's whole power"} onClick={() => setPowerOpen(!powerOpen)}><span aria-hidden="true">{powerOpen ? "−" : "i"}</span></button>
        </div>}
        <div className="play-ticket-phone__actions">
          <button type="button" className="play-phone-row is-compact" onClick={() => setSheet("fighter")} aria-haspopup="dialog">
            <b>{tagMode ? (team.length ? "Change team" : "Pick team") : "Change"}</b><span className="play-phone-row__go" aria-hidden="true">›</span>
          </button>
          <button type="button" className="play-phone-roll" onClick={props.onRoll} aria-label={tagMode ? "Random team" : "Random fighter"} aria-keyshortcuts="R" title="Random (R)"><Die /></button>
        </div>
      </div>
      {recent.length > 0 && !tagMode && <div className="play-ticket-phone__recent">
        <span className="play-phone-label" id="play-phone-recent">Recent</span>
        <ul aria-labelledby="play-phone-recent">{recent.map((fighter) => <li key={fighter.id}><button type="button" className="play-recent" onClick={() => props.onPick(fighter.id)} aria-label={`Pick ${fighter.name}`}><img src={fighterArt(fighter)} alt="" /></button></li>)}</ul>
      </div>}
      <div className="play-ticket-phone__rows">
        {modes.length > 1
          ? <button type="button" className="play-phone-row" onClick={() => setSheet("game")} aria-haspopup="dialog"><span className="play-phone-label">Game</span><b>{current?.name}</b><span className="play-phone-row__change" aria-hidden="true">Change</span></button>
          : <p className="play-phone-row is-static"><span className="play-phone-label">Game</span><b>{current?.name}</b></p>}
        {props.opponentCount && <label className="play-phone-count"><span><b>Computer opponents</b><small>{props.opponentCount.value + 1} fighters including you</small></span><select value={props.opponentCount.value} onChange={(event) => props.opponentCount?.change(Number(event.target.value))}>{[2, 3, 4, 5].map((count) => <option value={count} key={count}>{count}</option>)}</select></label>}
        <button type="button" className="play-phone-row" onClick={() => setSheet("rules")} aria-haspopup="dialog"><span className="play-phone-label">Rules</span><b>{rules}</b>{props.difficulty && <small className="play-phone-row__extra">{props.difficulty} opponent</small>}<span className="play-phone-row__change" aria-hidden="true">Change</span></button>
      </div>
      <CollectionMode />
    </section>
    {props.matchBrief}
    <div className="play-phone-launch">
    {disabled
      ? <button type="button" className="play-phone-fight is-waiting" disabled>{`Pick ${missing} more fighter${missing === 1 ? "" : "s"}`}</button>
      : <button type="button" className="button primary play-phone-fight" onClick={onLaunch}>Fight <span aria-hidden="true">→</span><span className="sr-only">: {launchLabel}</span></button>}
    </div>
    <Elsewhere specials={props.specials} onReplays={props.onReplays} />
    <PhoneSheet title="Pick a game" open={sheet === "game"} onClose={close}><GameTiles modes={modes} mode={mode} onChoose={(id) => { onMode(id); close(); }} /></PhoneSheet>
    <PhoneSheet title={tagMode ? "Pick your team" : "Pick your fighter"} open={sheet === "fighter"} onClose={close}><FighterSheet {...props} /></PhoneSheet>
    <PhoneSheet title="Rules & difficulty" open={sheet === "rules"} onClose={close}>{props.settingsPanel}</PhoneSheet>
  </main>;
}
