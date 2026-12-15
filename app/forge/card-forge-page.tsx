// The Card Forge (#forge): make a card that really plays (docs/card-forge-v6-plan.md). The Forge's home says what it is
// for and puts each job in its own place: make a card, start from a recipe, the Forge Five (the cards in the player's
// matches) and the Gold Stars. Making a card is five steps, one decision each (Type, Power, Effect, Look, Finish), with
// the card and its price always in view (app/forge/forge-builder.tsx), ending in "Save and add to my Market": one tap saves
// the card and puts it in a Forge Five slot, and the card's own screen then says so, with Play a Quick Duel with it.
// Each screen has its own address (app/shell/routing.ts), so Back works and a how-to can point at every step.
//
// What it keeps from before: the unsaved draft is kept on this device as you work (app/forge/forge-draft.ts) and offered back
// on the home ("Continue"); every path that deals a forged card checks it first (app/forge/forge-readiness.ts); designs are
// kept in a binder on this device without a limit (app/forge/forge-binder.ts), and the starred ones, the Forge Five, join the
// Market in the player's own matches (app/forge/forge-five.ts): one slot from the start, more as Clearance Level rewards.
// What each one did in those matches is kept in a ledger (app/forge/forge-ledger.ts). Designs are shared as a short link
// (app/forge/forge-code.ts) and a postcard image (app/forge/forge-postcard.ts). Forged cards are unofficial and for fun.
//
// The page owns the desk (the card being made) and picks the screen. Its parts: the draft keeper
// (app/forge/forge-draft-keeper.ts), My cards' actions (app/forge/forge-binder-actions.ts), the practice match
// (app/forge/forge-match-launch.ts), the simpler screens (app/forge/forge-screens.tsx) and small tools
// (app/forge/forge-page-tools.ts); its state and moves are app/forge/forge-page-state.ts.
import type { ReactNode } from "react";
import { BINDER_MATCH, costOf, rulesOf, type ForgeDesign } from "./card-forge";
import { activeFive, fiveEntries } from "./forge-binder";
import { draftRecord, draftWorthKeeping } from "./forge-draft";
import { freshName, RECIPES, type ForgeStep } from "./forge-flow";
import { changeList, changeText } from "./forge-changes";
import { forgeReadiness } from "./forge-readiness";
import { ForgeFiveSwapSheet } from "./forge-binder-panel";
import { redoEdit, undoEdit } from "./forge-history";
import { ForgeArtDesk } from "./forge-art-desk";
import { navigate } from "../shell/routing";
import { ForgeSparring } from "./forge-sparring-panel";
import { ForgeFighterScreen, ForgeImproveScreen, GoldHeader } from "./forge-gold-stars";
import type { GoldNotice } from "./forge-gold-notice";
import { ForgeHome, isReturning, startLabel, type DraftOffer } from "./forge-home";
import { ForgeBuilder, type SaveAction } from "./forge-builder";
import { EffectStep, FinishStep, LookStep, PowerStep, TypeStep } from "./forge-steps";
import { ForgeCardScreen } from "./forge-card-screen";
import { ForgeBinderScreen, ForgeMissingCard, ForgeRecipesScreen } from "./forge-screens";
import { launchForgeDraftTrial, launchForgeMatch } from "./forge-match-launch";
import { LAST_STEP, useChangeFeedback, useDebounced } from "./forge-page-tools";
import { writeOnePage } from "./forge-layout";
import { FIRST_MATCH_TOUR, TOURS } from "../learn/tour/tours";
import { holdOffer } from "../learn/tour/offer-hold";
import { TourOffer } from "../learn/tour/guided-tours";
import { ForgeHowToOverlay, useForgeHowTo } from "./forge-how-to";
import {
  deskEdits, deskSaver, pictureUpload, savePlan, startingPoints, useBinderAndSharing, useDeskMoves, useDraftOffer, useFighterPick,
  useForgeDesk, useForgeVoice, type DeskMoves, type ForgeDesk, type ForgeRoute, type ForgeVoice, type SavePlan,
} from "./forge-page-state";
import "./card-forge.css";

const ANNOUNCE_DELAY_MS = 400;
/** How many recipes the home lists before "All recipes". */
const HOME_RECIPES = 3;
/** The Forge's how-to (content/tours/forge-first-card.json): the tour file for the Forge's surface. */
const FORGE_TOUR = TOURS.find((tour) => tour.surface === "forge")!;

