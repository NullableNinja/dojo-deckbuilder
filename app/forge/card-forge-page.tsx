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
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import cardsJson from "../data/cards.json";
import { BINDER_MATCH, cleanDesign, costOf, rulesOf, specOf, type ForgeDesign } from "./card-forge";
import { decodeShared } from "./forge-code";
import { activeFive, binderFileName, clearNotice, exportBinder, fiveEntries, importBinder, importMessage, isPictureRef, MAX_FILE_BYTES, moveFive, pictureRef, removeDesign, restoreDesign, saveDesign, serialLabel, setPicture, swapFive, toggleFive, type Binder, type BinderEntry, type Removal } from "./forge-binder";
import { binderNow, commitBinder, useForgeBinder } from "./forge-binder-store";
import { forgetForgedCard, useForgeLedger } from "./forge-ledger-store";
import { discardLater } from "./forge-removals";
import { deleteDraftPicture, deletePicture, getDraftPicture, getPicture, putDraftPicture, putPicture } from "./forge-pictures";
import { forgeSlots, slotsLine } from "./forge-five";
import { clearDraftFrom, draftRecord, draftToOffer, draftWorthKeeping, DRAFT_WRITE_MS, openingDesk, writeDraftTo, writeVisitDesk, type Desk, type DraftRecord } from "./forge-draft";
import { ALL_AUTO, FORGE_STEPS, finishPlan, freshName, newDesign, NO_AUTO, RECIPES, recipeDesign, withChange, type AutoParts, type Destination, type ForgeRecipe, type ForgeStep } from "./forge-flow";
import { changeList, changeText } from "./forge-changes";
import { forgeReadiness } from "./forge-readiness";
import { ForgeFiveSwapSheet, ForgeBinderPanel, type BinderFocus } from "./forge-binder-panel";
import { useCareer } from "../career/use-career";
import { saveKey, saveStorage, visitStorage } from "../platform/save-store.ts";
import type { Scene } from "./forge-scene";
import { emptyHistory, recordEdit, redoEdit, undoEdit, type History } from "./forge-history";
import { ForgeArtDesk } from "./forge-art-desk";
import { careerStore } from "../career/career";
import { readCollection } from "../collection/collection";
import { matchTable } from "../result/match-edition";
import { newSeed } from "../mat/engine-session";
import { queueLaunch } from "../play/launch-queue";
import { usePaperToast, type ToastInput } from "../ui/paper-toast-context";
import { navigate, replaceRoute, type SiteRoute } from "../shell/routing";
import { useMediaQuery } from "../ui/use-media-query";
import { useForgeSharing } from "./forge-sharing";
import { ForgeSparring } from "./forge-sparring-panel";
import { ForgeFighterScreen, ForgeImproveScreen, GoldHeader, useGoldStars } from "./forge-gold-stars";
import type { GoldNotice } from "./forge-gold-notice";
import { ForgeHome, isReturning, RecipeRow, startLabel, type DraftOffer } from "./forge-home";
import { ForgeBuilder, type SaveAction } from "./forge-builder";
import { EffectStep, FinishStep, LookStep, PowerStep, TypeStep } from "./forge-steps";
import { ForgeCardScreen } from "./forge-card-screen";
import { FIRST_MATCH_TOUR, TOURS } from "../learn/tour/tours";
import { holdOffer } from "../learn/tour/offer-hold";
import { TourOffer } from "../learn/tour/guided-tours";
import { ForgeHowToOverlay, useForgeHowTo } from "./forge-how-to";
import "./card-forge.css";

type ForgeRoute = Extract<SiteRoute, { page: "forge" }>;
const ANNOUNCE_DELAY_MS = 400;
/** Where the builder lays out for a phone (app/forge/card-forge.css): the bench, the progress bar and the fixed dock. */
const NARROW_MEDIA = "(max-width: 860px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape)";
/** The builder's layout preference: "page" (all five steps on one page) or "steps". A setting on this device. */
const LAYOUT_KEY = saveKey("paper-fu-forge-layout-v1");
/** How many recipes the home lists before "All recipes". */
const HOME_RECIPES = 3;
/** The Forge's how-to (content/tours/forge-first-card.json): the tour file for the Forge's surface. */
const FORGE_TOUR = TOURS.find((tour) => tour.surface === "forge")!;

