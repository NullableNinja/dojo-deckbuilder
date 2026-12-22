// The Card Forge's builder (#forge/build/<step>): five steps, one decision each, with the card being made always in
// view and its price always on screen. On a phone the card sits on a bench above the question and a fixed dock holds
// Back and Next (the site's bottom bar steps aside, decision 235); from 861 px the steps are listed on the left, the
// question in the middle with Back and Next under it, and the live card with its price meter on the right. One page
// mode (for experts) stacks all five steps with Save at the bottom. Tapping the card opens it big, and tapping any part
// of it (name, price, power, zone, picture, rules) jumps to the step that changes it. The keys 1 to 5 jump to a step
// already reached. The step bodies are app/forge/forge-steps.tsx; the page (app/forge/card-forge-page.tsx) owns the draft.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { CardFace } from "../cards/card-face";
import { costOf, faceFor, FORGE_MENU, type ForgeDesign } from "./card-forge";
import { DetailModal } from "../ui/detail-modal";
import { FORGE_STEPS, kindLine, STEP_TITLES, stepBeside, stepNumber, stepSummary, type ForgeStep } from "./forge-flow";
import { PriceSlip } from "./forge-slip";
import { stepCopy } from "./forge-steps";
import { landFocus } from "../ui/focus-landing";
import { useShellHold } from "../shell/shell-busy-hooks";
import { scrollPageTo } from "../ui/page-scroll";

/** What the last step's button does: its words, why it cannot yet (or null), and the save itself. */
export type SaveAction = { label: string; blocked: string | null; onSave: () => void };

type BuilderProps = {
  design: ForgeDesign;
  pictures: Record<string, string>;
  step: ForgeStep;
  /** The furthest step reached (its index): the step list and the keys 1 to 5 go back to any step up to it. */
  reached: number;
  onePage: boolean;
  /** Phones and narrow windows: the bench and the fixed dock, in place of the three columns. */
  narrow: boolean;
  title: string;
  steps: Record<ForgeStep, ReactNode>;
  save: SaveAction;
  pulse: string | undefined;
  fresh: boolean;
  onStep: (step: ForgeStep) => void;
  onOnePage: (on: boolean) => void;
  onClose: () => void;
  say: (message: string) => void;
};

/**
 * The price, always on screen: the coin, "Costs 4 to buy", the fair-price tag and a meter up to the Forge's top price.
 * One shows at a time (the dock's on a phone, the live card's from 861 px), so it carries the how-to's price hook.
 */
export function CostMeter({ design }: { design: ForgeDesign }) {
  const cost = costOf(design);
  return <div className="forge-meter" data-tour="forge-price" aria-label={`Costs ${cost} Focus to buy: a fair price. The Forge's top price is ${FORGE_MENU.maxCost}.`} role="group">
    <span className="forge-coin" aria-hidden="true">{cost}</span>
    <span className="forge-meter-words" aria-hidden="true"><b>Costs {cost} to buy</b><span className="forge-fair">Fair price</span></span>
    <span className="forge-meter-pips" aria-hidden="true">{Array.from({ length: FORGE_MENU.maxCost }, (_, index) => <i key={index} data-on={index < cost || undefined} />)}</span>
  </div>;
}

/** Which step a part of the card changes, read from the part tapped (the card face's own regions). */
function stepForPart(target: HTMLElement): ForgeStep | null {
  if (target.closest(".pf-face-coin, .pf-face-price-chip")) return "power";
  const rail = target.closest<HTMLElement>(".pf-face-rail [data-role]");
  if (rail) return rail.dataset.role === "zone" ? "type" : "power";
  if (target.closest(".pf-face-rules")) return "effect";
  if (target.closest(".pf-face-tab")) return "type";
  if (target.closest(".pf-face-head, .pf-face-art, .pf-face-flavor")) return "look";
  return null;
}
const PARTS: { step: ForgeStep; label: string }[] = [
  { step: "look", label: "Name and picture" }, { step: "type", label: "Type and zone" }, { step: "power", label: "Power and price" }, { step: "effect", label: "Rules" },
];

