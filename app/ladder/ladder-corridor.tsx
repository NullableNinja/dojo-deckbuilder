// The corridor on the stage (engine/ladder/corridor.mjs): between a half floor and the floor above, roll two dice and
// keep one, and at a corridor event take its gamble or walk away. Story's dice tray look (app/story/story-die.tsx, the
// paper die, painted with Story's d6) and its motion tiers (useFx): the dice tumble for a moment, and under reduced motion the faces show at
// once. Every face is the engine's seeded roll; this file only shows it and calls back. A gamble's die is never shown
// before the roll is filed, so a reload cannot undo a loss. Part of the Ladder's lazy route chunk, never Home's first paint.
import { useEffect, useId, useRef, useState } from "react";
import { PaperDie } from "../story/story-die";
import { useFx } from "../ui/fx/use-fx";
import { chooseCorridor, corridorFor, directLadderChoice, pettyCash, type FieldRun } from "./ladder-run";
import { CORRIDOR } from "../../engine/ladder/corridor.mjs";
import { cashWords } from "./ladder-stops-ui";
import { focusGambleHeading, type CorridorPhase } from "./corridor-focus";
import "./ladder-corridor.css";
import paintedD6 from "../assets/story/pieces/die-d6.webp?url&no-inline";

const TUMBLE_MS = 650;
const faceRange = (faces: number[]) => (faces.length > 1 ? `${faces[0]}–${faces.at(-1)}` : String(faces[0]));

/** What each face pays, from the data: "1–2 First-aid cart: Heal 3 HP." */
function CorridorKey() {
  return <ul className="lcorridor-key" aria-label="What each face pays">
    {CORRIDOR.outcomes.map((outcome) => <li key={outcome.id}><b>{faceRange(outcome.faces)}</b><span>{outcome.label}</span><small>{outcome.text}</small></li>)}
  </ul>;
}

/** A short tumble (none under reduced motion), then `done`. Cleared if the panel goes first. */
function useTumble() {
  const fx = useFx();
  const [tumbling, setTumbling] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const tumble = (done: () => void) => {
    if (!fx.animate) { done(); return; }
    setTumbling(true);
    timer.current = window.setTimeout(() => { setTumbling(false); done(); }, fx.ms(TUMBLE_MS));
  };
  return { tumbling, tumble };
}

function KeepTray({ run, dice, choices, autopilot, save }: { run: FieldRun; dice: number[]; choices: NonNullable<ReturnType<typeof corridorFor>>["choices"]; autopilot: boolean; save: (next: FieldRun) => void }) {
  const [rolled, setRolled] = useState(false);
  const { tumbling, tumble } = useTumble();
  const hintId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (rolled) keepRef.current?.focus({ preventScroll: true }); }, [rolled]);
  if (autopilot) return <p className="lcorridor-auto" role="status">Auto is rolling and keeping the best die…</p>;
  if (!rolled) return <div className="lcorridor-tray">
    <div className="lcorridor-dice" aria-hidden="true">{dice.map((_, index) => <PaperDie key={index} value={null} idle={!tumbling} tumbling={tumbling} image={tumbling ? paintedD6 : undefined} />)}</div>
    <button type="button" className="button primary lcorridor-roll" disabled={tumbling} onClick={() => tumble(() => setRolled(true))}>{tumbling ? "Rolling…" : "Roll two dice"}</button>
  </div>;
  return <div className="lcorridor-tray">
    <p className="lcorridor-hint" id={hintId}>Keep one die. The other is set aside.</p>
    <div className="lcorridor-keeps" role="group" aria-describedby={hintId}>
      {choices.map((choice, index) => <button key={index} ref={index === 0 ? keepRef : undefined} type="button" className="lcorridor-keep"
        aria-label={`Keep the ${choice.face}: ${choice.title}. ${choice.text}`}
        onClick={() => save(directLadderChoice(run, chooseCorridor(run, index)))}>
        <PaperDie value={dice[index]} image={paintedD6} />
        <span><b>{choice.title}</b><small>{choice.text}</small></span>
      </button>)}
    </div>
  </div>;
}