type Page = {
  route: ForgeRoute; desk: ForgeDesk; voice: ForgeVoice; moves: DeskMoves; plan: SavePlan;
  edits: ReturnType<typeof deskEdits>; fighter: ReturnType<typeof useFighterPick>; starts: ReturnType<typeof startingPoints>;
  shelf: ReturnType<typeof useBinderAndSharing>; save: (asCopy?: boolean) => Promise<void>; flushDraft: () => void;
};

/** The practice mat deals only designs that are ready; one that is not says what to fix instead. */
function practiceMatches({ desk, voice, fighter }: Pick<Page, "desk" | "voice" | "fighter">) {
  const testDesign = (card: ForgeDesign, uid: string) => {
    const ready = forgeReadiness(card, uid);
    if (ready.ready) launchForgeMatch([card], 3, fighter.fighterId);
    else voice.toast({ kind: "warning", title: "Fix this first", message: `${ready.reasons.join(". ")}.`, duration: 4200 });
  };
  const playBinder = () => {
    const ready = desk.binder.designs.filter((entry) => forgeReadiness(entry.design, entry.uid).ready).slice(0, BINDER_MATCH.designs);
    if (ready.length) launchForgeMatch(ready.map((entry) => entry.design), BINDER_MATCH.copies, fighter.fighterId);
    else voice.toast({ kind: "warning", title: "Nothing ready to play", message: "Every card needs fixing first: open one to see what.", duration: 4200 });
  };
  return { testDesign, playBinder };
}

/** The builder's main button: what saving does now, and why it cannot yet. */
function saveActionFor({ desk, plan: { plan, unchanged, savedEntry }, save }: Pick<Page, "desk" | "plan" | "save">): SaveAction {
  return {
    label: plan.kind === "room" || plan.kind === "swap" ? "★ Save and add to my Market"
      : unchanged ? "Done"
      : savedEntry ? "Save changes" : desk.desk.fromShare ? "Keep it in My cards" : "Save to My cards",
    blocked: plan.kind === "swap" && !plan.out ? "Pick a card to swap out first, or just save it to My cards." : null,
    onSave: () => void save(),
  };
}

/** The five step bodies of the builder. */
function stepBodiesFor({ desk, voice, moves, plan, edits, save, fighter, flushDraft }: Page): Record<ForgeStep, ReactNode> {
  const { design, fromShare } = desk.desk;
  const { auto, dest, setDest, setSwapOut, slots, selected, setSelected, history, nameRef } = desk;
  const { update, taken, goStep } = moves;
  const changes = plan.savedEntry ? changeList(plan.savedEntry.design, design).map(changeText) : null;
  const trialReady = forgeReadiness(design, plan.savedEntry?.uid);
  const draftTrial = { blocked: trialReady.ready ? null : trialReady.reasons.join(". "), start: () => { flushDraft(); launchForgeDraftTrial(design, fighter.fighterId); } };
  const artDesk = <ForgeArtDesk design={design} onScene={edits.changeScene} onField={(key, value) => update({ [key]: value }, key === "picture" ? { ...auto, art: false } : auto)} onUpload={pictureUpload(desk, voice, moves)} selected={selected} onSelect={setSelected}
    undo={{ can: history.past.length > 0, run: () => edits.stepHistory(undoEdit) }} redo={{ can: history.future.length > 0, run: () => edits.stepHistory(redoEdit) }} />;
  return {
    type: <TypeStep design={design} onChange={update} />,
    power: <PowerStep design={design} onChange={update} />,
    effect: <EffectStep design={design} onToggle={edits.toggleEffect} onAmount={edits.setAmount} say={voice.say} />,
    look: <LookStep design={design} nameRef={nameRef} onName={edits.typeName} onNewName={() => update({ name: freshName(design.kind, taken) })} onPose={(scene) => edits.changeScene(scene)} artDesk={artDesk} onNext={() => goStep("finish")} />,
    finish: <FinishStep design={design} plan={plan.plan} dest={dest} onDest={(next) => { setDest(next); voice.say(next === "market" ? "Save and add to my Market." : "Just save it to My cards."); }} five={fiveEntries(desk.binder, slots.open)} openSlots={slots.open}
      onSwapOut={setSwapOut} blockedBy={plan.blockedBy} changes={changes} note={fromShare ? "A shared card. Save it to keep it in My cards." : null} onSaveCopy={plan.savedEntry ? () => void save(true) : null} draftTrial={draftTrial} />,
  };
}