/** The card big: tap any part of it, or one of the buttons under it, to go to the step that changes it. */
function CardSheet({ design, pictures, onStep, onClose }: { design: ForgeDesign; pictures: Record<string, string>; onStep: (step: ForgeStep) => void; onClose: () => void }) {
  const go = (step: ForgeStep) => { onClose(); onStep(step); };
  const tap = (event: MouseEvent<HTMLDivElement>) => { const step = stepForPart(event.target as HTMLElement); if (step) go(step); };
  return <DetailModal eyebrow="Card Forge" title="Your card" accent="gold" variant="sheet" closeLabel="Close the card" onClose={onClose}>
    <p className="forge-hint">Tap any part to change it.</p>
    {/* Pointer shortcut only: the buttons below do the same for the keyboard and screen readers. */}
    <div className="forge-sheet-card" onClick={tap} aria-hidden="true"><CardFace card={faceFor(design, pictures)} finish={design.foil ? "foil" : "plain"} size="lg" /></div>
    <div className="forge-sheet-parts" role="group" aria-label="Change a part">{PARTS.map((part) => <button type="button" key={part.step} className="button ghost" onClick={() => go(part.step)}>{part.label}</button>)}</div>
  </DetailModal>;
}

function WhySheet({ design, onClose }: { design: ForgeDesign; onClose: () => void }) {
  return <DetailModal eyebrow="Card Forge" title="Why this price?" accent="gold" variant="sheet" closeLabel="Close the price" onClose={onClose}>
    <PriceSlip design={design} />
  </DetailModal>;
}

/** The card and its price: the bench above the question on a phone, the right-hand column on wider screens. */
function LiveCard({ design, pictures, narrow, mini = false, pulse, fresh, onCard, onWhy }: { design: ForgeDesign; pictures: Record<string, string>; narrow: boolean; mini?: boolean; pulse: string | undefined; fresh: boolean; onCard: () => void; onWhy: () => void }) {
  const face = <CardFace card={faceFor(design, pictures)} finish={design.foil ? "foil" : "plain"} size={narrow ? "sm" : "md"} />;
  const cardButton = <button type="button" className="forge-live-card" data-tour="forge-card" aria-haspopup="dialog" onClick={onCard} aria-label={`${design.name}: show the card big and change any part`}>{face}</button>;
  if (narrow) return <section className={`forge-bench${mini ? " is-mini" : ""}`} aria-label="Your card" data-pulse={pulse} data-fresh={fresh || undefined}>
    <button type="button" className="forge-bench-preview" data-tour="forge-card" aria-haspopup="dialog" onClick={onCard} aria-label={`View ${design.name}, ${kindLine(design)}, ${costOf(design)} Focus to buy`}>
      <span className="forge-live-card" aria-hidden="true">{face}</span>
      <span className="forge-bench-copy">
        <b className="forge-bench-name">{design.name}</b>
        <span className="forge-bench-kind">{kindLine(design)}</span>
        <span className="forge-bench-cost">{costOf(design)} Focus</span>
        <span className="forge-bench-view">View card <span aria-hidden="true">›</span></span>
      </span>
    </button>
    <button type="button" className="text-link forge-bench-price-help" aria-haspopup="dialog" onClick={onWhy}>Why this price?</button>
  </section>;
  return <aside className="forge-side" aria-label="Your card, live" data-pulse={pulse} data-fresh={fresh || undefined}>
    <span className="eyebrow">Your card, live</span>
    {cardButton}
    <CostMeter design={design} />
    <button type="button" className="text-link" aria-haspopup="dialog" onClick={onWhy}>Why this price?</button>
    <small>Click any part of the card to change it.</small>
  </aside>;
}

/** The desktop step list: each step's number (a check once passed), name and what it holds so far. */
function StepList({ design, step, reached, onStep }: Pick<BuilderProps, "design" | "step" | "reached" | "onStep">) {
  return <nav className="forge-step-list" aria-label="Steps">
    <ol>{FORGE_STEPS.map((entry, index) => {
      const state = entry === step ? "now" : index < FORGE_STEPS.indexOf(step) || index <= reached ? "done" : "next";
      return <li key={entry}>
        <button type="button" data-state={state} aria-current={entry === step ? "step" : undefined} disabled={index > reached} onClick={() => onStep(entry)}>
          <i aria-hidden="true">{state === "done" ? "" : index + 1}</i>
          <span><b>{STEP_TITLES[entry]}</b><small>{stepSummary(design, entry)}</small></span>
        </button>
      </li>;
    })}</ol>
    <p className="forge-note">Draft kept on this device as you go.</p>
  </nav>;
}

