// The Card Forge's home (#forge): what the Forge is for, in one line, then each job in its own place. Making a card
// leads ("Start my first card" for a new player; "+ New card", My cards and the draft to continue for a returning
// one), then the recipes, the Forge Five slots (the cards that are in the player's matches) and the Gold Stars with
// their two doors, Improve a card and Upgrade a fighter. Phones stack them in that order; wider screens put the
// Forge Five and the Gold Stars in a second column.
import { PhoneFold } from "../ui/phone-fold";
import { useRef, type ReactNode } from "react";
import { CardFace } from "../cards/card-face";
import { costOf, faceFor, type ForgeDesign } from "./card-forge";
import { FORGE_STEPS, STEP_TITLES, type ForgeRecipe, type ForgeStep } from "./forge-flow";
import { fiveEntries, type Binder } from "./forge-binder";
import type { ForgeSlots } from "./forge-five";
import { FiveMatches, ForgeTerm } from "./forge-words";
import { goldStars, nextStampLine, useGoldStars } from "./forge-gold-stars";
import { BrassStamp } from "./workshop-stamp";
import { stampLevels } from "./workshop";
import { useLandFocus } from "../ui/focus-landing";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./forge-home-phone.css";

/** The draft the home offers to continue: its design and the step it stopped at. */
export type DraftOffer = { design: ForgeDesign; step: ForgeStep };

type HomeProps = {
  binder: Binder;
  slots: ForgeSlots;
  pictures: Record<string, string>;
  draft: DraftOffer | null;
  recipes: readonly ForgeRecipe[];
  /** The tour's launcher, once a Forge tour ships (content/tours); null until then. */
  showMeHow: ReactNode;
  onNew: () => void;
  onContinue: () => void;
  onRecipe: (recipe: ForgeRecipe) => void;
  onCards: () => void;
  onCard: (uid: string) => void;
  onImprove: () => void;
  onFighter: () => void;
};

/** A returning player has a card or a draft: the home then says "+ New card" in place of "Start my first card". */
export const isReturning = (binder: Binder, draft: DraftOffer | null) => binder.designs.length > 0 || draft !== null;
/** The home's button that starts a card. */
export const startLabel = (returning: boolean) => (returning ? "+ New card" : "Start my first card");

/** One recipe as a row: its card, name, one line and price. Tapping it starts the builder at Finish. */
export function RecipeRow({ recipe, pictures, onPick }: { recipe: ForgeRecipe; pictures: Record<string, string>; onPick: (recipe: ForgeRecipe) => void }) {
  const { design } = recipe;
  return <li>
    <button type="button" className="forge-recipe" data-tour="forge-recipe" data-tour-value={recipe.id} onClick={() => onPick(recipe)}>
      <span className="forge-recipe-face" aria-hidden="true"><CardFace card={faceFor(design, pictures)} size="sm" /></span>
      <span className="forge-recipe-copy"><b>{design.name}</b><span>{recipe.pitch}</span></span>
      <span className="forge-recipe-price"><small>{design.kind}{design.zone ? ` · ${design.zone}` : ""}</small><b>{costOf(design)}</b><small>Focus</small></span>
    </button>
  </li>;
}

/** The draft to continue: its card, name and where it stopped. */
function DraftRow({ draft, pictures, onContinue }: { draft: DraftOffer; pictures: Record<string, string>; onContinue: () => void }) {
  return <div className="forge-draft-row">
    <span className="forge-draft-face" aria-hidden="true"><CardFace card={faceFor(draft.design, pictures)} size="sm" /></span>
    <p><b>{draft.design.name}</b><span>Unsaved draft · stopped at {STEP_TITLES[draft.step]}</span></p>
    <button type="button" className="button ghost" onClick={onContinue} aria-label={`Continue: ${draft.design.name}`}>Continue</button>
  </div>;
}

/** The Forge Five as a row of slots: filled (the card's name), open, or the Clearance Level that opens it. */
function FiveSlotsStrip({ binder, slots, onCard }: Pick<HomeProps, "binder" | "slots" | "onCard">) {
  const five = fiveEntries(binder, slots.open);
  return <ol className="forge-five-strip" aria-label={`Forge Five: ${five.length} of ${slots.open} open slots filled`}>
    {slots.levels.map((level, index) => {
      const entry = five[index];
      if (index >= slots.open) return <li key={index} className="is-locked"><span aria-hidden="true" className="forge-lock" /><small aria-hidden="true">Level {level}</small><span className="sr-only">Slot {index + 1} opens at Clearance Level {level}</span></li>;
      if (!entry) return <li key={index} className="is-open"><small aria-hidden="true">Open slot</small><span className="sr-only">Slot {index + 1} is open</span></li>;
      return <li key={entry.uid} className="is-filled"><button type="button" onClick={() => onCard(entry.uid)}><span aria-hidden="true">★</span><small>{entry.design.name}</small></button></li>;
    })}
  </ol>;
}

function GoldStarsPanel({ onImprove, onFighter }: Pick<HomeProps, "onImprove" | "onFighter">) {
  const { wallet, level } = useGoldStars();
  const started = wallet.earned > 0 || wallet.spent > 0;
  return <section className="forge-panel forge-gold-panel" aria-labelledby="forge-gold-title">
    <span className="eyebrow">{started ? "Gold Stars" : "Later"}</span>
    <div className="forge-gold-head">
      <BrassStamp label={`${goldStars(wallet.balance)} to spend`}><b>{wallet.balance}</b></BrassStamp>
      <div>
        <h2 id="forge-gold-title"><ForgeTerm word="Gold Stars" /></h2>
        <p>{started ? `${goldStars(wallet.balance)} to spend. ${nextStampLine(level)}` : `Your first one comes at Clearance Level ${stampLevels()[0]}. It improves a card you own or upgrades a fighter.`}</p>
      </div>
    </div>
    {started && <div className="forge-doors">
      <button type="button" className="forge-door" onClick={onImprove}><b>Improve a card</b><span>1 Gold Star · +1 Attack Power or Guard</span></button>
      <button type="button" className="forge-door" onClick={onFighter}><b>Upgrade a fighter</b><span>Personnel Track · 10 levels per fighter</span></button>
    </div>}
  </section>;
}