/** Shrink an uploaded picture to the art box (640x480, cover) as a small data URL. */
function pictureFrom(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 480;
      const context = canvas.getContext("2d");
      if (!context) { reject(new Error("no canvas")); return; }
      const scale = Math.max(640 / image.width, 480 / image.height);
      const width = image.width * scale, height = image.height * scale;
      context.drawImage(image, (640 - width) / 2, (480 - height) / 2, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("unreadable image")); };
    image.src = url;
  });
}

const FIGHTERS = (cardsJson as unknown as { cards: { catalogId: string; name: string; cardType: string }[] }).cards.filter((card) => card.cardType === "Character");

/** A practice match on the mat: your fighter (picked or random) against a random opponent, the forged cards shuffled in. */
function launchForgeMatch(designs: ForgeDesign[], copies: number, fighterId: string) {
  const specs = designs.map((design, index) => specOf(design, index + 1));
  const opponents = FIGHTERS.filter((card) => card.catalogId !== fighterId);
  const opponentId = opponents[Math.floor(Math.random() * opponents.length)].catalogId;
  queueLaunch({
    mode: "quick-duel", fighterId, opponentId, seed: newSeed(), difficulty: "certified",
    // Dealt in the printing the edition policy names for the Forge (the Second Printing) with the forged cards on the
    // table, each played as its effect program (engine/custom-cards.mjs); they go into your deck and the opening hand is
    // redealt.
    table: forgeTestTable(specs),
    position: { seats: [{ deck: specs.flatMap((spec) => Array.from({ length: copies }, () => spec.catalogId)), redeal: true }] },
    event: { kind: "forge", id: "test" },
  });
  navigate({ page: "playtest" });
}

/** The test bench's table: the Forge's printing with the forged cards on it. */
const forgeTestTable = (specs: ReturnType<typeof specOf>[]) => matchTable("forge", { tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[], customCards: specs });

/** The adapter's device or visit store (app/platform/save-store.ts), or null where browser storage is blocked. */
const storageOf = (kind: "local" | "session") => { const store = kind === "local" ? saveStorage : visitStorage; return store.available ? store : null; };
const readOnePage = () => { try { return saveStorage.getItem(LAYOUT_KEY) === "page"; } catch { /* storage blocked or the record unreadable: use the fallback */ return false; } };
const writeOnePage = (on: boolean) => { try { saveStorage.setItem(LAYOUT_KEY, on ? "page" : "steps"); } catch { /* storage blocked: the choice lasts this visit */ } };
const stepAt = (step: ForgeStep | undefined) => Math.max(0, FORGE_STEPS.indexOf(step ?? "type"));
const LAST_STEP = FORGE_STEPS.length - 1;

/** A crypto-backed number in [0, 1) for new uids (app/forge/forge-binder.ts takes the generator, so tests can seed it). */
const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
/** How long a removed design waits for Undo. */
const UNDO_MS = 6000;

/** The draft's uploaded picture in IndexedDB follows the desk: kept while it has one, removed when it is gone. */
async function keepDraftPicture(picture: string | null | undefined, last: { current: string | null }) {
  const inline = picture?.startsWith("data:") ? picture : null;
  if (inline === last.current) return;
  last.current = inline;
  if (inline) await putDraftPicture(inline);
  else await deleteDraftPicture();
}

function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

const FRESH_MS = 700;
/**
 * Feedback when the card changes. `pulse` is "a" or "b", alternating with each change of `signature` (CSS restarts the
 * settle and tick animations on it), or undefined at first. `fresh` is true for a moment after a change: the rules
 * show in ember ink, a colour change only, so it stays when reduced motion removes the movement.
 */
function useChangeFeedback(signature: string) {
  const [count, setCount] = useState(0);
  const [fresh, setFresh] = useState(false);
  const last = useRef(signature);
  useEffect(() => {
    if (signature === last.current) return;
    last.current = signature;
    setCount((value) => value + 1);
    setFresh(true);
    const timer = window.setTimeout(() => setFresh(false), FRESH_MS);
    return () => window.clearTimeout(timer);
  }, [signature]);
  return { pulse: count ? (count % 2 ? "a" : "b") : undefined, fresh };
}

