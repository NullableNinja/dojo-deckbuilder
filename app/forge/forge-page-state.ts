// The Card Forge page's state and moves (app/forge/card-forge-page.tsx renders them): the status voice, the desk and its
// settings, the route sync, the draft on offer, the scene edits, the fighter pick, saving, and the starting points.
// Each hook is one slice of the page; the page calls them in this order every render. Nothing here decides a rule.
import { useEffect, useMemo, useRef, useState } from "react";
import { cleanDesign, type ForgeDesign } from "./card-forge";
import { decodeShared } from "./forge-code";
import { activeFive, clearNotice, isPictureRef, pictureRef, saveDesign, serialLabel, setPicture, swapFive, toggleFive, type BinderEntry } from "./forge-binder";
import { binderNow, commitBinder, useForgeBinder } from "./forge-binder-store";
import { useForgeLedger } from "./forge-ledger-store";
import { deleteDraftPicture, getDraftPicture, getPicture, putPicture } from "./forge-pictures";
import { forgeSlots } from "./forge-five";
import { clearDraftFrom, openingDesk, draftToOffer, type Desk, type DraftRecord } from "./forge-draft";
import { ALL_AUTO, finishPlan, newDesign, NO_AUTO, recipeDesign, withChange, type AutoParts, type Destination, type ForgeRecipe, type ForgeScreen, type ForgeStep } from "./forge-flow";
import { forgeReadiness } from "./forge-readiness";
import { useCareer } from "../career/use-career";
import type { Scene } from "./forge-scene";
import { emptyHistory, recordEdit, type History, undoEdit } from "./forge-history";
import { careerStore } from "../career/career";
import { readCollection } from "../collection/collection";
import { usePaperToast } from "../ui/paper-toast-context";
import { navigate, replaceRoute, type SiteRoute } from "../shell/routing";
import { useMediaQuery } from "../ui/use-media-query";
import { useForgeSharing } from "./forge-sharing";
import { readOnePage } from "./forge-layout";
import { useGoldStars } from "./forge-gold-stars";
import { FIGHTERS, lastForgeOpponent } from "./forge-match-launch";
import { useBinderActions } from "./forge-binder-actions";
import { useDraftKeeper } from "./forge-draft-keeper";
import { cryptoRandom, download, LAST_STEP, namesBesides, pictureFrom, sameDesign, spoken, stepAt, storageOf, useMovePicturesOut, usePictures, UNDO_MS, type ForgeToast } from "./forge-page-tools";
import { softFailure } from "../platform/soft-failure.ts";
import { scrollPageTo } from "../ui/page-scroll";

export type ForgeRoute = Extract<SiteRoute, { page: "forge" }>;
/** Where the builder lays out for a phone (app/forge/card-forge.css): the bench, the progress bar and the fixed dock. */
const NARROW_MEDIA = "(max-width: 860px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape)";

/** The status region's message, and the Forge's two ways to speak: `say` (status only) and `toast` (a toast, also said). */
export function useForgeVoice() {
  const pushToast = usePaperToast();
  const [message, setMessage] = useState("");
  // A repeated message gets a trailing no-break space, so the status region still announces it.
  const say = (text: string) => setMessage((previous) => (previous === text ? `${text} ` : text));
  /** Forge news: one Forge toast at a time (the "forge" group, each replacing the last), always also said in the status region. */
  const toast = (input: ForgeToast) => {
    say(spoken(input));
    pushToast({ eyebrow: "Card Forge", group: "forge", ...input });
  };
  return { message, say, toast };
}
export type ForgeVoice = ReturnType<typeof useForgeVoice>;

/** The desk (the card being made) and every page setting around it. */
export function useForgeDesk(route: ForgeRoute) {
  const [opening] = useState(() => openingDesk(route.code, storageOf("session"), decodeShared));
  const [desk, setDesk] = useState<Desk>(opening.desk);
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
  const { pictures, remember } = usePictures([desk.design, desk.original, ...binder.designs.map((entry) => entry.design)]);
  const nameRef = useRef<HTMLInputElement>(null);
  const narrow = useMediaQuery(NARROW_MEDIA);
  useMovePicturesOut();
  return {
    opening, desk, setDesk, pending, setPending, binder, ledger, slots, wallet, reached, setReached, auto, setAuto, dest, setDest,
    swapOut, setSwapOut, onePage, setOnePage, justSaved, setJustSaved, made, setMade, history, setHistory, selected, setSelected,
    pictures, remember, nameRef, narrow,
  };
}
export type ForgeDesk = ReturnType<typeof useForgeDesk>;

