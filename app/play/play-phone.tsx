// #play on a phone: the whole match on one screen, as a ticket. Your fighter's Character card (decision 283) and first
// power, a Change and a dice button; the Game and Rules rows; one big Fight. Each Change opens a bottom sheet (a native
// modal dialog: focus kept inside, Escape closes, focus returns to the button that opened it). A closed mode is never
// drawn (decision 287): with one game open, Game is a plain row. Presentation only: SetupView (playtest.tsx) owns the
// choices and starts the match; wider screens keep the three-step desk (app/play/play-stepper.tsx).
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { setupMeritPreview, useCareerSummary } from "../career/career-ui";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { characterModel, characterSpeech, characterStats } from "../cards/character-card-model";
import { fighterPowers } from "../mat/fighter-abilities";
import { useModalDialog } from "../ui/modal-dialog";
import { useBackCloses } from "../shell/use-back-closes";
import { useModeAccess } from "./mode-gate";
import { fighterArt, type SetupFighter } from "./play-setup-parts";
import { FighterFace, FighterSearch, type PhoneFighter } from "./play-phone-fighters";
import { ModeButton, useOpensAt } from "./mode-link";
import { navigate } from "../shell/routing";
import { DIFFICULTIES, type Difficulty } from "./play-setup-settings";
import { PLAIN, type FormatCard, type SpecialCard } from "./play-stepper";
import { useArchivedMatches } from "../replay/replay-archive";
import { CollectionRow } from "./collection-mode";
import { TaskDot } from "../ui/task-dot";
import { useTaskDots } from "../today/use-open-tasks";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./play-phone.css";

type Fighter = PhoneFighter;
type Props = {
  formats: FormatCard[]; mode: string; onMode: (id: string) => void; specials: SpecialCard[];
  fighters: Fighter[]; roster: Fighter[]; mysteryCount: number; nextUnlock: string | null; selected: Fighter; tagMode: boolean; team: string[];
  isPicked: (id: string) => boolean; onPick: (id: string) => void; onRoll: () => void; onMove: (index: number, step: -1 | 1) => void;
  fighterById: (id: string) => Fighter | undefined; query: string; onQuery: (query: string) => void;
  savedTeams: ReactNode; notes: ReactNode; matchBrief?: ReactNode;
  rulesChanged: string[]; difficulty: Difficulty | null; opponents: { value: number; onChange: (value: number) => void } | null; settingsPanel: ReactNode;
  startLabel: string; disabled: boolean; onLaunch: () => void; motion: string;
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
export function PhoneSheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(ref, open);
  useBackCloses(`play-sheet:${titleId}`, open, onClose);
  return <dialog ref={ref} className="play-sheet" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    {open && <div className="play-sheet__paper">
      <header className="play-sheet__head"><h2 id={titleId}>{title}</h2><button type="button" className="play-sheet__done" onClick={onClose}>Done</button></header>
      <div className="play-sheet__body">{children}</div>
    </div>}
  </dialog>;
}

