// The unmasking: when a Clearance Level unlocks a fighter or a Boss, it is revealed on its own stage instead of as a
// line item. The silhouette waits under a spotlight, shakes, the paper mask tears away, the name is stamped and
// confetti falls. One unlock at a time; Next moves on. With reduced motion it shows the revealed state at once.
import { useEffect, useRef, useState } from "react";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import { clashCardByCatalogId, type EngineCard } from "../mat/clash-engine.ts";
import { BOSS_PROFILE_CARDS } from "../cards/card-index";
import { cardMotionDisabled } from "../cards/card-motion";
import { fighterPowers } from "../mat/fighter-abilities";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { playFoley } from "../ui/paper-foley";
import "./unlock-reveal.css";
import { useShellHold } from "./shell-busy-hooks";
import { LAYER, TopLayer } from "./top-layer";

export type Unlock = { catalogId: string; kind: "fighter" | "boss" };

/** The unlocked card: a fighter (the base catalog), or a Boss Profile (the Second Printing's), named and pictured by name. */
function unlockedCard(catalogId: string): EngineCard | undefined {
  const boss = BOSS_PROFILE_CARDS.find((card) => card.catalogId === catalogId);
  return clashCardByCatalogId(catalogId) ?? (boss && { ...boss, id: boss.catalogId, cardType: "Boss", stats: {} });
}

const STAGES = ["mask", "shake", "reveal"] as const;
type Stage = (typeof STAGES)[number];

export function UnlockReveal({ unlocks, level, motion, onDone }: { unlocks: Unlock[]; level: number; motion?: string; onDone: () => void }) {
  useShellHold("reveal");
  const [index, setIndex] = useState(0);
  const still = cardMotionDisabled(motion);
  const [stage, setStage] = useState<Stage>(still ? "reveal" : "mask");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const unlock = unlocks[index];
  const card = unlock ? unlockedCard(unlock.catalogId) : undefined;
  useEffect(() => {
    if (still) { setStage("reveal"); return; }
    setStage("mask");
    playFoley("slide");
    const shake = window.setTimeout(() => { setStage("shake"); playFoley("crackle"); }, 900);
    const reveal = window.setTimeout(() => { setStage("reveal"); playFoley("victory"); }, 1700);
    return () => { window.clearTimeout(shake); window.clearTimeout(reveal); };
  }, [index, still]);
  useEffect(() => {
    buttonRef.current?.focus();
    if (stage !== "reveal") return;
    if (!still && typeof navigator.vibrate === "function") navigator.vibrate([18, 50, 30]);
  }, [stage, still]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onDone(); }
      // The sheet has one button: Tab keeps focus on it instead of slipping behind the celebration.
      else if (event.key === "Tab") { event.preventDefault(); buttonRef.current?.focus(); }
      else if ((event.key === "Enter" || event.key === " ") && stage !== "reveal") { event.preventDefault(); setStage("reveal"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, onDone]);
  if (!unlock || !card) return null;
  const art = fighterIllustrationUrl(card) ?? artistUrl(card) ?? cardPlaceholderUrl;
  const powers = unlock.kind === "fighter" ? fighterPowers(card.rulesText) : [];
  const last = index >= unlocks.length - 1;
  const advance = () => (stage !== "reveal" ? setStage("reveal") : last ? onDone() : setIndex(index + 1));
  return <TopLayer rank={LAYER.unlock}><div className={`unlock-reveal is-${stage}${still ? " is-still" : ""}`} role="dialog" aria-modal="true" aria-labelledby="unlock-reveal-title" onClick={(event) => { if (event.target === event.currentTarget) advance(); }}>
    <div className="unlock-reveal__rays" aria-hidden="true" />
    {stage === "reveal" && !still && <div className="unlock-reveal__confetti" aria-hidden="true">{Array.from({ length: 48 }, (_, bit) => <i key={`${index}-${bit}`} style={{ "--x": `${(bit * 37) % 100}%`, "--d": `${(bit % 12) * 0.07}s`, "--r": `${(bit * 47) % 360}deg`, "--c": bit % 4 } as React.CSSProperties} />)}</div>}
    <section className="unlock-reveal__stage">
      <span className="unlock-reveal__eyebrow">Clearance Level {level} · {unlock.kind === "boss" ? "new Boss on file" : "new fighter cleared"}{unlocks.length > 1 ? ` · ${index + 1} of ${unlocks.length}` : ""}</span>
      <div className="unlock-reveal__portrait">
        <img className="unlock-reveal__art" src={art} alt={stage === "reveal" ? card.name : ""} />
        <span className="unlock-reveal__mask" aria-hidden="true"><i /><i /><b>?</b></span>
        <span className="unlock-reveal__spot" aria-hidden="true" />
      </div>
      <h2 id="unlock-reveal-title" aria-live="polite">{stage === "reveal" ? card.name : "Someone is waiting in the hall…"}</h2>
      {stage === "reveal" && <div className="unlock-reveal__details">
        <span className="unlock-reveal__stamp" aria-hidden="true">Unlocked</span>
        {unlock.kind === "fighter" && <p className="unlock-reveal__stats"><b>{card.stats.ATK}</b> ATK · <b>{card.stats.DEF}</b> DEF · <b>{card.stats.Speed}</b> SPD</p>}
        {powers[0] && <p className="unlock-reveal__power">{powers[0].name && <b>{powers[0].name}. </b>}{powers[0].text}</p>}
      </div>}
      <button type="button" ref={buttonRef} className="button primary unlock-reveal__next" onClick={advance}>{stage !== "reveal" ? "Reveal now" : last ? (unlock.kind === "fighter" ? "Welcome to the dojo" : "File it") : "Next unlock"} <span aria-hidden="true">→</span></button>
    </section>
  </div></TopLayer>;
}
