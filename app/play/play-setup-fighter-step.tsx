// Step 2 of the #play desk: pick a fighter, or a team of three for Tag Team and Boss Blitz. In a team format the picked
// team's slots come first, then the search, then the grid (LP-6), and the saved teams after it. Presentation only:
// SetupView (app/play/play-setup.tsx) owns the choices.
import { useState, type ReactNode } from "react";
import { CharacterCard, type CharacterCardData } from "../cards/character-card";
import { FighterTile, MysteryTile, RandomButton, SignatureAbility, fighterArt, type SetupFighter } from "./play-setup-parts";
import "./play-setup-steps.css";

type Mystery = { character: SetupFighter; hint: string };

type FighterStepProps = {
  formatTitle: string;
  tagMode: boolean;
  team: string[];
  selected: SetupFighter;
  fighters: SetupFighter[];
  mystery: Mystery[];
  /** "12 ready · 8 still a mystery": how many are hidden, or null when the whole roster is open. */
  hiddenCount: number | null;
  query: string;
  onQuery: (query: string) => void;
  onRoll: () => void;
  motion: string;
  isPicked: (id: string) => boolean;
  onPick: (id: string) => void;
  /** Make a team member the starter (the first slot). */
  onStarter: (id: string) => void;
  fighterById: (id: string) => SetupFighter | undefined;
  savedTeams: ReactNode;
  /** A note about the picked team, under its slots (Boss Blitz: the folds-under-pressure line). */
  teamNote?: ReactNode;
  onNext: () => void;
};

/** The team's three slots: the starter, then the bench. Tap a face to start with it, × to take it out. */
function TeamSlots({ team, fighterById, onStarter, onPick }: Pick<FighterStepProps, "team" | "fighterById" | "onStarter" | "onPick">) {
  return <div className="play-slots play-slots--lead" role="group" aria-label="Your team">
    <span className="play-label">Your team · {team.length} / 3</span>
    <ol>{[0, 1, 2].map((slot) => {
      const id = team[slot];
      const card = id ? fighterById(id) : undefined;
      return <li key={slot} className={`play-slot${card ? " is-filled" : ""}${slot === 0 && card ? " is-starter" : ""}`}>{card ? <>
        <button type="button" className="play-slot__face" onClick={() => onStarter(card.id)} aria-label={slot === 0 ? `${card.name} starts on the mat` : `Make ${card.name} the starter`}><img src={fighterArt(card)} alt="" /><span><b>{card.name}</b><small>{slot === 0 ? "Starts" : "Bench · tap to start"}</small></span></button>
        <button type="button" className="play-slot__remove" onClick={() => onPick(card.id)} aria-label={`Remove ${card.name} from the team`}>×</button>
      </> : <span className="play-slot__empty">{slot === 0 ? "Starter" : `Bench ${slot}`}</span>}</li>;
    })}</ol>
  </div>;
}

export function FighterStep(props: FighterStepProps) {
  const { tagMode, team, selected, fighters, mystery, query, onQuery } = props;
  const [mysteryNote, setMysteryNote] = useState<string | null>(null);
  const missing = 3 - team.length;
  return <section className={`play-desk__grid${tagMode ? " is-team" : ""}`} aria-label={`${props.formatTitle} fighters`}>
    <div className="play-roster">
      {tagMode && <TeamSlots team={team} fighterById={props.fighterById} onStarter={props.onStarter} onPick={props.onPick} />}
      {tagMode && props.teamNote}
      <div className="play-roster__tools">
        <RandomButton label={tagMode ? "Random team" : "Random fighter"} hint={tagMode ? "Roll three fighters" : "Let the dice decide"} onRoll={props.onRoll} motion={props.motion} />
        <label className="play-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Find a fighter or power" aria-label="Search fighters" /></label>
        <span className="play-roster__count" aria-live="polite">{fighters.length} ready{props.hiddenCount !== null ? ` · ${props.hiddenCount} still a mystery` : ""}</span>
      </div>
      <div className="play-roster__grid" role="group" aria-label={tagMode ? "Fighters: pick three" : "Fighters: pick one"}>
        {fighters.map((character) => <FighterTile key={character.id} fighter={character} picked={props.isPicked(character.id)} order={tagMode ? team.indexOf(character.id) + 1 : undefined} onPick={() => props.onPick(character.id)} />)}
        {mystery.map(({ character, hint }) => <MysteryTile key={character.id} fighter={character} hint={hint} onReveal={(text) => setMysteryNote(`${text}. Finish matches to earn Merit; the Collection shows the whole track.`)} />)}
      </div>
      {mysteryNote && <p className="play-roster__mystery-note" role="status"><b>Mystery fighter.</b> {mysteryNote} <button type="button" className="text-link" onClick={() => { window.location.hash = "#collection"; }}>Open the Collection →</button></p>}
      {!fighters.length && <p className="play-roster__empty">No fighter matches “{query}”. <button type="button" className="text-link" onClick={() => onQuery("")}>Clear the search</button></p>}
      {tagMode && props.savedTeams}
    </div>
    <aside className="play-ticket" aria-label="Your fight card">
      <article className="play-dossier" key={selected.id}>
        <CharacterCard fighter={selected as unknown as CharacterCardData} className="play-dossier__card" lazy={false} />
        <div className="play-dossier__head"><span className="play-label">{tagMode ? "Last picked" : "Your fighter"}</span><h2>{selected.name}</h2></div>
      </article>
      <SignatureAbility key={`sig-${selected.id}`} fighter={selected} />
      <button type="button" className="button primary play-step-next" disabled={tagMode && missing > 0} onClick={props.onNext}>{tagMode && missing > 0 ? `Pick ${missing} more fighter${missing === 1 ? "" : "s"}` : "Next: rules & difficulty"} <span aria-hidden="true">→</span></button>
    </aside>
  </section>;
}