type ForgeToast = Omit<ToastInput, "eyebrow" | "group">;
/** A toast as the status region says it. */
const spoken = (input: ForgeToast) => `${input.title}. ${input.message ?? ""}`.trim();
const NOT_KEPT: ForgeToast = { kind: "warning", title: "Not saved", message: "This browser's storage is full or blocked, so nothing was changed. Export your cards from My cards to keep a copy.", duration: 6000 };

const sameDesign = (a: ForgeDesign, b: ForgeDesign) => JSON.stringify(a) === JSON.stringify(b);

/** Download a file: the binder export (text) or a postcard (an image). */
function download(name: string, contents: string | Blob) {
  const url = URL.createObjectURL(typeof contents === "string" ? new Blob([contents], { type: "application/json" }) : contents);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Stored pictures for these designs, loaded from IndexedDB once each, by uid. */
function usePictures(designs: ForgeDesign[]) {
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const wanted = designs.map((design) => design.picture).filter(isPictureRef).map((ref) => ref.slice(4)).filter((uid) => !(uid in pictures));
  useEffect(() => {
    let live = true;
    for (const uid of new Set(wanted)) void getPicture(uid).then((url) => { if (live && url) setPictures((current) => ({ ...current, [uid]: url })); });
    return () => { live = false; };
  }, [wanted.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const remember = (uid: string, url: string) => setPictures((current) => ({ ...current, [uid]: url }));
  return { pictures, remember };
}

/** Pictures still inline in the binder (a design from the old store) move to IndexedDB, once, in the background. */
function useMovePicturesOut() {
  useEffect(() => {
    const inline = binderNow().designs.filter((entry) => entry.design.picture?.startsWith("data:"));
    if (!inline.length) return;
    void Promise.all(inline.map(async (entry) => ({ uid: entry.uid, ok: await putPicture(entry.uid, entry.design.picture!) }))).then((moved) => {
      const next = moved.filter((result) => result.ok).reduce((binder, { uid }) => setPicture(binder, uid, pictureRef(uid)), binderNow());
      if (moved.some((result) => result.ok)) commitBinder(next);
    });
  }, []);
}

/** The names a new or edited card should not repeat: every card in the binder except the one being edited. */
const namesBesides = (binder: Binder, uid: string | null) => binder.designs.filter((entry) => entry.uid !== uid).map((entry) => entry.design.name);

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
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [binderFocus, setBinderFocus] = useState<BinderFocus | null>(null);
  const [swapFor, setSwapFor] = useState<BinderEntry | null>(null);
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

  // The draft: this visit's desk in sessionStorage, and a draft worth offering back in localStorage, written at most
  // every DRAFT_WRITE_MS while editing and again when the page is hidden. While an earlier draft waits on the home, it
  // is left as it is. `draftPicture` is the uploaded picture last kept in IndexedDB (undefined while this visit's
  // picture is still loading, so nothing deletes it first).
  const draftPicture = useRef<string | null | undefined>(opening.visitPicture ? undefined : null);
  const warnedNotKept = useRef(false);
  const writeDraft = useRef<() => void>(() => undefined);
  writeDraft.current = () => {
    const record = draftRecord(desk, new Date().toISOString());
    writeVisitDesk(storageOf("session"), record, Boolean(pending), binderNow());
    if (pending || draftPicture.current === undefined) return;
    void keepDraftPicture(desk.design.picture, draftPicture as { current: string | null });
    if (!draftWorthKeeping(record, binderNow())) { clearDraftFrom(storageOf("local")); return; }
    if (!writeDraftTo(storageOf("local"), record).ok && !warnedNotKept.current) {
      warnedNotKept.current = true;
      toast({ kind: "note", title: "Drafts are not kept in this window", message: "Save a card to keep it: an unsaved card goes when this window closes.", duration: 5200 });
    }
  };
  useEffect(() => { const timer = window.setTimeout(() => writeDraft.current(), DRAFT_WRITE_MS); return () => window.clearTimeout(timer); }, [desk, pending]);
  useEffect(() => {
    const flush = () => writeDraft.current();
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  // This visit's uploaded picture comes back from IndexedDB.
  useEffect(() => {
    if (!opening.visitPicture) return;
    void getDraftPicture().then((url) => {
      draftPicture.current = url;
      if (url) setDesk((current) => current.design.picture ? current : { ...current, design: { ...current.design, picture: url } });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  // A removed design waits UNDO_MS for Undo (here or on its toast); then its stored picture and its record go too,
  // even when a later removal or leaving the Forge has taken its Undo strip away.
  useEffect(() => {
    if (!removal) return;
    const timer = window.setTimeout(() => setRemoval((current) => (current === removal ? null : current)), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removal]);
  const discardRemoved = (entry: BinderEntry) => {
    if (isPictureRef(entry.design.picture)) void deletePicture(entry.uid);
    forgetForgedCard(entry.uid);
  };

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

  /** Keep a new binder, or say it could not be kept (and offer Export). */
  const persist = (next: Binder) => {
    const result = commitBinder(next);
    if (!result.ok) toast({ ...NOT_KEPT, action: { label: "Export", onAct: () => exportNow() } });
    return result.ok;
  };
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

  /** Star or unstar a binder design. With every open slot filled, the swap sheet asks which card makes room. */
  const toggleStar = (entry: BinderEntry) => {
    const { binder: next, result } = toggleFive(binder, entry.uid, slots.open);
    if (result === "full") { setSwapFor(entry); return; }
    if (!persist(next)) return;
    const filled = activeFive(next, slots.open).length;
    say(result === "added" ? `${entry.design.name} is in your Market. ${slotsLine(filled, slots)}.` : `${entry.design.name} left your Market. It stays in My cards. ${slotsLine(filled, slots)}.`);
  };
  const swapIn = (out: BinderEntry) => {
    if (!swapFor) return;
    const incoming = swapFor;
    setSwapFor(null);
    if (persist(swapFive(binder, out.uid, incoming.uid))) say(`${incoming.design.name} took ${out.design.name}'s slot in your Market. ${out.design.name} stays in My cards.`);
  };
  const moveStar = (uid: string, step: -1 | 1) => {
    const next = moveFive(binder, uid, step);
    if (next === binder || !persist(next)) return;
    const entry = binder.designs.find((other) => other.uid === uid);
    say(`${entry?.design.name ?? "Card"} moved to slot ${next.five.indexOf(uid) + 1}.`);
  };

  /** Undo a removal: from My cards' strip or the toast's button. */
  const undo = (removed: Removal) => {
    const restored = restoreDesign(binderNow(), removed, slots.open);
    const slotTaken = removed.fiveIndex >= 0 && !restored.five.includes(removed.entry.uid);
    if (!persist(restored)) return;
    say(`${removed.entry.design.name} is back. ${slotTaken ? "Its Forge Five slot is taken now; star it again to swap it in." : "Back in My cards, Forge Five slot and all."}`);
    setRemoval(null);
    setBinderFocus({ uid: removed.entry.uid, at: Date.now() });
  };
  /** Remove a design; focus moves to `nextUid` (the card shown after it), and its Undo waits in its place. */
  const removeSaved = (entry: BinderEntry, nextUid: string | null) => {
    const { binder: next, removal: removed } = removeDesign(binder, entry.uid);
    if (!removed || !persist(next)) return;
    setRemoval(removed);
    discardLater(removed, { wait: UNDO_MS, binderNow, discard: discardRemoved });
    setBinderFocus({ uid: nextUid, at: Date.now() });
    say(`${entry.design.name} removed. Undo puts it back, Forge Five slot and all.`);
  };

  function exportNow() {
    const now = new Date();
    download(binderFileName(now), JSON.stringify(exportBinder(binderNow(), now.toISOString()), null, 1));
    toast({ kind: "stamp", title: "Cards exported", message: "Every card and your Forge Five. Pictures you uploaded stay on this device.", duration: 3600 });
  }
  const importFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) { toast({ kind: "warning", title: "Not imported", message: "That file is too large to be a Forge binder.", duration: 4200 }); return; }
    try {
      const result = importBinder(binderNow(), await file.text(), { now: new Date().toISOString(), random: cryptoRandom, slots: slots.open });
      if (persist(result.binder)) toast({ kind: "stamp", title: "Cards imported", message: importMessage(result), duration: 5200 });
    } catch (error) { toast({ kind: "warning", title: "Not imported", message: error instanceof Error ? error.message : "That file is not a Forge binder.", duration: 4200 }); }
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
        if (!shownEntry) return <section className="forge-screen" aria-labelledby="forge-missing-title">{back}<h1 id="forge-missing-title">That card is not in My cards</h1><p className="forge-hint">It may have been removed. Your other cards are in My cards.</p><button type="button" className="button ghost" onClick={() => navigate({ page: "forge", screen: "binder" })}>My cards</button></section>;
        const slot = activeFive(binder, slots.open).indexOf(shownEntry.uid);
        const ready = forgeReadiness(shownEntry.design, shownEntry.uid);
        const sitsOut = !ready.ready ? `It sits out of matches until it is fixed: ${ready.reasons.join(". ")}.` : slot >= 0 && !binder.fiveOn ? "Your Forge Five are switched off on the Play setup, so it sits out until you switch them back on." : null;
        return <ForgeCardScreen entry={shownEntry} pictures={pictures} slot={slot >= 0 ? slot + 1 : null} filled={five.length} sitsOut={sitsOut} fresh={justSaved === shownEntry.uid}
          roster={roster} fighterId={fighterId} onFighter={setFighterId} onPlay={playQuickDuel} onAddToMarket={() => toggleStar(shownEntry)}
          onTest={() => testDesign(shownEntry.design, shownEntry.uid)} onEdit={() => editSaved(shownEntry)} onNew={startNew} onCards={() => navigate({ page: "forge", screen: "binder" })}
          share={shareActions!} sparring={<ForgeSparring design={shownEntry.design} />} />;
      }
      case "binder": return <div className="forge-screen">
        <div className="forge-screen-bar">{back}<button type="button" className="button primary" onClick={startNew}>+ New card</button></div>
        <ForgeBinderPanel binder={binder} slots={slots} openUid={null} pictures={pictures} ledger={ledger} removal={removal} focus={binderFocus} onFocused={() => setBinderFocus(null)} storedBytes={JSON.stringify(binder).length}
          onOpen={(entry) => openCard(entry.uid)} onRemove={removeSaved} onUndo={() => { if (removal) undo(removal); }} onToggleFive={toggleStar} onMoveFive={moveStar} onPlay={playBinder}
          empty={<><p className="forge-hint">No cards yet. Make one in five short steps, or start from a recipe.</p><div className="forge-start-actions"><button type="button" className="button primary" onClick={startNew}>Start my first card</button><button type="button" className="button ghost" onClick={() => navigate({ page: "forge", screen: "recipes" })}>Recipes</button></div></>}
          onExport={exportNow} onImport={(file) => void importFile(file)} />
      </div>;
      case "recipes": return <section className="forge-screen" aria-labelledby="forge-recipes-page-title">
        {back}
        <span className="eyebrow">Recipes</span>
        <h1 id="forge-recipes-page-title">Ready-made cards</h1>
        <p className="forge-lead">Each one is a finished, fairly priced card. It opens on the last step: change anything, then save it.</p>
        <ul className="forge-recipes">{RECIPES.map((recipe) => <RecipeRow key={recipe.id} recipe={recipe} pictures={pictures} onPick={startRecipe} />)}</ul>
      </section>;
      case "improve": return <ForgeImproveScreen report={goldReport} header={goldHeader} />;
      case "fighter": return <ForgeFighterScreen fighterId={route.fighterId} report={goldReport} header={goldHeader} />;
      default: return <ForgeHome binder={binder} slots={slots} pictures={pictures} draft={draft} recipes={RECIPES} recipesShown={HOME_RECIPES} showMeHow={showMeHow}
        onNew={startNew} onContinue={() => void continueDraft()} onRecipe={startRecipe} onAllRecipes={() => navigate({ page: "forge", screen: "recipes" })}
        onCards={() => navigate({ page: "forge", screen: "binder" })} onCard={openCard} onImprove={() => navigate({ page: "forge", screen: "improve" })} onFighter={() => navigate({ page: "forge", screen: "fighter" })} />;
    }
  })();

  return <main className="page-shell shell forge-page" data-screen={screen} aria-label="Card Forge">
    {body}
    {swapFor && <ForgeFiveSwapSheet binder={binder} slots={slots} incoming={swapFor} onSwap={swapIn} onClose={() => setSwapFor(null)} />}
    {screen === "home" && howTo.controls.view.status === "ended" && <TourOffer tour={FORGE_TOUR} onAccept={howTo.start} />}
    <ForgeHowToOverlay tour={FORGE_TOUR} howTo={howTo} />
    <p className="sr-only" aria-live="polite">{announcement}</p>
    <p className="sr-only" role="status">{message}</p>
  </main>;
}

export default CardForgePage;