const Die = () => <span className="play-phone-die" aria-hidden="true"><i /><i /><i /><i /><i /></span>;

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
  const [compare, setCompare] = useState(false);
  const grid = useId();
  const { tagMode, team } = props;
  const selection = tagMode ? team.map((id) => props.fighterById(id)?.name).filter(Boolean).join(", ") : props.selected.name;
  return <div className="play-fighter-sheet">
    <p className="sr-only" role="status">{selection ? `Selected: ${selection}` : "No fighters selected."}</p>
    <FighterSearch count={props.fighters.length} query={props.query} onQuery={props.onQuery} />
    {tagMode && <TeamSlots {...props} />}
    {props.fighters.length > 0 && <>
      <button type="button" className="button ghost play-compare" aria-pressed={compare} aria-controls={grid} onClick={() => setCompare(!compare)}>{compare ? "Hide fighter details" : "Compare fighter details"}</button>
      <ul id={grid} className={`play-face-grid${compare ? " is-comparing" : ""}`} aria-label={tagMode ? "Fighters: pick three" : "Fighters: pick one"}>
        {!props.query.trim() && <li><button type="button" className="play-face is-dice" onClick={props.onRoll} aria-keyshortcuts="R"><Die /><b>{tagMode ? "Random team" : "Random"}</b></button></li>}
        {props.fighters.map((fighter) => <li key={fighter.id}><FighterFace fighter={fighter} on={props.isPicked(fighter.id)} order={tagMode ? team.indexOf(fighter.id) + 1 : 0} compare={compare} onPick={() => props.onPick(fighter.id)} /></li>)}
      </ul>
    </>}
    {props.mysteryCount > 0 && <button type="button" className="button ghost play-mystery" aria-expanded={mysteryOpen} onClick={() => setMysteryOpen(!mysteryOpen)}>{props.mysteryCount} fighters to unlock</button>}
    {mysteryOpen && props.mysteryCount > 0 && <p className="play-roster__mystery-note" role="status">{props.nextUnlock && <b>Next: {props.nextUnlock}. </b>}<ModeButton route={{ page: "collection", tab: "unlocks" }} className="text-link">See fighter unlocks →</ModeButton></p>}
    {props.notes}
    {props.savedTeams}
  </div>;
}

const TEAM_PLACES = ["Starter", "Bench 1", "Bench 2"];
function TeamSlots({ team, fighterById, onMove }: Props) {
  return <ol className="play-phone-slots" aria-label={`Your team: ${team.length} of 3`}>{TEAM_PLACES.map((place, index) => {
    const fighter = team[index] ? fighterById(team[index]) : undefined;
    return <li key={fighter?.id ?? place} className={`play-phone-slot${fighter ? " is-filled" : ""}`}>
      <small>{place}</small>
      {fighter ? <>
        <img src={fighterArt(fighter)} alt="" /><b>{fighter.name}</b>
        <div className="play-phone-slot__moves">
          <button type="button" aria-disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`Move ${fighter.name} earlier`}>↑</button>
          <button type="button" aria-disabled={index >= team.length - 1} onClick={() => onMove(index, 1)} aria-label={`Move ${fighter.name} later`}>↓</button>
        </div>
      </> : <span>Empty</span>}
    </li>;
  })}</ol>;
}

/** Other modes and replays, as one grid of cards, every mode in view; like a closed mode, closed replays stay off it. */
function Elsewhere({ specials }: { specials: SpecialCard[] }) {
  const access = useModeAccess(), dots = useTaskDots();
  const open = specials.filter((special) => access.forPlayCard(special.id)?.open !== false);
  const replaysOpen = useOpensAt({ page: "replay" }) === null;
  return <nav className="play-phone-more" aria-label="Other ways to play">
    <header><h2 className="play-phone-label">More ways to play</h2></header>
    <div className="play-phone-more__grid"><ul>{open.map((special) => <li key={special.id}><button type="button" className="play-phone-chip" onClick={special.onSelect}><span className="play-phone-chip__title">{special.title}{special.badge ? <i>{special.badge}</i> : null}</span>{special.group === "today" && <small>{special.kicker}</small>}{special.place && <TaskDot tasks={dots(special.place)} />}</button></li>)}
      {replaysOpen && <li><button type="button" className="play-phone-chip" onClick={() => navigate({ page: "replay" })}>Your replays</button></li>}</ul></div>
  </nav>;
}

/** The fighter's power, clipped to two lines; a chevron beside it opens the rest, as an app's disclosure does (app-feel P2, P3). */
function FighterAbility({ power, powerOpen, onToggle }: { power: ReturnType<typeof fighterPowers>[number]; powerOpen: boolean; onToggle: () => void }) {
  return <div className={`play-ticket-phone__ability${powerOpen ? " is-open" : ""}`}>
          <small className="play-ticket-phone__power" id="play-phone-power">{power.name ? <b>{power.name}. </b> : null}{power.text}</small>
          <button type="button" className="play-ticket-phone__info" aria-expanded={powerOpen} aria-controls="play-phone-power" aria-label="Full ability" onClick={onToggle}><span aria-hidden="true">⌄</span></button>
        </div>;
}

