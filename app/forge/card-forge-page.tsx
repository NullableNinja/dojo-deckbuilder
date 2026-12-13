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
// (app/forge/forge-page-tools.ts).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BINDER_MATCH, cleanDesign, costOf, rulesOf, type ForgeDesign } from "./card-forge";
import { decodeShared } from "./forge-code";
import { activeFive, clearNotice, fiveEntries, isPictureRef, pictureRef, saveDesign, serialLabel, setPicture, swapFive, toggleFive, type BinderEntry } from "./forge-binder";
import { binderNow, commitBinder, useForgeBinder } from "./forge-binder-store";
import { useForgeLedger } from "./forge-ledger-store";
import { deleteDraftPicture, getDraftPicture, getPicture, putPicture } from "./forge-pictures";
import { forgeSlots } from "./forge-five";
import { clearDraftFrom, draftRecord, draftToOffer, draftWorthKeeping, openingDesk, type Desk, type DraftRecord } from "./forge-draft";
import { ALL_AUTO, finishPlan, freshName, newDesign, NO_AUTO, RECIPES, recipeDesign, withChange, type AutoParts, type Destination, type ForgeRecipe, type ForgeStep } from "./forge-flow";
import { changeList, changeText } from "./forge-changes";
import { forgeReadiness } from "./forge-readiness";
import { ForgeFiveSwapSheet } from "./forge-binder-panel";
import { useCareer } from "../career/use-career";
import type { Scene } from "./forge-scene";
import { emptyHistory, recordEdit, redoEdit, undoEdit, type History } from "./forge-history";
import { ForgeArtDesk } from "./forge-art-desk";
import { careerStore } from "../career/career";
import { readCollection } from "../collection/collection";
import { usePaperToast } from "../ui/paper-toast-context";
import { navigate, replaceRoute, type SiteRoute } from "../shell/routing";
import { useMediaQuery } from "../ui/use-media-query";
import { useForgeSharing } from "./forge-sharing";
import { ForgeSparring } from "./forge-sparring-panel";
import { ForgeFighterScreen, ForgeImproveScreen, GoldHeader, useGoldStars } from "./forge-gold-stars";
import type { GoldNotice } from "./forge-gold-notice";
import { ForgeHome, isReturning, startLabel, type DraftOffer } from "./forge-home";
import { ForgeBuilder, type SaveAction } from "./forge-builder";
import { EffectStep, FinishStep, LookStep, PowerStep, TypeStep } from "./forge-steps";
import { ForgeCardScreen } from "./forge-card-screen";
import { ForgeBinderScreen, ForgeMissingCard, ForgeRecipesScreen } from "./forge-screens";
import { FIGHTERS, launchForgeMatch } from "./forge-match-launch";
import { useBinderActions } from "./forge-binder-actions";
import { useDraftKeeper } from "./forge-draft-keeper";
import { cryptoRandom, download, LAST_STEP, namesBesides, pictureFrom, readOnePage, sameDesign, spoken, stepAt, storageOf, useChangeFeedback, useDebounced, useMovePicturesOut, usePictures, writeOnePage, UNDO_MS, type ForgeToast } from "./forge-page-tools";
import { FIRST_MATCH_TOUR, TOURS } from "../learn/tour/tours";
import { holdOffer } from "../learn/tour/offer-hold";
import { TourOffer } from "../learn/tour/guided-tours";
import { ForgeHowToOverlay, useForgeHowTo } from "./forge-how-to";
import "./card-forge.css";

type ForgeRoute = Extract<SiteRoute, { page: "forge" }>;
const ANNOUNCE_DELAY_MS = 400;
/** Where the builder lays out for a phone (app/forge/card-forge.css): the bench, the progress bar and the fixed dock. */
const NARROW_MEDIA = "(max-width: 860px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape)";
/** How many recipes the home lists before "All recipes". */
const HOME_RECIPES = 3;
/** The Forge's how-to (content/tours/forge-first-card.json): the tour file for the Forge's surface. */
const FORGE_TOUR = TOURS.find((tour) => tour.surface === "forge")!;

