// The dice in the thumb zone (framework S4/S5, SM2-034/039/040/177): Roll (and which pair of the tray to throw, when
// there is a choice), then the two dice with each result beside its die and the space it would land on, lit on the
// board. Keep one; nudge it or pocket the other while you have tokens; reroll both. Every action is one the engine
// listed (legalActions); where a die lands is the engine's own answer (saga-view landingOf).
import { useEffect, useRef, useState, type RefObject } from "react";
import { SpaceGlyph } from "./story-board";
import { spaceName, type Decision, type KeepChoice, type RunAction } from "./story-view.ts";
import { sagaStoryArt } from "./story-assets";
import "./story-controls.css";

type Space = { id: string; kind: string; label?: string | null };

function DieFace({ die, value, label = null, tumbling = false, small = false }: { die: string; value: number | null; label?: string | null; tumbling?: boolean; small?: boolean }) {
  const image = sagaStoryArt("pieces", `die-${die}`);
  return <span className={`saga-die${tumbling ? " is-tumbling" : ""}${value === null ? " is-wheel" : ""}${image ? " is-painted" : ""}${small ? " is-small" : ""}`} aria-hidden="true">
    {image && <img src={image} data-board-piece={`die-${die}`} alt="" width={320} height={320} />}
    {tumbling ? <i>?</i> : value !== null ? <i>{value}</i> : <small>{label ?? "Wheel"}</small>}
  </span>;
}

const stopWords = (stop: string) => (stop === "halt" ? "story stop first" : stop === "gate" ? "stops at the gate" : stop === "branch" ? "then choose a way" : "");

/** Auto-play in the dock (framework §7): whether it is moving the run now, and whether it steers. Its control is the
 * Autopilot (app/story/story-autopilot.tsx), which stays in the dock whatever the dice show. */
type DockAuto = { steer: boolean; running: boolean };