/** One-tap picks of the fighters played lately. */
function RecentFighters({ recent, selectedId, onPick }: { recent: Fighter[]; selectedId: string; onPick: (id: string) => void }) {
  return <div className="play-ticket-phone__recent">
        <span className="play-phone-label" id="play-phone-recent">Recent</span>
        <ul aria-labelledby="play-phone-recent">{recent.map((fighter) => <li key={fighter.id}><button type="button" className="play-recent" onClick={() => onPick(fighter.id)} aria-label={`Pick ${fighter.name}`} aria-pressed={selectedId === fighter.id}><img src={fighterArt(fighter)} alt="" /><span>{firstName(fighter)}</span></button></li>)}</ul>
      </div>;
}

/** The match ticket: who fights, in which game, under which rules, with which cards (each row opens its sheet). */
function MatchTicket({ props, modes, onSheet }: { props: Props; modes: OpenMode[]; onSheet: (sheet: Sheet) => void }) {
  const { mode, tagMode, team, selected } = props;
  const recent = useRecentFighters(props.roster);
  const opponentsLabel = useId();
  const current = modes.find((m) => m.id === mode) ?? modes[0];
  const power = fighterPowers(selected.rulesText)[0];
  const teamNames = team.map((id) => firstName(props.fighterById(id))).join(", ");
  const rules = props.rulesChanged.length ? props.rulesChanged.join(" · ") : "Standard rules";
  const summary = useCareerSummary();
  const merit = props.difficulty && summary && !summary.openDojo ? setupMeritPreview(mode, props.difficulty) : null;
  const [powerOpen, setPowerOpen] = useState(false);
  return <section className="play-ticket-phone" aria-label="Your match">
      <span className="play-ticket-phone__tape" aria-hidden="true" />
      {/* The fighter's card is a picture here: its name, ability and stats are read beside it at full size. */}
      <div className="play-ticket-phone__art" aria-hidden={tagMode ? undefined : true}>
        {tagMode ? <span className="play-phone-team" aria-hidden="true">{[0, 1, 2].map((slot) => { const fighter = team[slot] ? props.fighterById(team[slot]) : undefined; return <span key={slot} className={`play-phone-team__slot${fighter ? " is-filled" : ""}`}>{fighter ? <img src={fighterArt(fighter)} alt="" /> : <b>{slot + 1}</b>}</span>; })}</span>
          : <CharacterCard fighter={selected as unknown as CharacterCardData} className="play-ticket-phone__card" lazy={false} />}
      </div>
      <div className="play-ticket-phone__who">
        <span className="play-phone-label">{tagMode ? `Your team · ${team.length} of 3` : "Your fighter"}</span>
        <b className={`play-ticket-phone__name${tagMode ? " is-team" : ""}`} aria-live="polite">{tagMode ? (team.length ? teamNames : "Pick three") : firstName(selected)}</b>
        {/* The hidden card's whole description (every power, not only the first the ability row shows) for screen readers. */}
        {!tagMode && <span className="sr-only">{characterSpeech(selected as unknown as CharacterCardData, characterModel(selected as unknown as CharacterCardData))}</span>}
        {!tagMode && <span className="play-ticket-phone__stats" aria-hidden="true">{characterStats(selected as unknown as CharacterCardData).map((stat) => <span key={stat.word}>{stat.value} {stat.word}</span>)}</span>}
        {!tagMode && power && <FighterAbility power={power} powerOpen={powerOpen} onToggle={() => setPowerOpen(!powerOpen)} />}
        <div className="play-ticket-phone__actions">
          <button type="button" className="play-phone-row is-compact" onClick={() => onSheet("fighter")} aria-haspopup="dialog">
            <b>{tagMode ? (team.length ? "Change team" : "Pick team") : "Change fighter"}</b><span className="play-phone-row__go" aria-hidden="true">›</span>
          </button>
          <button type="button" className="play-phone-roll" onClick={props.onRoll} aria-label={tagMode ? "Random team" : "Random fighter"} aria-keyshortcuts="R" title="Random (R)"><Die /><span>Random</span></button>
        </div>
      </div>
      {recent.length > 0 && !tagMode && <RecentFighters recent={recent} selectedId={selected.id} onPick={props.onPick} />}
      <div className="play-ticket-phone__rows">
        {modes.length > 1
          ? <button type="button" className="play-phone-row" onClick={() => onSheet("game")} aria-haspopup="dialog"><span className="play-phone-label">Game</span><b>{current?.name}</b><span className="play-phone-row__go" aria-hidden="true">›</span></button>
          : <p className="play-phone-row is-static"><span className="play-phone-label">Game</span><b>{current?.name}</b></p>}
        <button type="button" className="play-phone-row" onClick={() => onSheet("rules")} aria-haspopup="dialog"><span className="play-phone-label">Rules</span><b>{rules}</b>{props.difficulty && <small className="play-phone-row__extra">{DIFFICULTIES[props.difficulty].label} opponent{merit && <span> · {merit.lossMerit}–{merit.winMerit} base Merit</span>}</small>}<span className="play-phone-row__go" aria-hidden="true">›</span></button>
        {props.opponents && <div className="play-phone-row play-phone-opponents"><label className="play-phone-label" htmlFor={opponentsLabel}>Opponents</label><select id={opponentsLabel} value={props.opponents.value} onChange={(event) => props.opponents?.onChange(Number(event.target.value))}>{[2, 3, 4, 5].map((count) => <option key={count} value={count}>{count} computer opponents</option>)}</select><small className="play-phone-row__extra">{props.opponents.value + 1} fighters including you</small></div>}
        <CollectionRow />
      </div>
  </section>;
}

