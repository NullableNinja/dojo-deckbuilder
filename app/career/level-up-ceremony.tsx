// The level-up, amped (owner, Dec 11: "amp up the rewards at level time"): after the payroll slip files, a new
// Clearance Level gets its own moment. A brass seal is stamped with the level, party poppers fire, and the level's
// rewards are laid out by what matters most: a sealed envelope for any mode it opened (the mode itself stays a
// surprise for the unlock reveal on Home, app/mode-reveal.tsx), fighters, Forge slots and Gold Stars, then tickets,
// Foil Sheets and keepsakes. Fighters are then unmasked one by one (app/shell/unlock-reveal.tsx).
// Reduced motion: no stamp slam, no confetti, the same content at once. Presentation only.
import { haptic } from "../ui/haptics.ts";
import { useEffect, useRef } from "react";
import { GOLD_STAR_REWARD, type Reward } from "./career";
import { announcedRewards, rewardLabel } from "./career-labels";
import { cardMotionDisabled } from "../cards/card-motion";
import { PaperConfetti } from "../ui/paper-confetti";
import { playFoley } from "../ui/paper-foley";
import "./level-up-ceremony.css";
import { LAYER, TopLayer } from "../shell/top-layer";

/** Tab and Shift+Tab cycle through the sheet's buttons, so focus never slips behind the celebration. */
function keepFocusInside(container: HTMLElement | null, event: KeyboardEvent) {
  const buttons = [...(container?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [])];
  if (!buttons.length) return;
  const [first, last] = [buttons[0], buttons[buttons.length - 1]];
  const inside = buttons.includes(document.activeElement as HTMLButtonElement);
  if (event.shiftKey && (!inside || document.activeElement === first)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (!inside || document.activeElement === last)) { event.preventDefault(); first.focus(); }
}

const BIG = new Set(["unlock-character", "forge-slot", GOLD_STAR_REWARD, "unlock-edition", "unlock-boss"]);

export function LevelUpCeremony({ level, rewards, motion, onDone }: { level: number; rewards: Reward[]; motion?: string; onDone: () => void }) {
  const still = cardMotionDisabled(motion);
  const doneRef = useRef<HTMLButtonElement>(null);
  const paperRef = useRef<HTMLElement>(null);
  const modes = announcedRewards(rewards).filter((reward) => reward.kind === "unlock-mode" && reward.mode);
  const big = rewards.filter((reward) => BIG.has(reward.kind));
  const rest = rewards.filter((reward) => reward.kind !== "unlock-mode" && !BIG.has(reward.kind));
  useEffect(() => {
    doneRef.current?.focus();
    if (!still) { playFoley("fanfare"); haptic([20, 60, 20, 60, 40]); }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onDone(); }
      if (event.key === "Tab") keepFocusInside(paperRef.current, event);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <TopLayer rank={LAYER.levelUp}><div className={`level-up${still ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-labelledby="level-up-title" onClick={(event) => { if (event.target === event.currentTarget) onDone(); }}>
    {!still && <PaperConfetti seed={level * 97} count={70} mode="poppers" gold />}
    <section ref={paperRef} className="level-up-paper">
      <span className="level-up-seal" aria-hidden="true"><small>Clearance</small><b>{level}</b><small>Level</small></span>
      <span className="eyebrow">Promoted · new file cleared</span>
      <h2 id="level-up-title">Clearance Level {level}</h2>
      {modes.length > 0 && <p className="level-up-surprise"><b>{modes.length === 1 ? "Something new just opened." : `${modes.length} new things just opened.`}</b><small>It's waiting for you on Home.</small></p>}
      {big.length > 0 && <ul className="level-up-big">{big.map((reward, index) => <li key={index} className={`is-${reward.kind}`}>{rewardLabel(reward)}</li>)}</ul>}
      {rest.length > 0 && <ul className="level-up-rest">{rest.map((reward, index) => <li key={index}>{rewardLabel(reward)}</li>)}</ul>}
      <button type="button" ref={doneRef} className="button primary level-up-done" onClick={onDone}>File it <span aria-hidden="true">→</span></button>
    </section>
  </div></TopLayer>;
}
