// One bout at a time (docs/auto-battle-reel-plan.md §3.6): while a bout plays in the pop-up, starting another match on a
// mat first asks what to do with it. Finish it now (Auto plays the rest at once and files it, then the new match
// starts), Take it over (the new match is dropped and that bout comes back to the mat, the seat yours), or Back (the new
// match is dropped and the bout plays on in the pop-up). A modal sheet, like the mat's Leave sheet.
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import { LIVE_WORDS, liveBout } from "./live-bout.ts";
import { confirmSavedMatchReplacement } from "../today/event-handoff";
import "./auto-battle.css";

export function OneBoutGate({ asks, onTakeOver, onBack, children }: {
  /** This mat starts a new match (a resumed save never asks). */
  asks: boolean;
  /** The live bout was taken over: the host opens the mat on it ("resume"). */
  onTakeOver: () => void;
  /** The new match is dropped: the host closes its mat. */
  onBack: () => void;
  children: ReactNode;
}) {
  const bout = liveBout();
  const [asking, setAsking] = useState(() => asks && bout.playing);
  if (!asking) return <>{children}</>;
  const finishNow = () => { bout.skip(); setAsking(false); };
  const takeItOver = () => {
    const replacement = bout.replacementSave;
    if (bout.playing && replacement !== null && !confirmSavedMatchReplacement("Take over the Auto bout")) return;
    if (bout.release("take-over", replacement)) onTakeOver();
    else if (bout.playing) return;
    setAsking(false);
  };
  return <OneBoutSheet onFinish={finishNow} onTakeOver={takeItOver} onBack={onBack} />;
}

function OneBoutSheet({ onFinish, onTakeOver, onBack }: { onFinish: () => void; onTakeOver: () => void; onBack: () => void }) {
  const bout = liveBout();
  const state = useSyncExternalStore(bout.subscribe, bout.snapshot, bout.snapshot);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(ref, true);
  const who = state.fighters ? `${state.fighters[0].name} vs ${state.fighters[1].name}` : state.label;
  return <dialog ref={ref} className="auto-sheet auto-sheet--phone auto-leave-sheet one-bout-sheet" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onBack(); }}>
    <div className="auto-sheet-paper">
      <header className="auto-sheet-head">
        <span className="eyebrow">{LIVE_WORDS.oneAtATimeEyebrow}</span>
        <h2 id={titleId}>{LIVE_WORDS.oneAtATimeTitle}</h2>
        <p>{who} · Auto · Round {state.round}</p>
      </header>
      <div className="auto-choices">
        <button type="button" className="auto-choice is-primary" autoFocus onClick={onFinish}><b>{LIVE_WORDS.finishNow}</b><span>{LIVE_WORDS.finishNowNote}</span></button>
        <button type="button" className="auto-choice" onClick={onTakeOver}><b>{LIVE_WORDS.takeItOver}</b><span>{LIVE_WORDS.takeItOverNote}</span></button>
      </div>
      <footer className="auto-sheet-foot auto-sheet-foot--single"><button type="button" className="auto-cancel" onClick={onBack}>{LIVE_WORDS.back}</button></footer>
    </div>
  </dialog>;
}