/** The phone's progress: five segments under the title, each a way back to a step already reached. */
function Progress({ step, reached, onStep }: Pick<BuilderProps, "step" | "reached" | "onStep">) {
  const at = FORGE_STEPS.indexOf(step);
  return <nav className="forge-progress" aria-label="Steps">
    <ol>{FORGE_STEPS.map((entry, index) => <li key={entry}>
      <button type="button" data-state={index === at ? "now" : index < at || index <= reached ? "done" : "next"} aria-current={index === at ? "step" : undefined} disabled={index > reached} onClick={() => onStep(entry)}>
        <i aria-hidden="true" /><span>{STEP_TITLES[entry]}</span>
      </button>
    </li>)}</ol>
    {reached < FORGE_STEPS.length - 1 && <p className="forge-note">Next unlocks {STEP_TITLES[FORGE_STEPS[reached + 1]]}</p>}
  </nav>;
}

/** On a phone the price rides in the Back/Next row as one coin, so the fixed dock is one 64px row (owner call LP-3). */
function DockPrice({ design }: { design: ForgeDesign }) {
  const cost = costOf(design);
  return <span className="forge-dock-price" data-tour="forge-price" role="img" aria-label={`Costs ${cost} Focus to buy: a fair price. The Forge's top price is ${FORGE_MENU.maxCost}.`}>
    <span className="forge-coin" aria-hidden="true">{cost}</span><small aria-hidden="true">Focus</small>
  </span>;
}

/** Back and Next, then Save on the last step. In One page mode: back to Steps, and Save. */
function Dock({ step, onePage, narrow, design, save, onStep, onOnePage, say }: Pick<BuilderProps, "step" | "onePage" | "narrow" | "design" | "save" | "onStep" | "onOnePage" | "say">) {
  const back = stepBeside(step, -1);
  const next = stepBeside(step, 1);
  // UX-20: on a phone's Type step, Next says what is picked ("Attack · Mid"), since the choices scroll under the dock.
  const pick = narrow && !onePage && step === "type" ? (FORGE_MENU.kinds[design.kind].zone ? `${design.kind} · ${design.zone}` : design.kind) : null;
  const saveButton = <button type="button" className="button primary forge-dock-main" data-tour="forge-save" aria-disabled={save.blocked ? true : undefined} aria-describedby={save.blocked ? "forge-save-blocked" : undefined}
    onClick={() => (save.blocked ? say(save.blocked) : save.onSave())}>{save.label}</button>;
  return <div className={`forge-dock${narrow ? " is-fixed" : ""}`} role="region" aria-label={onePage ? "Save" : "Back and next"}>
    <div className="forge-dock-buttons">
      {onePage ? <button type="button" className="button ghost" onClick={() => onOnePage(false)}>Steps</button>
        : <button type="button" className="button ghost" disabled={!back} onClick={() => back && onStep(back)}>Back</button>}
      {narrow && <DockPrice design={design} />}
      {onePage || !next ? saveButton
        : <button type="button" className="button primary forge-dock-main" data-tour="forge-next" onClick={() => onStep(next)} aria-label={pick ? `Next: ${STEP_TITLES[next]} (${pick})` : undefined}>Next <small>{pick ?? STEP_TITLES[next]}</small></button>}
    </div>
    {save.blocked && (onePage || !next) && <p className="forge-dock-why" id="forge-save-blocked">{save.blocked}</p>}
  </div>;
}

/** Whether a key press belongs to a field or an open sheet rather than to the builder's step keys. */
const ownsKeys = (event: KeyboardEvent) => event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement
  || (event.target instanceof HTMLElement && event.target.isContentEditable) || Boolean(document.querySelector(".modal-backdrop"));

/** The number keys 1–5 jump to a step already reached (not on the one-page layout, nor while a field has the keys). */
function useStepKeys(props: BuilderProps) {
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (ownsKeys(event) || !/^[1-5]$/.test(event.key)) return;
      const target = FORGE_STEPS[Number(event.key) - 1];
      if (FORGE_STEPS.indexOf(target) > latest.current.reached || latest.current.onePage) return;
      event.preventDefault();
      latest.current.onStep(target);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
}