function GambleTray({ run, corridor, autopilot, costId, save }: { run: FieldRun; corridor: Extract<NonNullable<ReturnType<typeof corridorFor>>, { phase: "gamble" }>; autopilot: boolean; costId: string; save: (next: FieldRun) => void }) {
  const { gamble, choices } = corridor;
  const { tumbling, tumble } = useTumble();
  const [roll, walk] = choices;
  const short = roll.disabled ? (gamble.price.cash !== undefined ? `You have ${cashWords(pettyCash(run))}.` : `You have ${run.hp} HP: paying would leave you on nothing.`) : "";
  // The roll is filed when the tumble ends; the next stop's notice shows the face and what it paid.
  const rollIt = () => tumble(() => save(directLadderChoice(run, chooseCorridor(run, 0))));
  return <div className="lcorridor-tray">
    <p className="lcorridor-cost" id={costId}><b>{gamble.cost}</b> {gamble.odds}</p>
    {autopilot ? <p className="lcorridor-auto" role="status">Auto is deciding whether to roll…</p> : <>
      <div className="lcorridor-dice" aria-hidden="true"><PaperDie value={null} idle={!tumbling} tumbling={tumbling} image={tumbling ? paintedD6 : undefined} /></div>
      <div className="lcorridor-actions">
        <button type="button" className="button primary lcorridor-roll" disabled={roll.disabled || tumbling} aria-describedby={short ? "lcorridor-short" : undefined} onClick={rollIt}>{tumbling ? "Rolling…" : roll.label}</button>
        <button type="button" className="button ghost" disabled={tumbling} onClick={() => save(directLadderChoice(run, chooseCorridor(run, 1)))}>{walk.label}</button>
      </div>
      {short && <p className="lcorridor-short" id="lcorridor-short">{short}</p>}
    </>}
  </div>;
}

/** The corridor stop: its two dice to roll and keep, or the corridor event it drew. */
export default function CorridorPanel({ run, autopilot, save }: { run: FieldRun; autopilot: boolean; save: (next: FieldRun) => void }) {
  const corridor = corridorFor(run);
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const phase: CorridorPhase = corridor?.phase ?? null;
  const shownPhase = useRef(phase);
  // Keeping a 3 or 4 removes the focused Keep button: the gamble's heading takes focus, read with its story and cost.
  useEffect(() => {
    if (focusGambleHeading(shownPhase.current, phase, autopilot)) headingRef.current?.focus();
    shownPhase.current = phase;
  }, [phase, autopilot]);
  if (!corridor) return null;
  const gamble = corridor.phase === "gamble" ? corridor : null;
  return <section className={`lcorridor${autopilot ? " is-autopilot" : ""}`} aria-labelledby={titleId}>
    <span className="eyebrow">{gamble ? `Corridor event · kept ${gamble.kept}` : "Corridor · between floors"}</span>
    <h2 id={titleId} ref={headingRef} tabIndex={-1} aria-describedby={gamble ? `${titleId}-body ${titleId}-cost` : undefined}>{gamble ? gamble.gamble.title : "Roll two, keep one"}</h2>
    {gamble ? <p className="lcorridor-body" id={`${titleId}-body`}>{gamble.gamble.body}</p> : <CorridorKey />}
    {corridor.phase === "gamble"
      ? <GambleTray run={run} corridor={corridor} autopilot={autopilot} costId={`${titleId}-cost`} save={save} />
      : <KeepTray key={`${run.id}:${run.stop}`} run={run} dice={corridor.dice} choices={corridor.choices} autopilot={autopilot} save={save} />}
    <p className="lcorridor-note">Everything here stays in this run. Petty Cash is never Merit.</p>
  </section>;
}