export function SagaDice({ decision, pocket: pocketed = [], pocketNames = [], dieName, trayName, trayText, space, tumbling, busy, onAct, onFocusKeep, auto }: {
  decision: Extract<Decision, { kind: "roll" } | { kind: "keep" }>;
  /** The pocketed dice's values (describe().strip.pocket), by pocket index. */
  pocket?: (number | null)[];
  pocketNames?: string[];
  /** A die's printed name by id, and the die at a tray position. */
  dieName: (id: string) => string;
  trayName: (index: number) => string;
  trayText?: (index: number) => string | undefined;
  space: (id: string) => Space | undefined;
  /** The dice are tumbling (the throw is shown, its faces not yet): nothing can be pressed. */
  tumbling: boolean;
  busy: boolean;
  onAct: (action: RunAction) => void;
  /** The keep under the finger or the keyboard, so the board lights its landing brighter. */
  onFocusKeep: (index: number | null) => void;
  auto?: DockAuto;
}) {
  const [pocket, setPocket] = useState(false);
  const [pocketReset, setPocketReset] = useState(false);
  const dock = useRef<HTMLElement>(null);
  useKeepFocusInDock(dock, !busy && !tumbling, decision.kind);
  if (decision.kind === "roll") {
    return <section ref={dock} className="saga-dice" aria-label="Dice">
      <p className="saga-dice-hint">{decision.companions.length
        ? `Roll two dice; your ${decision.companions.map((index) => trayName(index)).join(" and ")} lands with them. Keep one. Nothing can be pocketed this turn.`
        : "Roll two dice, then keep one. Both landing spaces light up before you choose."}</p>
      {decision.pockets.length > 0 && <div className="saga-dice-row">{decision.pockets.map((index) => <button key={index} type="button" className="saga-ghost saga-pocketed" disabled={busy} onClick={() => onAct({ type: "usePocket", index })}>
        <DieFace die="pocket" value={pocketed[index] ?? null} label="?" small />Use saved {pocketNames[index] ?? "die"}{pocketed[index] !== null && pocketed[index] !== undefined ? ` (${pocketed[index]})` : ""}
      </button>)}</div>}
      {auto?.running ? <p className="saga-dice-auto" role="status">Autopilot is rolling…</p> : <PairPicker pairs={decision.pairs} busy={busy} dieName={trayName} dieText={trayText} onRoll={(pair) => { setPocketReset(false); onAct({ type: "roll", pair }); }} />}
    </section>;
  }
  const keepAction = (keep: KeepChoice, action = keep.action) => {
    setPocket(false);
    setPocketReset(false);
    onAct({ ...action, pocket: pocket && keep.canPocket });
  };
  return <section ref={dock} className="saga-dice" aria-label="Pick a die to keep">
    <p className="saga-dice-hint" id="saga-keep-hint">{tumbling ? "Rolling…" : auto?.running ? (auto.steer ? "Autopilot is choosing the path…" : "Same move either way: keeping…") : "Keep one die. Both landing spaces are lit on the board."}</p>
    <div className="saga-keeps" role="group" aria-describedby="saga-keep-hint">
      {decision.keeps.map((keep) => {
        const at = keep.landing.at ? space(keep.landing.at) : undefined;
        const where = at ? at.label ?? spaceName(at.kind) : "no move";
        const extra = stopWords(keep.landing.stop);
        const saved = pocket && keep.canPocket ? decision.keeps.find(({ index }) => index !== keep.index) : undefined;
        if (keep.faces.length && !tumbling) return <FacePicker key={keep.index} keep={keep} dieName={dieName} space={space} busy={busy} onKeep={(action) => keepAction(keep, action)} onFocusKeep={onFocusKeep} />;
        return <div className="saga-keep" key={keep.index} onPointerEnter={() => onFocusKeep(keep.index)} onPointerLeave={() => onFocusKeep(null)}>
          <button type="button" className="saga-keep-main" disabled={busy || tumbling} onFocus={() => onFocusKeep(keep.index)} onBlur={() => onFocusKeep(null)} onClick={() => keepAction(keep)}
            aria-label={tumbling ? "Rolling" : `Keep the ${dieName(keep.die)}: ${keep.steps ?? keep.label ?? ""}, lands on ${where}${extra ? `, ${extra}` : ""}${saved ? `. Save the ${dieName(saved.die)} (${saved.steps ?? ""}) for later` : ""}`}>
            <DieFace die={keep.die} value={keep.steps} label={keep.label} tumbling={tumbling} />
            {!tumbling && <span className="saga-keep-to"><b>{where}</b><small>{dieName(keep.die)}{extra && ` · ${extra}`}</small></span>}
          </button>
          {keep.nudged.length > 0 && !tumbling && <span className="saga-nudges">
            {keep.nudged.map(({ amount, landing }) => {
              const at = landing.at ? space(landing.at) : undefined;
              const destination = at ? at.label ?? spaceName(at.kind) : stopWords(landing.stop) || "no move";
              const kept = keep.steps === null ? keep.label : keep.steps + amount;
              return <button key={amount} type="button" disabled={busy} onClick={() => keepAction(keep, { ...keep.action, nudge: amount })}
                aria-label={`Nudge ${amount < 0 ? "down" : "up"} one and keep ${kept}. ${destination}.`}>
                <b>{amount < 0 ? "−1" : "+1"} · Keep {kept}</b><small>{destination}</small>
              </button>;
            })}
          </span>}
          {pocket && !keep.canPocket && <small className="saga-dice-limit">The other die cannot be pocketed.</small>}
        </div>;
      })}
    </div>
    <div className="saga-dice-row">
      {decision.reroll && <button type="button" className="saga-ghost" disabled={busy || tumbling} aria-label="Reroll both dice, 1 token" onClick={() => { setPocketReset(pocket); setPocket(false); onAct({ type: "reroll" }); }}>Reroll · 1 token</button>}
      {decision.pocketRoom && <label className="saga-check"><input type="checkbox" checked={pocket} disabled={busy || tumbling} onChange={(event) => { setPocketReset(false); setPocket(event.target.checked); }} /><span>Save the other die for later</span></label>}
      {pocketReset && <span className="sr-only" role="status">Both dice rerolled. The save-for-later selection was cleared.</span>}
    </div>
  </section>;
}