/** The step on show (its question focused on arrival), or every step on one page. */
function stepsBody({ design, step, onePage, steps }: BuilderProps, heading: RefObject<HTMLHeadingElement | null>) {
  const copy = stepCopy(design, step);
  return onePage
    ? FORGE_STEPS.map((entry, index) => { const entryCopy = stepCopy(design, entry); return <section key={entry} className="forge-step" aria-labelledby={`forge-page-${entry}`}>
      <h2 id={`forge-page-${entry}`} className="forge-page-step"><b>{index + 1}</b>{STEP_TITLES[entry]}</h2>
      <p className="forge-step-question">{entryCopy.question}</p>
      {steps[entry]}
    </section>; })
    : <section className="forge-step" aria-labelledby="forge-question">
      <h2 id="forge-question" ref={heading} tabIndex={-1} aria-describedby="forge-step-status">{copy.question}</h2>
      {copy.lead && <p className="forge-step-lead">{copy.lead}</p>}
      {steps[step]}
    </section>;
}

export function ForgeBuilder(props: BuilderProps) {
  const { design, pictures, step, reached, onePage, narrow, title, pulse, fresh, onStep, onOnePage, onClose } = props;
  // Making a card holds the shell (app/shell/shell-busy.ts): the sign-in reminder never drops in over a half-made card.
  useShellHold("builder");
  const [sheet, setSheet] = useState<"card" | "why" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // A new step starts at the top with its question focused, so the next Tab is the step's first choice. Opening the
  // builder (Start, + New card, a recipe, Continue) takes the button that was tapped away: the question gets the focus.
  useEffect(() => {
    if (first.current) { first.current = false; landFocus(heading.current); return; }
    // "instant", not "auto": the page's smooth scroll-behavior would still be easing up when the how-to scrolls the
    // step's lit control into view, and land it under the fixed Back/Next dock (mobile audit collection-1).
    scrollPageTo(0, "instant");
    heading.current?.focus({ preventScroll: true });
  }, [step, onePage]);
  useStepKeys(props);

  const body = stepsBody(props, heading);
  return <section className="forge-builder" data-mode={onePage ? "page" : "steps"} aria-labelledby="forge-builder-title">
    <header className="forge-builder-head">
      <button type="button" className="forge-close" onClick={onClose} aria-label="Close the builder. Your draft is kept.">×</button>
      <div className="forge-builder-title">
        <span className="eyebrow" id="forge-step-status">{onePage ? "All steps" : `Step ${stepNumber(step)} of ${FORGE_STEPS.length}`}</span>
        <h1 id="forge-builder-title" ref={onePage ? heading : undefined} tabIndex={-1}>{onePage ? title : STEP_TITLES[step]}</h1>
      </div>
      <button type="button" className="button ghost forge-mode" aria-pressed={onePage} onClick={() => onOnePage(!onePage)}><span aria-hidden="true" className={onePage ? "forge-icon-steps" : "forge-icon-page"} />{onePage ? "Steps" : "One page"}</button>
    </header>
    {narrow && !onePage && <Progress step={step} reached={reached} onStep={onStep} />}
    <div className="forge-builder-grid">
      {!narrow && !onePage && <StepList design={design} step={step} reached={reached} onStep={onStep} />}
      <div className="forge-builder-main">
        {narrow && <LiveCard design={design} pictures={pictures} narrow mini={!onePage && FORGE_STEPS.indexOf(step) < 3} pulse={pulse} fresh={fresh} onCard={() => setSheet("card")} onWhy={() => setSheet("why")} />}
        {body}
        {!narrow && <Dock {...props} />}
        {!narrow && <p className="forge-keys">{onePage ? "Esc: close a sheet" : "Enter in the name: Next · 1–5: jump to a step you have reached · Esc: close a sheet"}</p>}
      </div>
      {!narrow && <LiveCard design={design} pictures={pictures} narrow={false} pulse={pulse} fresh={fresh} onCard={() => setSheet("card")} onWhy={() => setSheet("why")} />}
    </div>
    {narrow && <Dock {...props} />}
    {sheet === "card" && <CardSheet design={design} pictures={pictures} onStep={(next) => { if (onePage) onOnePage(false); onStep(next); }} onClose={() => setSheet(null)} />}
    {sheet === "why" && <WhySheet design={design} onClose={() => setSheet(null)} />}
  </section>;
}