export function CardForgePage({ route }: { route: ForgeRoute }) {
  const screen = route.code ? "build" : route.screen ?? "home";
  const routeStep: ForgeStep = route.step ?? "type";
  const pushToast = usePaperToast();
  const [message, setMessage] = useState("");
  // A repeated message gets a trailing no-break space, so the status region still announces it.
  const say = (text: string) => setMessage((previous) => (previous === text ? `${text} ` : text));
  /** Forge news: one Forge toast at a time (the "forge" group, each replacing the last), always also said in the status region. */
  const toast = (input: ForgeToast) => {
    say(spoken(input));
    pushToast({ eyebrow: "Card Forge", group: "forge", ...input });
  };
  const [opening] = useState(() => openingDesk(route.code, storageOf("session"), decodeShared));
  const [desk, setDesk] = useState<Desk>(opening.desk);
  const { design, openUid, fromShare } = desk;
  /** The draft left on this device by an earlier visit, offered back on the home; while it waits, the desk does not overwrite it. */
  const [pending, setPending] = useState<DraftRecord | null>(() => draftToOffer(opening.fromVisit, storageOf("local"), binderNow()));
  const binder = useForgeBinder();
  const ledger = useForgeLedger();
  const slots = forgeSlots(useCareer().state);
  const { wallet } = useGoldStars();
  const [reached, setReached] = useState(() => opening.desk.fromShare || opening.desk.openUid ? LAST_STEP : stepAt(opening.desk.step));
  const [auto, setAuto] = useState<AutoParts>(NO_AUTO);
  const [dest, setDest] = useState<Destination>("market");
  const [swapOut, setSwapOut] = useState<string | null>(null);
  const [onePage, setOnePage] = useState(readOnePage);
  const [justSaved, setJustSaved] = useState<string | null>(null);
  /** The card this visit saved last: the how-to ends once it is saved (and says whether it is in the Market). */
  const [made, setMade] = useState<string | null>(null);
  const [history, setHistory] = useState<History<Scene>>(emptyHistory);
  const [selected, setSelected] = useState<number | null>(null);
  const { pictures, remember } = usePictures([design, desk.original, ...binder.designs.map((entry) => entry.design)]);
  const nameRef = useRef<HTMLInputElement>(null);
  const narrow = useMediaQuery(NARROW_MEDIA);
  useMovePicturesOut();

  const taken = namesBesides(binder, openUid);
  const update = (patch: Partial<ForgeDesign>, parts: AutoParts = auto) => setDesk((current) => ({ ...current, design: withChange(current.design, patch, parts, taken) }));
  const load = (next: ForgeDesign, from: Omit<Desk, "design" | "original">, announcement: string) => {
    const original = cleanDesign(next);
    setDesk({ design: original, original, ...from });
    setHistory(emptyHistory());
    setSelected(null);
    setDest("market");
    setSwapOut(null);
    say(announcement);
  };
  const goStep = (step: ForgeStep, replace = false) => {
    setReached((current) => Math.max(current, stepAt(step)));
    (replace ? replaceRoute : navigate)({ page: "forge", screen: "build", step });
  };
  const goHome = () => navigate({ page: "forge" });
  const openCard = (uid: string) => navigate({ page: "forge", screen: "card", uid });

  // A share link: its card opens on the builder's Finish step, ready to keep (the first one opened the desk above).
  const openedCode = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!route.code || route.code === openedCode.current) return;
    const first = openedCode.current === undefined;
    openedCode.current = route.code;
    const shared = first ? opening.shared : decodeShared(route.code);
    if (!shared) { say("That link does not hold a card the Forge can open."); replaceRoute({ page: "forge" }); return; }
    if (!first) load(shared, { openUid: null, fromShare: true, origin: "share" }, `Opened ${shared.name}, a shared card. Save it to keep it.`);
    else say(`Opened ${shared.name}, a shared card. Save it to keep it.`);
    setAuto(NO_AUTO);
    setReached(LAST_STEP);
    replaceRoute({ page: "forge", screen: "build", step: "finish" });
  }, [route.code]); // eslint-disable-line react-hooks/exhaustive-deps

  // The builder's step lives in the address; the desk remembers it so "Continue" opens there.
  useEffect(() => {
    if (screen !== "build") return;
    setReached((current) => Math.max(current, stepAt(routeStep)));
    setDesk((current) => (current.step === routeStep ? current : { ...current, step: routeStep }));
  }, [screen, routeStep]);
  // Any screen but the builder starts at its top (the builder scrolls itself, step by step).
  useEffect(() => { if (screen !== "build") window.scrollTo({ top: 0, behavior: "auto" }); }, [screen, route.uid]);
  // The Done stamp lands once: leaving the card's screen ends it.
  useEffect(() => { if (screen !== "card") setJustSaved(null); }, [screen]);

  const draftPicture = useDraftKeeper({ desk, pending, visitPicture: opening.visitPicture, setDesk, toast });

  /** Open a draft on the desk, with its picture (already loaded from IndexedDB, or none). */
  const restoreDraft = (record: DraftRecord, picture: string | null) => {
    setPending(null);
    draftPicture.current = picture;
    load(picture ? { ...record.desk.design, picture } : record.desk.design, { openUid: record.desk.openUid, fromShare: record.desk.fromShare, ...(record.desk.origin ? { origin: record.desk.origin } : {}), ...(record.desk.step ? { step: record.desk.step } : {}) }, `Picked up ${record.desk.design.name} where you left off.`);
    setDesk((current) => ({ ...current, original: record.desk.original }));
    setAuto(NO_AUTO);
    setReached(record.desk.openUid || record.desk.fromShare ? LAST_STEP : stepAt(record.desk.step));
  };
  const pictureOf = async (record: DraftRecord) => record.picture ? await getDraftPicture() : null;
  const resumeDraft = async (record: DraftRecord) => restoreDraft(record, await pictureOf(record));
  /** Start fresh: the offered draft is set aside, kept in memory for one Undo. */
  const setAsideDraft = async (record: DraftRecord) => {
    const picture = await pictureOf(record);
    toast({ kind: "note", title: "Draft set aside", message: `${record.desk.design.name} is set aside. Undo brings it back.`, duration: UNDO_MS, action: { label: "Undo", onAct: () => { restoreDraft(record, picture); goStep(record.desk.step ?? "type"); } } });
  };
  // The builder opened straight from an address while an earlier draft waits: that draft is the one to carry on.
  useEffect(() => { if (screen === "build" && pending && !route.code) void resumeDraft(pending); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps


  const changeScene = (scene: Scene, mergeKey?: string) => {
    setHistory((past) => recordEdit(past, design.scene, mergeKey));
    setAuto((current) => ({ ...current, art: false }));
    update({ scene }, { ...auto, art: false });
  };
  const stepHistory = (step: typeof undoEdit) => {
    const result = step(history, design.scene);
    if (!result) return;
    setHistory(result.history);
    update({ scene: result.state }, { ...auto, art: false });
    if (selected !== null && selected >= result.state.layers.length) setSelected(null);
    say(step === undoEdit ? "Undone." : "Redone.");
  };
  const toggleEffect = (id: string) => setDesk((current) => ({ ...current, design: cleanDesign({ ...current.design, effects: current.design.effects.some((entry) => entry.id === id) ? current.design.effects.filter((entry) => entry.id !== id) : [...current.design.effects, { id, amount: 1 }] }) }));
  const setAmount = (id: string, amount: number) => setDesk((current) => ({ ...current, design: cleanDesign({ ...current.design, effects: current.design.effects.map((entry) => entry.id === id ? { ...entry, amount } : entry) }) }));
  const typeName = (name: string) => { setAuto((current) => ({ ...current, name: false })); update({ name }, { ...auto, name: false }); };

  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = FIGHTERS.filter((card) => owns(card.catalogId));
  const [fighterId, setFighterId] = useState(() => roster[0]?.catalogId ?? FIGHTERS[0].catalogId);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    try { update({ picture: await pictureFrom(file) }, { ...auto, art: false }); setAuto((current) => ({ ...current, art: false })); } catch { toast({ kind: "warning", title: "That picture would not load", message: "Try a PNG, JPEG or WebP image.", duration: 3200 }); }
  };

  const actions = useBinderActions({ binder, slots, toast, say });
  const { persist } = actions;
  /** Store the desk's picture for a binder design: an uploaded one, or another design's stored one (a copy). */
  const storePicture = async (uid: string): Promise<"kept" | "none" | "lost"> => {
    const picture = design.picture;
    if (!picture || picture === pictureRef(uid)) return picture ? "kept" : "none";
    const url = isPictureRef(picture) ? pictures[picture.slice(4)] ?? await getPicture(picture.slice(4)) : picture;
    if (!url || !await putPicture(uid, url)) return "lost";
    remember(uid, url);
    return commitBinder(setPicture(binderNow(), uid, pictureRef(uid))).ok ? "kept" : "lost";
  };
  const savedEntry = binder.designs.find((entry) => entry.uid === openUid);
  const readiness = forgeReadiness(design, openUid ?? 1);
  const blockedBy = !readiness.ready ? `It can't join your Market yet: ${readiness.reasons[0]}. It saves to My cards.` : null;
  const plan = finishPlan({ dest, binder, slots: slots.open, uid: openUid, swapOut, blockedBy });
  const unchanged = Boolean(savedEntry && sameDesign(savedEntry.design, design));

  /**
   * Save the desk: over the open binder design, or (`asCopy`, or nothing open) as a new one with the next serial. With
   * the Market chosen it also takes a Forge Five slot (or the slot of the card picked to swap out), in the same write.
   * The card's own screen then says where it went.
   */
  const save = async (asCopy = false) => {
    if (!asCopy && unchanged && savedEntry && plan.kind !== "room" && plan.kind !== "swap") { setMade(savedEntry.uid); openCard(savedEntry.uid); return; }
    const keepsPicture = !asCopy && savedEntry && design.picture === pictureRef(savedEntry.uid);
    const { binder: filed, entry, created } = saveDesign(binder, { ...design, picture: keepsPicture ? design.picture : null }, { openUid, asCopy, origin: desk.origin, now: new Date().toISOString(), random: cryptoRandom });
    let next = filed;
    if (!asCopy && plan.kind === "room") next = toggleFive(next, entry.uid, slots.open).binder;
    if (!asCopy && plan.kind === "swap" && plan.out) next = swapFive(next, plan.out, entry.uid);
    if (!persist(next)) return;
    if (!pending) { clearDraftFrom(storageOf("local")); draftPicture.current = null; void deleteDraftPicture(); }
    const kept = cleanDesign(design);
    setDesk((current) => ({ ...current, openUid: entry.uid, fromShare: false, origin: undefined, original: kept }));
    setAuto(NO_AUTO);
    const pictureResult = await storePicture(entry.uid);
    if (pictureResult === "kept") setDesk((current) => current.openUid === entry.uid ? { ...current, design: { ...current.design, picture: pictureRef(entry.uid) } } : current);
    const inMarket = activeFive(next, slots.open).includes(entry.uid);
    const words = `${design.name} ${asCopy ? "saved as a copy" : created ? "saved" : "saved with your changes"}${inMarket ? " and in your Market" : " in My cards"}. ${serialLabel(entry.serial)}.`;
    if (pictureResult === "lost") toast({ kind: "warning", title: `${design.name} saved`, message: "This browser would not store the picture, so the card was saved without it. Your scene shows instead.", duration: 5200 });
    else say(words);
    setJustSaved(entry.uid);
    setMade(entry.uid);
    openCard(entry.uid);
  };


  const shownEntry = screen === "card" ? binder.designs.find((entry) => entry.uid === route.uid) ?? null : null;
  const shareActions = useForgeSharing(shownEntry, pictures, { toast, say, download });

  // ---------- Starting points ----------

  /** A new card: a fresh name and a picture that fits, on step 1. An earlier draft waiting on the home is set aside (with Undo). */
  const startNew = () => {
    if (pending) { setPending(null); void setAsideDraft(pending); }
    load(newDesign(namesBesides(binder, null)), { openUid: null, fromShare: false }, "A new card. Step 1 of 5: what kind of card?");
    setAuto(ALL_AUTO);
    setReached(0);
    goStep("type");
  };
  /** A recipe: a finished card, straight to Finish (Save and add to my Market is one tap away). */
  const startRecipe = (recipe: ForgeRecipe) => {
    if (pending) { setPending(null); void setAsideDraft(pending); }
    const next = recipeDesign(recipe, namesBesides(binder, null));
    load(next, { openUid: null, fromShare: false, origin: "template" }, `Started from a recipe: ${next.name}. Change anything, or save it.`);
    setAuto(ALL_AUTO);
    setReached(LAST_STEP);
    goStep("finish");
  };
  const continueDraft = async () => {
    if (pending) { await resumeDraft(pending); goStep(pending.desk.step ?? "type"); return; }
    goStep(desk.step ?? "type");
  };
  const editSaved = (entry: BinderEntry) => {
    const notice = entry.notice?.length ? ` Updated by the Forge: ${entry.notice.join(", ")}.` : "";
    if (notice) commitBinder(clearNotice(binderNow(), entry.uid));
    load(entry.design, { openUid: entry.uid, fromShare: false }, `Editing ${entry.design.name}, ${serialLabel(entry.serial)}.${notice}`);
    setAuto(NO_AUTO);
    setReached(LAST_STEP);
    goStep("type");
  };

  const cost = costOf(design);
  const rules = rulesOf(design);
  const { pulse, fresh } = useChangeFeedback(`${cost}|${rules}`);
  const announcement = useDebounced(screen === "build" ? `${design.name}: costs ${cost} to buy. ${rules || "No effect yet."}` : "", ANNOUNCE_DELAY_MS);

  /** The practice mat deals only designs that are ready; one that is not says what to fix instead. */
  const testDesign = (card: ForgeDesign, uid: string) => {
    const ready = forgeReadiness(card, uid);
    if (ready.ready) launchForgeMatch([card], 3, fighterId);
    else toast({ kind: "warning", title: "Fix this first", message: `${ready.reasons.join(". ")}.`, duration: 4200 });
  };
  const playBinder = () => {
    const ready = binder.designs.filter((entry) => forgeReadiness(entry.design, entry.uid).ready).slice(0, BINDER_MATCH.designs);
    if (ready.length) launchForgeMatch(ready.map((entry) => entry.design), BINDER_MATCH.copies, fighterId);
    else toast({ kind: "warning", title: "Nothing ready to play", message: "Every card needs fixing first: open one to see what.", duration: 4200 });
  };

  // ---------- Screens ----------

  const draft: DraftOffer | null = pending ? { design: pending.desk.design, step: pending.desk.step ?? "type" }
    : draftWorthKeeping(draftRecord(desk, ""), binder) ? { design: desk.design, step: desk.step ?? "type" } : null;
  const back = <button type="button" className="text-link forge-back" onClick={goHome}><span aria-hidden="true">‹ </span>Forge</button>;
  const goldHeader = (title: string, crumbs: string[], at: number) => <GoldHeader back={back} balance={wallet.balance} title={title} crumbs={crumbs} at={at} />;
  /** Gold Star news is a toast (and the status region): spending one is never silent. */
  const goldReport = (notice: GoldNotice) => toast({ ...notice, duration: notice.kind === "stamp" ? 4200 : 5200 });
  /** Play a Quick Duel with the card: the Play page's one-time guided-match offer waits (its match never deals the Forge Five). */
  const playQuickDuel = () => { holdOffer(FIRST_MATCH_TOUR.id); navigate({ page: "playtest" }); };

  const five = fiveEntries(binder, slots.open);
  const changes = savedEntry ? changeList(savedEntry.design, design).map(changeText) : null;
  const saveAction: SaveAction = {
    label: plan.kind === "room" || plan.kind === "swap" ? "★ Save and add to my Market"
      : unchanged ? "Done"
      : savedEntry ? "Save changes" : fromShare ? "Keep it in My cards" : "Save to My cards",
    blocked: plan.kind === "swap" && !plan.out ? "Pick a card to swap out first, or just save it to My cards." : null,
    onSave: () => void save(),
  };
  const madeEntry = made ? binder.designs.find((entry) => entry.uid === made) ?? null : null;
  const howTo = useForgeHowTo(FORGE_TOUR, {
    screen, step: screen === "build" ? routeStep : null, onePage, design, dest, plan, marketOpen: !blockedBy,
    startLabel: startLabel(isReturning(binder, draft)), saveLabel: saveAction.label,
    made: madeEntry ? { name: madeEntry.design.name, inMarket: activeFive(binder, slots.open).includes(madeEntry.uid) } : null,
  });
  const showMeHow = <button type="button" className="text-link forge-show-me-how" data-tour="forge-show-me-how" onClick={howTo.start}>Show me how{draft ? " (the how-to tour)" : ""}</button>;
  const artDesk = <ForgeArtDesk design={design} onScene={changeScene} onField={(key, value) => update({ [key]: value }, key === "picture" ? { ...auto, art: false } : auto)} onUpload={upload} selected={selected} onSelect={setSelected}
    undo={{ can: history.past.length > 0, run: () => stepHistory(undoEdit) }} redo={{ can: history.future.length > 0, run: () => stepHistory(redoEdit) }} />;
  const stepBodies: Record<ForgeStep, ReactNode> = {
    type: <TypeStep design={design} onChange={update} />,
    power: <PowerStep design={design} onChange={update} />,
    effect: <EffectStep design={design} onToggle={toggleEffect} onAmount={setAmount} say={say} />,
    look: <LookStep design={design} nameRef={nameRef} onName={typeName} onNewName={() => update({ name: freshName(design.kind, taken) })} onPose={(scene) => changeScene(scene)} artDesk={artDesk} onNext={() => goStep("finish")} />,
    finish: <FinishStep design={design} plan={plan} dest={dest} onDest={(next) => { setDest(next); say(next === "market" ? "Save and add to my Market." : "Just save it to My cards."); }} five={five} openSlots={slots.open}
      onSwapOut={setSwapOut} blockedBy={blockedBy} changes={changes} note={fromShare ? "A shared card. Save it to keep it in My cards." : null} onSaveCopy={savedEntry ? () => void save(true) : null} />,
  };

  const body = (() => {
    switch (screen) {
      case "build": return <ForgeBuilder design={design} pictures={pictures} step={routeStep} reached={reached} onePage={howTo.onePage} narrow={narrow} title={savedEntry ? savedEntry.design.name : "New card"}
        steps={stepBodies} save={saveAction} pulse={pulse} fresh={fresh} say={say}
        onStep={(step) => goStep(step)} onOnePage={(on) => { setOnePage(on); writeOnePage(on); if (on) setReached(LAST_STEP); }} onClose={goHome} />;
      case "card": {
        if (!shownEntry) return <ForgeMissingCard back={back} />;
        const slot = activeFive(binder, slots.open).indexOf(shownEntry.uid);
        const ready = forgeReadiness(shownEntry.design, shownEntry.uid);
        const sitsOut = !ready.ready ? `It sits out of matches until it is fixed: ${ready.reasons.join(". ")}.` : slot >= 0 && !binder.fiveOn ? "Your Forge Five are switched off on the Play setup, so it sits out until you switch them back on." : null;
        return <ForgeCardScreen entry={shownEntry} pictures={pictures} slot={slot >= 0 ? slot + 1 : null} filled={five.length} sitsOut={sitsOut} fresh={justSaved === shownEntry.uid}
          roster={roster} fighterId={fighterId} onFighter={setFighterId} onPlay={playQuickDuel} onAddToMarket={() => actions.toggleStar(shownEntry)}
          onTest={() => testDesign(shownEntry.design, shownEntry.uid)} onEdit={() => editSaved(shownEntry)} onNew={startNew} onCards={() => navigate({ page: "forge", screen: "binder" })}
          share={shareActions!} sparring={<ForgeSparring design={shownEntry.design} />} />;
      }
      case "binder": return <ForgeBinderScreen back={back} onNew={startNew} binder={binder} slots={slots} pictures={pictures} ledger={ledger} removal={actions.removal} focus={actions.binderFocus} onFocused={actions.clearBinderFocus}
        onOpen={(entry) => openCard(entry.uid)} onRemove={actions.removeSaved} onUndo={() => { if (actions.removal) actions.undo(actions.removal); }} onToggleFive={actions.toggleStar} onMoveFive={actions.moveStar} onPlay={playBinder}
        onExport={actions.exportNow} onImport={(file) => void actions.importFile(file)} />;
      case "recipes": return <ForgeRecipesScreen back={back} pictures={pictures} onPick={startRecipe} />;
      case "improve": return <ForgeImproveScreen report={goldReport} header={goldHeader} />;
      case "fighter": return <ForgeFighterScreen fighterId={route.fighterId} report={goldReport} header={goldHeader} />;
      default: return <ForgeHome binder={binder} slots={slots} pictures={pictures} draft={draft} recipes={RECIPES} recipesShown={HOME_RECIPES} showMeHow={showMeHow}
        onNew={startNew} onContinue={() => void continueDraft()} onRecipe={startRecipe} onAllRecipes={() => navigate({ page: "forge", screen: "recipes" })}
        onCards={() => navigate({ page: "forge", screen: "binder" })} onCard={openCard} onImprove={() => navigate({ page: "forge", screen: "improve" })} onFighter={() => navigate({ page: "forge", screen: "fighter" })} />;
    }
  })();

  return <main className="page-shell shell forge-page" data-screen={screen} aria-label="Card Forge">
    {body}
    {actions.swapFor && <ForgeFiveSwapSheet binder={binder} slots={slots} incoming={actions.swapFor} onSwap={actions.swapIn} onClose={actions.closeSwap} />}
    {screen === "home" && howTo.controls.view.status === "ended" && <TourOffer tour={FORGE_TOUR} onAccept={howTo.start} />}
    <ForgeHowToOverlay tour={FORGE_TOUR} howTo={howTo} />
    <p className="sr-only" aria-live="polite">{announcement}</p>
    <p className="sr-only" role="status">{message}</p>
  </main>;
}

export default CardForgePage;