/** A saved card's own screen (or the missing-card note). */
function cardScreen(page: Page, back: ReactNode) {
  const { desk, moves, fighter, starts, shelf: { actions, shownEntry, shareActions } } = page;
  const { binder, slots, pictures, justSaved } = desk;
  if (!shownEntry) return <ForgeMissingCard back={back} />;
  const slot = activeFive(binder, slots.open).indexOf(shownEntry.uid);
  const ready = forgeReadiness(shownEntry.design, shownEntry.uid);
  const sitsOut = !ready.ready ? `It sits out of matches until it is fixed: ${ready.reasons.join(". ")}.` : slot >= 0 && !binder.fiveOn ? "Your Forge Five are switched off on the Play setup, so it sits out until you switch them back on." : null;
  /** Play a Quick Duel with the card: the Play page's one-time guided-match offer waits (its match never deals the Forge Five). */
  const playQuickDuel = () => { holdOffer(FIRST_MATCH_TOUR.id); navigate({ page: "playtest" }); };
  return <ForgeCardScreen entry={shownEntry} pictures={pictures} slot={slot >= 0 ? slot + 1 : null} filled={fiveEntries(binder, slots.open).length} sitsOut={sitsOut} fresh={justSaved === shownEntry.uid}
    roster={fighter.roster} fighterId={fighter.fighterId} onFighter={fighter.setFighterId} onPlay={playQuickDuel} onAddToMarket={() => actions.toggleStar(shownEntry)}
    onTest={() => practiceMatches(page).testDesign(shownEntry.design, shownEntry.uid)} onEdit={() => starts.editSaved(shownEntry)} onNew={starts.startNew} onCards={() => moves.goHomeTo("binder")}
    share={shareActions!} sparring={<ForgeSparring design={shownEntry.design} />} />;
}

type Screens = { page: Page; draft: DraftOffer | null; howTo: ReturnType<typeof useForgeHowTo>; saveAction: SaveAction; feedback: ReturnType<typeof useChangeFeedback> };

/** The screen the address names. */
function screenFor({ page, draft, howTo, saveAction, feedback }: Screens) {
  const { route, desk, voice, moves, plan, starts, shelf: { actions } } = page;
  const { binder, slots, pictures, ledger, wallet, reached, setOnePage, setReached, narrow } = desk;
  const back = <button type="button" className="text-link forge-back" onClick={moves.goHome}><span aria-hidden="true">‹ </span>Forge</button>;
  const goldHeader = (title: string, crumbs: string[], at: number) => <GoldHeader back={back} balance={wallet.balance} title={title} crumbs={crumbs} at={at} />;
  /** Gold Star news is a toast (and the status region): spending one is never silent. */
  const goldReport = (notice: GoldNotice) => voice.toast({ ...notice, duration: notice.kind === "stamp" ? 4200 : 5200 });
  const showMeHow = <button type="button" className="text-link forge-show-me-how" data-tour="forge-show-me-how" onClick={howTo.start}>Show me how{draft ? " (the how-to tour)" : ""}</button>;
  switch (moves.screen) {
    case "build": return <ForgeBuilder design={desk.desk.design} pictures={pictures} step={moves.routeStep} reached={reached} onePage={howTo.onePage} narrow={narrow} title={plan.savedEntry ? plan.savedEntry.design.name : "New card"}
      steps={stepBodiesFor(page)} save={saveAction} pulse={feedback.pulse} fresh={feedback.fresh} say={voice.say}
      onStep={(step) => moves.goStep(step)} onOnePage={(on) => { setOnePage(on); writeOnePage(on); if (on) setReached(LAST_STEP); }} onClose={moves.goHome} />;
    case "card": return cardScreen(page, back);
    case "binder": return <ForgeBinderScreen back={back} onNew={starts.startNew} binder={binder} slots={slots} pictures={pictures} ledger={ledger} removal={actions.removal} focus={actions.binderFocus} onFocused={actions.clearBinderFocus}
      onOpen={(entry) => moves.openCard(entry.uid)} onRemove={actions.removeSaved} onUndo={() => { if (actions.removal) actions.undo(actions.removal); }} onToggleFive={actions.toggleStar} onMoveFive={actions.moveStar} onPlay={practiceMatches(page).playBinder}
      onExport={actions.exportNow} onImport={(file) => void actions.importFile(file)} />;
    case "recipes": return <ForgeRecipesScreen back={back} pictures={pictures} onPick={starts.startRecipe} />;
    case "improve": return <ForgeImproveScreen report={goldReport} header={goldHeader} />;
    case "fighter": return <ForgeFighterScreen fighterId={route.fighterId} report={goldReport} header={goldHeader} />;
    default: return <ForgeHome binder={binder} slots={slots} pictures={pictures} draft={draft} recipes={RECIPES} recipesShown={HOME_RECIPES} showMeHow={showMeHow}
      onNew={starts.startNew} onContinue={() => void starts.continueDraft()} onRecipe={starts.startRecipe} onAllRecipes={() => moves.goHomeTo("recipes")}
      onCards={() => moves.goHomeTo("binder")} onCard={moves.openCard} onImprove={() => moves.goHomeTo("improve")} onFighter={() => moves.goHomeTo("fighter")} />;
  }
}