/** Changing the desk and moving between screens; the builder's step and a share link follow the address. */
export function useDeskMoves(route: ForgeRoute, desk: ForgeDesk, { say }: ForgeVoice) {
  const screen: ForgeScreen = route.code ? "build" : route.screen ?? "home";
  const routeStep: ForgeStep = route.step ?? "type";
  const { opening, binder, auto, setDesk, setHistory, setSelected, setDest, setSwapOut, setAuto, setReached, setJustSaved } = desk;
  const taken = namesBesides(binder, desk.desk.openUid);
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
  /** One of the Forge's own screens that needs nothing more than its name. */
  const goHomeTo = (screen: "binder" | "recipes" | "improve" | "fighter") => navigate({ page: "forge", screen });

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
  }, [screen, routeStep]); // eslint-disable-line react-hooks/exhaustive-deps
  // Any screen but the builder starts at its top (the builder scrolls itself, step by step).
  useEffect(() => { if (screen !== "build") scrollPageTo(0); }, [screen, route.uid]);
  // The Done stamp lands once: leaving the card's screen ends it.
  useEffect(() => { if (screen !== "card") setJustSaved(null); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  return { screen, routeStep, taken, update, load, goStep, goHome, goHomeTo, openCard };
}
export type DeskMoves = ReturnType<typeof useDeskMoves>;

/** The draft an earlier visit left: kept while the desk changes, picked back up, or set aside with Undo. */
export function useDraftOffer(route: ForgeRoute, desk: ForgeDesk, { toast }: ForgeVoice, moves: DeskMoves) {
  const { pending, setPending, setDesk, setAuto, setReached } = desk;
  const { draftPicture, flushDraft } = useDraftKeeper({ desk: desk.desk, pending, visitPicture: desk.opening.visitPicture, setDesk, toast });

  /** Open a draft on the desk, with its picture (already loaded from IndexedDB, or none). */
  const restoreDraft = (record: DraftRecord, picture: string | null) => {
    setPending(null);
    draftPicture.current = picture;
    moves.load(picture ? { ...record.desk.design, picture } : record.desk.design, { openUid: record.desk.openUid, fromShare: record.desk.fromShare, ...(record.desk.origin ? { origin: record.desk.origin } : {}), ...(record.desk.step ? { step: record.desk.step } : {}) }, `Picked up ${record.desk.design.name} where you left off.`);
    setDesk((current) => ({ ...current, original: record.desk.original }));
    setAuto(NO_AUTO);
    setReached(record.desk.openUid || record.desk.fromShare ? LAST_STEP : stepAt(record.desk.step));
  };
  const pictureOf = async (record: DraftRecord) => record.picture ? await getDraftPicture() : null;
  const resumeDraft = async (record: DraftRecord) => restoreDraft(record, await pictureOf(record));
  /** Start fresh: the offered draft is set aside, kept in memory for one Undo. */
  const setAsideDraft = async (record: DraftRecord) => {
    const picture = await pictureOf(record);
    toast({ kind: "note", title: "Draft set aside", message: `${record.desk.design.name} is set aside. Undo brings it back.`, duration: UNDO_MS, action: { label: "Undo", onAct: () => { restoreDraft(record, picture); moves.goStep(record.desk.step ?? "type"); } } });
  };
  // The builder opened straight from an address while an earlier draft waits: that draft is the one to carry on.
  useEffect(() => { if (moves.screen === "build" && pending && !route.code) void resumeDraft(pending); }, [moves.screen]); // eslint-disable-line react-hooks/exhaustive-deps
  return { draftPicture, flushDraft, resumeDraft, setAsideDraft };
}
export type DraftOffer = ReturnType<typeof useDraftOffer>;

/** The builder's edits: the scene (with undo and redo), the effects and the name. */
export function deskEdits(desk: ForgeDesk, { say }: ForgeVoice, { update }: DeskMoves) {
  const { history, setHistory, setAuto, setDesk, selected, setSelected, auto } = desk;
  const design = desk.desk.design;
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
  return { changeScene, stepHistory, toggleEffect, setAmount, typeName };
}

/** The fighter the practice match deals you: the first one your collection owns. */
export function useFighterPick() {
  const owns = useMemo(() => readCollection("career", careerStore.get()).owns, []);
  const roster = FIGHTERS.filter((card) => owns(card.catalogId));
  const [fighterId, setFighterId] = useState(() => roster[0]?.catalogId ?? FIGHTERS[0].catalogId);
  const [repeatOpponent, setRepeatOpponent] = useState(false);
  const lastOpponent = lastForgeOpponent();
  const repeatable = lastOpponent?.catalogId === fighterId ? undefined : lastOpponent;
  return { roster, fighterId, setFighterId, repeatOpponent, setRepeatOpponent, repeatable, previousOpponent: repeatOpponent ? repeatable?.catalogId : undefined };
}

/** An uploaded picture onto the desk; one that will not load says so. */
export function pictureUpload(desk: ForgeDesk, { toast }: ForgeVoice, { update }: DeskMoves) {
  return async (file: File | undefined) => {
    if (!file) return;
    try { update({ picture: await pictureFrom(file) }, { ...desk.auto, art: false }); desk.setAuto((current) => ({ ...current, art: false })); } catch (error) { softFailure("forge: picture upload", error); toast({ kind: "warning", title: "That picture would not load", message: "Try a PNG, JPEG or WebP image.", duration: 3200 }); }
  };
}

/** Where saving the desk would put the card (My cards, or the Market and which slot), and whether it changed. */
export function savePlan(desk: ForgeDesk) {
  const { binder, slots, dest, swapOut } = desk;
  const { design, openUid } = desk.desk;
  const savedEntry = binder.designs.find((entry) => entry.uid === openUid);
  const readiness = forgeReadiness(design, openUid ?? 1);
  const blockedBy = !readiness.ready ? `It can't join your Market yet: ${readiness.reasons[0]}. It saves to My cards.` : null;
  const plan = finishPlan({ dest, binder, slots: slots.open, uid: openUid, swapOut, blockedBy });
  const unchanged = Boolean(savedEntry && sameDesign(savedEntry.design, design));
  return { savedEntry, blockedBy, plan, unchanged };
}
export type SavePlan = ReturnType<typeof savePlan>;

/** Store the desk's picture for a binder design: an uploaded one, or another design's stored one (a copy). */
async function storePicture(desk: ForgeDesk, uid: string): Promise<"kept" | "none" | "lost"> {
  const picture = desk.desk.design.picture;
  if (!picture || picture === pictureRef(uid)) return picture ? "kept" : "none";
  const url = isPictureRef(picture) ? desk.pictures[picture.slice(4)] ?? await getPicture(picture.slice(4)) : picture;
  if (!url || !await putPicture(uid, url)) return "lost";
  desk.remember(uid, url);
  return commitBinder(setPicture(binderNow(), uid, pictureRef(uid))).ok ? "kept" : "lost";
}

type Persist = (next: ReturnType<typeof binderNow>) => boolean;

/**
 * Save the desk: over the open binder design, or (`asCopy`, or nothing open) as a new one with the next serial. With
 * the Market chosen it also takes a Forge Five slot (or the slot of the card picked to swap out), in the same write.
 * The card's own screen then says where it went.
 */
export function deskSaver(desk: ForgeDesk, { say, toast }: ForgeVoice, moves: DeskMoves, offer: DraftOffer, persist: Persist, { savedEntry, plan, unchanged }: SavePlan) {
  const { binder, slots, pending, setDesk, setAuto, setJustSaved, setMade } = desk;
  const { design, openUid } = desk.desk;
  return async (asCopy = false) => {
    if (!asCopy && unchanged && savedEntry && plan.kind !== "room" && plan.kind !== "swap") { setMade(savedEntry.uid); moves.openCard(savedEntry.uid); return; }
    // The binder holds only a reference to a picture (one is about 400 KB as text): a new one is stored in
    // IndexedDB under the saved card's uid once the write is kept (storePicture below).
    const keepsPicture = !asCopy && savedEntry && design.picture === pictureRef(savedEntry.uid);
    const { binder: filed, entry, created } = saveDesign(binder, { ...design, picture: keepsPicture ? design.picture : null }, { openUid, asCopy, origin: desk.desk.origin, now: new Date().toISOString(), random: cryptoRandom });
    let next = filed;
    if (!asCopy && plan.kind === "room") next = toggleFive(next, entry.uid, slots.open).binder;
    if (!asCopy && plan.kind === "swap" && plan.out) next = swapFive(next, plan.out, entry.uid);
    if (!persist(next)) return;
    // A draft from an earlier visit still on offer is not this desk's draft, so saving leaves it for the player.
    if (!pending) { clearDraftFrom(storageOf("local")); offer.draftPicture.current = null; void deleteDraftPicture(); }
    const kept = cleanDesign(design);
    setDesk((current) => ({ ...current, openUid: entry.uid, fromShare: false, origin: undefined, original: kept }));
    setAuto(NO_AUTO);
    const pictureResult = await storePicture(desk, entry.uid);
    if (pictureResult === "kept") setDesk((current) => current.openUid === entry.uid ? { ...current, design: { ...current.design, picture: pictureRef(entry.uid) } } : current);
    const inMarket = activeFive(next, slots.open).includes(entry.uid);
    const words = `${design.name} ${asCopy ? "saved as a copy" : created ? "saved" : "saved with your changes"}${inMarket ? " and in your Market" : " in My cards"}. ${serialLabel(entry.serial)}.`;
    if (pictureResult === "lost") toast({ kind: "warning", title: `${design.name} saved`, message: "This browser would not store the picture, so the card was saved without it. Your scene shows instead.", duration: 5200 });
    else say(words);
    setJustSaved(entry.uid);
    setMade(entry.uid);
    moves.openCard(entry.uid);
  };
}

/** The binder actions and the shared card's share actions (hooks, in the page's order). */
export function useBinderAndSharing(route: ForgeRoute, desk: ForgeDesk, voice: ForgeVoice, screen: string) {
  const actions = useBinderActions({ binder: desk.binder, slots: desk.slots, toast: voice.toast, say: voice.say });
  const shownEntry = screen === "card" ? desk.binder.designs.find((entry) => entry.uid === route.uid) ?? null : null;
  const shareActions = useForgeSharing(shownEntry, desk.pictures, { toast: voice.toast, say: voice.say, download });
  return { actions, shownEntry, shareActions };
}

/** The ways onto the builder: a new card, a recipe, the waiting draft, or a saved card to edit. */
export function startingPoints(desk: ForgeDesk, moves: DeskMoves, offer: DraftOffer) {
  const { binder, pending, setPending, setAuto, setReached } = desk;
  const { load, goStep } = moves;
  /** A new card: a fresh name and a picture that fits, on step 1. An earlier draft waiting on the home is set aside (with Undo). */
  const startNew = () => {
    if (pending) { setPending(null); void offer.setAsideDraft(pending); }
    load(newDesign(namesBesides(binder, null)), { openUid: null, fromShare: false }, "A new card. Step 1 of 5: what kind of card?");
    setAuto(ALL_AUTO);
    setReached(0);
    goStep("type");
  };
  /** A recipe: a finished card, straight to Finish (Save and add to my Market is one tap away). */
  const startRecipe = (recipe: ForgeRecipe) => {
    if (pending) { setPending(null); void offer.setAsideDraft(pending); }
    const next = recipeDesign(recipe, namesBesides(binder, null));
    load(next, { openUid: null, fromShare: false, origin: "template" }, `Started from a recipe: ${next.name}. Change anything, or save it.`);
    setAuto(ALL_AUTO);
    setReached(LAST_STEP);
    goStep("finish");
  };
  const continueDraft = async () => {
    if (pending) { await offer.resumeDraft(pending); goStep(pending.desk.step ?? "type"); return; }
    goStep(desk.desk.step ?? "type");
  };
  const editSaved = (entry: BinderEntry) => {
    const notice = entry.notice?.length ? ` Updated by the Forge: ${entry.notice.join(", ")}.` : "";
    if (notice) commitBinder(clearNotice(binderNow(), entry.uid));
    load(entry.design, { openUid: entry.uid, fromShare: false }, `Editing ${entry.design.name}, ${serialLabel(entry.serial)}.${notice}`);
    setAuto(NO_AUTO);
    setReached(LAST_STEP);
    goStep("type");
  };
  return { startNew, startRecipe, continueDraft, editSaved };
}