/** #play on a phone. Its h1 is for screen readers only: the app bar already names the game being set up (app-feel P1). */
export function PlayPhone(props: Props) {
  const { mode, onMode, tagMode, team, startLabel, disabled, onLaunch } = props;
  const modes = useOpenModes(props.formats);
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = () => setSheet(null);
  const missing = 3 - team.length;
  // On a phone held upright the page is one screen (mobile app-feel #1): Start is its action row, the ticket and the
  // other ways to play scroll above it. Elsewhere (sideways, a portrait tablet) the screen passes through and Start is
  // pinned above the bar (play-phone.css). One tree in both modes, so a turned phone keeps the ticket, its open
  // ability and the focus.
  const screen = usePfScreen();
  const ticket = <MatchTicket props={props} modes={modes} onSheet={setSheet} />;
  const launch = <div className="play-phone-launch">
    {disabled
      ? <button type="button" className="play-phone-fight is-waiting" aria-haspopup="dialog" onClick={() => setSheet("fighter")}>{`Pick ${missing} more fighter${missing === 1 ? "" : "s"}`}</button>
      : <button type="button" className="button primary play-phone-fight" onClick={onLaunch}>{startLabel} <span aria-hidden="true">→</span></button>}
  </div>;
  return <main className={`playtest-shell playtest-shell--setup shell play-phone${screen ? " is-screen" : ""}`}>
    <h1 className="sr-only">Choose your fight</h1>
    <PfScreen action={launch}>{ticket}{props.matchBrief}<Elsewhere specials={props.specials} /></PfScreen>
    <PhoneSheet title="Pick a game" open={sheet === "game"} onClose={close}><GameTiles modes={modes} mode={mode} onChoose={(id) => { onMode(id); close(); }} /></PhoneSheet>
    <PhoneSheet title={tagMode ? "Pick your team" : "Pick your fighter"} open={sheet === "fighter"} onClose={close}><FighterSheet {...props} /></PhoneSheet>
    <PhoneSheet title="Rules & difficulty" open={sheet === "rules"} onClose={close}>{props.settingsPanel}</PhoneSheet>
  </main>;
}