/** The draft the home offers: the one an earlier visit left, or this visit's desk when it is worth keeping. */
function draftOnOffer({ pending, desk, binder }: ForgeDesk): DraftOffer | null {
  if (pending) return { design: pending.desk.design, step: pending.desk.step ?? "type" };
  return draftWorthKeeping(draftRecord(desk, ""), binder) ? { design: desk.design, step: desk.step ?? "type" } : null;
}

function CardForgePage({ route }: { route: ForgeRoute }) {
  const voice = useForgeVoice();
  const desk = useForgeDesk(route);
  const moves = useDeskMoves(route, desk, voice);
  const offer = useDraftOffer(route, desk, voice, moves);
  const edits = deskEdits(desk, voice, moves);
  const fighter = useFighterPick();
  const shelf = useBinderAndSharing(route, desk, voice, moves.screen);
  const plan = savePlan(desk);
  const save = deskSaver(desk, voice, moves, offer, shelf.actions.persist, plan);
  const starts = startingPoints(desk, moves, offer);
  const page: Page = { route, desk, voice, moves, plan, edits, fighter, starts, shelf, save, flushDraft: offer.flushDraft };

  const { design } = desk.desk;
  const cost = costOf(design);
  const rules = rulesOf(design);
  const feedback = useChangeFeedback(`${cost}|${rules}`);
  const announcement = useDebounced(moves.screen === "build" ? `${design.name}: costs ${cost} to buy. ${rules || "No effect yet."}` : "", ANNOUNCE_DELAY_MS);

  const draft = draftOnOffer(desk);
  const saveAction = saveActionFor(page);
  const madeEntry = desk.made ? desk.binder.designs.find((entry) => entry.uid === desk.made) ?? null : null;
  const howTo = useForgeHowTo(FORGE_TOUR, {
    screen: moves.screen, step: moves.screen === "build" ? moves.routeStep : null, onePage: desk.onePage, design, dest: desk.dest, plan: plan.plan, marketOpen: !plan.blockedBy,
    startLabel: startLabel(isReturning(desk.binder, draft)), saveLabel: saveAction.label,
    made: madeEntry ? { name: madeEntry.design.name, inMarket: activeFive(desk.binder, desk.slots.open).includes(madeEntry.uid) } : null,
  });
  const { actions } = shelf;

  return <main className="page-shell shell forge-page" data-screen={moves.screen} aria-label="Card Forge">
    {screenFor({ page, draft, howTo, saveAction, feedback })}
    {actions.swapFor && <ForgeFiveSwapSheet binder={desk.binder} slots={desk.slots} incoming={actions.swapFor} onSwap={actions.swapIn} onClose={actions.closeSwap} />}
    {moves.screen === "home" && howTo.controls.view.status === "ended" && <TourOffer tour={FORGE_TOUR} onAccept={howTo.start} />}
    <ForgeHowToOverlay tour={FORGE_TOUR} howTo={howTo} />
    <p className="sr-only" aria-live="polite">{announcement}</p>
    <p className="sr-only" role="status">{voice.message}</p>
  </main>;
}

export default CardForgePage;