/**
 * Phones and small tablets: Gold Stars to spend, right under the hero, so they are not at the bottom of a long page
 * (design study W1-21). A component in reading order, not a reordered grid, so focus follows what the eye sees; wider
 * screens hide it (card-forge.css) and keep the side panel.
 */
function ForgeGoldStarsBanner({ onImprove, onFighter }: Pick<HomeProps, "onImprove" | "onFighter">) {
  const { wallet } = useGoldStars();
  if (wallet.balance <= 0) return null;
  return <section className="forge-gold-banner" aria-label="Gold Stars to spend">
    <p><span aria-hidden="true">★ </span><b>{goldStars(wallet.balance)}</b> to spend</p>
    <div className="forge-gold-banner__actions">
      <button type="button" className="button ghost" onClick={onImprove}>Improve a card</button>
      <button type="button" className="button ghost" onClick={onFighter}>Upgrade a fighter</button>
    </div>
  </section>;
}

export function ForgeHome(props: HomeProps) {
  const { binder, slots, pictures, draft, recipes, showMeHow, onNew, onContinue, onRecipe, onCards, onCard } = props;
  const returning = isReturning(binder, draft);
  const filled = fiveEntries(binder, slots.open).length;
  const title = useRef<HTMLHeadingElement>(null);
  // Closing the builder or leaving a Gold Star screen took the focused control away: the page's title gets it.
  useLandFocus(title);
  // Upright phones: the hub is one screen (APP-FEEL). It scrolls in the body, and the one way in (Start my first card,
  // or + New card) is the action row: a .forge-start-actions too, so the button keeps its size. In place elsewhere.
  const screen = usePfScreen();
  const start = <button type="button" className="button primary forge-start-button" data-tour="forge-start" onClick={onNew}>{startLabel(returning)}</button>;
  return <div className={`forge-home${screen ? " is-screen" : ""}`}>
    <PfScreen action={screen ? <div className="forge-start-actions forge-screen-action">{start}</div> : undefined}>
    <header className="forge-hero">
      <span className="forge-hero-stamp" aria-hidden="true">After hours</span>
      <span className="eyebrow">Department of Creative Requisitions</span>
      <h1 id="forge-title" ref={title} tabIndex={-1}>Card Forge</h1>
      <p>Make your own card. Put it in your <ForgeTerm word="Market" /> and it shows up in your matches.</p>
    </header>
    <ForgeGoldStarsBanner {...props} />
    <div className="forge-home-grid">
      <div className="forge-home-main">
        <section className="forge-panel forge-start paper-stack" aria-labelledby="forge-start-title">
          <span className="tape-strip forge-tape" aria-hidden="true" />
          <span className="eyebrow">{returning ? "Make a card" : "Your first card"}</span>
          <h2 id="forge-start-title">{returning ? "New card" : "Make a card that plays in your matches"}</h2>
          <p>{returning ? "Five steps. Start blank or from a recipe below." : "Five short steps, one choice each. The Forge keeps the price fair and writes the rules for you."}</p>
          {!returning && <ol className="forge-step-chips" aria-label="The five steps">{FORGE_STEPS.map((step, index) => <li key={step}><b>{index + 1}</b>{STEP_TITLES[step]}</li>)}</ol>}
          <div className="forge-start-actions">
            {!screen && start}
            {returning && <button type="button" className="button ghost" onClick={onCards}>My cards ({binder.designs.length})</button>}
          </div>
          {draft && <DraftRow draft={draft} pictures={pictures} onContinue={onContinue} />}
          {showMeHow}
          {!returning && <p className="forge-note">About 2 minutes. Stop any time: your draft is kept on this device.</p>}
        </section>
        <section className="forge-panel paper-stack" aria-labelledby="forge-recipes-title">
          <span className="eyebrow">Or start from a recipe</span>
          <h2 id="forge-recipes-title">{recipes.length} ready-made recipes</h2>
          <PhoneFold title="See the recipes" hint={`${recipes.length} cards`}>
            <p>Each one is a finished, fairly priced card. Change anything before you save.</p>
            <ul className="forge-recipes is-compact" data-pager-ignore="">{recipes.map((recipe) => <RecipeRow key={recipe.id} recipe={recipe} pictures={pictures} onPick={onRecipe} />)}</ul>
          </PhoneFold>
        </section>
      </div>
      <div className="forge-home-side">
        <section className="forge-panel paper-stack" aria-labelledby="forge-five-home-title">
          <span className="eyebrow">Your cards in matches</span>
          <h2 id="forge-five-home-title">Market slots · {filled}/{slots.open} filled</h2>
          <p>Cards in these slots show up in the <ForgeTerm word="Market" /> of your own matches. {slots.open === 1 ? "You have one slot now; Clearance Levels open the rest." : `You have ${slots.open} slots open${slots.next ? `; Clearance Level ${slots.next.level} opens the next` : ""}.`}</p>
          <FiveSlotsStrip binder={binder} slots={slots} onCard={onCard} />
          <FiveMatches />
        </section>
        <GoldStarsPanel {...props} />
      </div>
    </div>
    </PfScreen>
  </div>;
}