/** A die whose face the player picks (a Loaded die): one button per face, each naming where it lands. */
function FacePicker({ keep, dieName, space, busy, onKeep, onFocusKeep }: { keep: KeepChoice; dieName: (id: string) => string; space: (id: string) => Space | undefined; busy: boolean; onKeep: (action: RunAction) => void; onFocusKeep: (index: number | null) => void }) {
  const faceArt = sagaStoryArt("pieces", `die-${keep.die}`);
  return <div className="saga-keep is-faces" role="group" aria-label={`${dieName(keep.die)}: pick its face`} onPointerEnter={() => onFocusKeep(keep.index)} onPointerLeave={() => onFocusKeep(null)}>
    <span className="saga-faces-name">{faceArt && <img src={faceArt} data-board-piece={`die-${keep.die}`} alt="" width={22} height={22} />}{dieName(keep.die)}: pick a face</span>
    <span className="saga-faces">
      {keep.faces.map((face) => {
        const at = face.landing.at ? space(face.landing.at) : undefined;
        const where = at ? at.label ?? spaceName(at.kind) : "no move";
        const extra = stopWords(face.landing.stop);
        return <button key={face.steps} type="button" disabled={busy} onFocus={() => onFocusKeep(keep.index)} onBlur={() => onFocusKeep(null)} onClick={() => onKeep(face.action)}
          aria-label={`Keep the ${dieName(keep.die)} at ${face.steps}: lands on ${where}${extra ? `, ${extra}` : ""}`} title={where}>
          <b>{face.steps}</b>{at && <SpaceGlyph kind={at.kind} />}
        </button>;
      })}
    </span>
  </div>;
}

/**
 * Keyboard continuity: when the button that had focus is gone (Roll gives way to the keeps, a sheet closes, the board
 * opens), focus lands on the dock's next move instead of falling back to the page's top. Focus that is somewhere
 * else on purpose is left alone, and a pointer user sees no ring (programmatic focus after a tap is not :focus-visible).
 */
function useKeepFocusInDock(dock: RefObject<HTMLElement | null>, ready: boolean, kind: string) {
  useEffect(() => {
    if (!ready) return;
    const frame = window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      dock.current?.querySelector<HTMLButtonElement>(".saga-roll:enabled, .saga-keep-main:enabled, .saga-faces button:enabled")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [dock, ready, kind]);
}

/** Roll, and which two dice of the tray to throw when the tray holds more than two kinds. */
function PairPicker({ pairs, busy, dieName, dieText, onRoll }: { pairs: number[][]; busy: boolean; dieName: (index: number) => string; dieText?: (index: number) => string | undefined; onRoll: (pair: number[]) => void }) {
  const [picked, setPicked] = useState(0);
  const pair = pairs[Math.min(picked, pairs.length - 1)] ?? pairs[0];
  return <>
    {pairs.length > 1 && <div className="saga-tray" role="radiogroup" aria-label="Which two dice to throw">
      {pairs.map((entry, index) => <button key={entry.join("+")} type="button" role="radio" aria-checked={index === picked} onClick={() => setPicked(index)}>{entry.map((at) => dieName(at)).join(" + ")}</button>)}
    </div>}
    {pairs.length > 1 && dieText && <details className="saga-die-guide"><summary>What each die does</summary>
      <ul>{[...new Set(pairs.flat().map(dieName))].map((name) => {
        const index = pairs.flat().find((entry) => dieName(entry) === name)!;
        return <li key={name}><b>{name}</b> {dieText(index) ?? "Move by the number you roll."}</li>;
      })}</ul>
    </details>}
    <button type="button" className="saga-roll" disabled={busy || !pair} onClick={() => pair && onRoll(pair)}>
      <span className="saga-die is-idle" aria-hidden="true"><i>⚂</i></span>Roll dice
    </button>
  </>;
}
