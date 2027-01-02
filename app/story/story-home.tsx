// Story Mode's home (framework §8.2, M1.5): the Saga on the Story route. #campaigns/story is the arc and chapter picker;
// #campaigns/story/board is the chapter board of the run in progress. The run is saved after every action as seed +
// action log (app/story/story-store.ts), so a reload mid-board restores it. Bouts go to the real mat as the protagonist
// (app/story/story-launch.ts); a result the mat noted is filed into the run when the board is opened again, so a reload
// mid-bout loses nothing. Watching a bout plays it on the engine and shows the bout reel (app/story/story-watch.tsx, loaded on
// demand). A finished run is filed once into the Saga, which pays its Gold Stars. Bookkeeping and wiring only: the
// rules are the engine's.
import { fileStoryStars } from "../forge/story-stars";
import { Suspense, useCallback, useEffect, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { cardMotionDisabled } from "../cards/card-motion";
import { navigate, replaceRoute } from "../shell/routing";
import { newRunSeed } from "../ladder/run-seeds";
import { loadSagaChapters, sagaChapterReady, sagaEnv } from "./story-package";
import type { SagaShelf, SpineArc } from "./story-arc";
import type { ArcCompleteView } from "./story-arc-complete";
import { actPageClosedBy } from "./story-act-page.ts";
import { ClosedRunNotice } from "./story-closed-notice";
import { fileCampaignWin } from "../career/campaign-rewards";
import { WorldBulletins, type Bulletin } from "./story-world";
import { sagaNames } from "./story-assets";
import { SAGA_KEY, V1_KEY, actsOpened, arcGrantKey, arcHandoff, chapterStamp, nextOnDocket, sagaSpine } from "../../engine/story/saga.mjs";
import { usePaperToast } from "../ui/paper-toast-context";
import { SagaChapterPlay, type BoutExtra, type BoutFile, type BoutWay } from "./story-play";
import { dropAhead } from "./story-odds";
import { boutContext, boutOnMat, launchSagaBout, takeOverSagaBout, resumeSagaBout, sagaBoutResult, SAGA_EVENT, type SagaBout } from "./story-launch";
import { useBoardBoutReturn } from "./story-bout-return";
import {
  absorbV1, atRunStep, boutKey, fileChapterWin, commitSaga, fileBoutResult, finishRun, forgeMaterialIn, holdsLog, pickKeepsake, readSaga, reconcileSaga, runState, sagaProgress, withSceneCheckpoint,
  chapterInPlay, playChapter, startHandoff, withActions, withBoutOut, type Saga, type SagaRun, type WorldBulletin as WorldBulletinRecord,
} from "./story-store";
import type { RunAction, RunEnv, RunState } from "./story-view.ts";
import { chapterReplayLine } from "../replay/replay-merit";
import { sagaHaptic } from "./story-foley";
import type { SavedSession } from "../mat/engine-session";
import { ENGINE_DUEL_STORAGE_KEY } from "../play/launch-queue";
import { saveStorage } from "../platform/save-store.ts";

/** The bout the mat holds (a Story bout taken over and left there), for a hand-back. */
function matSave(key: string) {
  const raw = saveStorage.getItem(ENGINE_DUEL_STORAGE_KEY);
  if (!raw) return null;
  try {
    const save = JSON.parse(raw) as SavedSession | null;
    return save?.setup.event?.kind === SAGA_EVENT && save.setup.event.id === key ? { raw, save } : null;
  } catch { return null; }
}
const isSameMatSave = (raw: string) => saveStorage.getItem(ENGINE_DUEL_STORAGE_KEY) === raw;
function clearMatSave(raw: string) {
  if (!isSameMatSave(raw)) return;
  try { saveStorage.removeItem(ENGINE_DUEL_STORAGE_KEY); } catch { /* storage blocked: the mat keeps it */ }
}
import "./story.css";
import { softFailure } from "../platform/soft-failure.ts";
import { chapterLabel } from "./story-chapter-label";
import { COMING_SOON_NEXT_STEP, comingSoonLine, comingSoonWords } from "./story-docket-words";
const SagaArcPicker = lazyWithRetry(() => import("./story-arc").then((module) => ({ default: module.SagaArcPicker })));
const KeepsakePicker = lazyWithRetry(() => import("./story-keepsake").then((module) => ({ default: module.KeepsakePicker })));
const SagaWatch = lazyWithRetry(() => import("./story-watch"));
const SagaLedger = lazyWithRetry(() => import("./story-ledger"));
const NightShiftDesk = lazyWithRetry(() => import("../today/today-night-shift").then((module) => ({ default: module.NightShiftDesk })));
// The arc's finale screen shows once an arc is won: it loads then, so the board's first paint stays in its budget.
const SagaFinale = lazyWithRetry(() => import("./story-finale").then((module) => ({ default: module.SagaFinale })));

/** A run that has just ended, kept on screen for its receipt after the Saga has filed it; `arcComplete` when it won the arc. */
type Finished = { run: SagaRun; granted: number; won: boolean; arcComplete: ArcCompleteView | null; shardFiled: boolean; foil: string | null; worldChanges: WorldBulletinRecord[] };
type Watching = { bout: SagaBout; key: string; file: BoutFile; foresee?: BoutExtra["foresee"]; from?: NonNullable<ReturnType<typeof matSave>>; onward?: boolean; carryOn?: boolean };

/** Files whatever is waiting: a bout result the mat noted, then a run that has ended. Idempotent. */
/** The Saga on screen, and the run just finished (its receipt) when there is one. */
type Settled = { saga: Saga; finished: Finished | null };

function settle(env: RunEnv): Settled {
  let saga = readSaga();
  const loaded = reconcileSaga(env, absorbV1(env, saga));
  if (loaded !== saga) saga = commitSaga((stored) => reconcileSaga(env, absorbV1(env, stored))) ?? loaded;
  const filed = fileBoutResult(env, saga, sagaBoutResult);
  if (filed !== saga) saga = commitSaga((stored) => fileBoutResult(env, stored, sagaBoutResult)) ?? filed;
  return finishIfOver(env, saga);
}

/** Files the run into the Saga once it has ended (won or lost), keeping it for the receipt. */
function finishIfOver(env: RunEnv, saga: Saga, state: RunState | null = saga.run ? runState(env, saga.run) : null): { saga: Saga; finished: Finished | null } {
  const run = saga.run;
  if (!run || !state || state.status === "active") return { saga, finished: null };
  let result: ReturnType<typeof finishRun> = { saga, grants: [], arcCompleted: false, worldChanges: [] };
  let accepted = false;
  const next = commitSaga((stored) => {
    result = finishRun(env, stored, state);
    accepted = result.saga !== stored;
    return result.saga;
  });
  if (!next) result = finishRun(env, saga, state);
  else if (!accepted) return { saga: next, finished: null };
  const won = state.status === "won";
  // A Night Shift files only into its archive: no Living Dojo node, no foil.
  const foil = won && !run.night ? fileLivingDojo(env, run) : null;
  const arcKey = arcGrantKey(env.pkg, run.arcId);
  const arcGrants = result.grants.filter((grant) => grant.key === arcKey);
  const arcComplete = result.arcCompleted ? arcCompleteView(env, saga, next ?? result.saga, run.arcId, forgeMaterialIn(arcGrants)) : null;
  const filed = next ?? result.saga;
  // The Gold Stars a chapter or arc paid go to the Workshop, earmarked for the case's fighter (each grant key once).
  fileStoryStars(result.grants, new Date().toISOString());
  return { saga: filed, finished: { run, granted: forgeMaterialIn(result.grants.filter((grant) => grant.key !== arcKey)), won, arcComplete, shardFiled: shardsOf(filed, run) > shardsOf(saga, run), foil, worldChanges: result.worldChanges } };
}

/** The Gold Star shards a chapter has filed so far (a lost run may add one; the receipt says so only when it did). */
const shardsOf = (saga: Saga, run: SagaRun) => Number((saga.arcs as Record<string, { chapters?: Record<string, { shards?: number }> }>)[run.arcId]?.chapters?.[run.chapterId]?.shards ?? 0);

/**
 * A won chapter files its Living Dojo chapter (SM2-146), however the boss was beaten (by hand, watched or quick-filed):
 * the arc's chapters with a Living Dojo node, in order, each needing the one before. Filing twice changes nothing.
 */
function fileLivingDojo(env: RunEnv, run: SagaRun): string | null {
  const foil = fileChapterWin(env, run, fileCampaignWin);
  return foil ? sagaNames.fighter(foil) : null;
}

/** What the arc complete screen shows: the arc's Gold Stars granted now, the Keepsake retired, the acts it opened and the hand-off. */
function arcCompleteView(env: RunEnv, before: Saga, saga: Saga, arcId: string, stars: number): ArcCompleteView {
  const arc = env.pkg.arcs.get(arcId);
  const handoff = arcHandoff(env.pkg, saga, arcId);
  const retired = (saga.arcs as Record<string, { retired?: string | null }>)[arcId]?.retired ?? null;
  return {
    arcId, title: arc?.title ?? arcId, protagonistId: arc?.protagonistId ?? "",
    stars,
    retired: retired ? env.pkg.deskItems.get(retired)?.name ?? retired : null,
    handoff: handoff ? { protagonistId: handoff.protagonistId, title: handoff.title, tease: handoff.tease, stamp: handoff.stamp } : null,
    opened: actsOpened(env.pkg, before, saga),
    filed: actPageClosedBy(env.pkg, before, saga),
    comingSoon: comingSoonLine(env.pkg),
  };
}

/** The spine and the arc screen's reads from the Saga. */
function shelfOf(env: RunEnv, saga: Saga): SagaShelf {
  const arcs = saga.arcs as Record<string, { keepsake?: string | null; card?: string | null }>;
  return {
    spine: sagaSpine(env.pkg, saga) as SpineArc[],
    keepsake: (arcId) => ({ deskItem: arcs[arcId]?.keepsake ?? null, card: arcs[arcId]?.card ?? null }),
    stamp: (chapterId) => chapterStamp(saga, chapterId),
    world: ((saga as { world?: { bulletins?: Bulletin[] } }).world?.bulletins ?? []),
    // A won chapter's bouts pay a replay's share of Merit (earnRules.storyReplay), at its act's scale
    // (earnRules.storyActs), as the payroll pays them; the card says so.
    replay: (chapterId) => chapterReplayLine("saga", chapterId, env.pkg.arcs.get(env.pkg.arcOfChapter.get(chapterId))?.act ?? undefined),
  };
}

/**
 * What the receipt offers next: a lost chapter is tried again at once (the consolation rides on the next try), a won
 * one leads to the arc's next playable chapter. Null when the arc has nothing after it (the receipt goes back to the
 * chapters).
 */
function afterReceipt(env: RunEnv, run: SagaRun, won: boolean): { label: string; arcId: string; chapterId: string } | null {
  if (run.night) return null;
  if (!won) return { label: "Try again", arcId: run.arcId, chapterId: run.chapterId };
  const chapters: string[] = env.pkg.arcs.get(run.arcId)?.chapters ?? [];
  const nextId = chapters[chapters.indexOf(run.chapterId) + 1];
  if (!nextId || !env.pkg.chapters.get(nextId)?.playable) return null;
  return { label: `Play chapter ${chapters.indexOf(nextId) + 1}`, arcId: run.arcId, chapterId: nextId };
}

/** "Next on the docket" (SM2-160): the line a finished chapter leaves you with, the same one Home shows. */
function DocketNote({ env, saga }: { env: RunEnv; saga: Saga }) {
  const next = nextOnDocket(env.pkg, saga);
  const arc = next.arcId ? env.pkg.arcs.get(next.arcId) : null;
  const soon = next.kind === "caught-up" ? comingSoonWords(next.pending) : null;
  const words = next.kind === "caught-up" ? (soon ? `${soon}. ${COMING_SOON_NEXT_STEP}.` : "Every written chapter is filed. More are being written.")
    : `${chapterLabel(arc?.chapters ?? [], next.chapterId, env.pkg.chapters.get(next.chapterId)?.title ?? next.chapterId)}${arc ? `, ${sagaNames.fighter(arc.protagonistId)}'s arc` : ""}`;
  return <p className="saga-note saga-docket-note"><b>Next on the docket</b> {words}</p>;
}

type Ensure = (chapterIds: readonly (string | null | undefined)[]) => Promise<RunEnv>;

/**
 * The chapters a stored Saga needs loaded before it can be replayed (app/story/story-package.ts loads chapters on demand): its
 * run's and a parked run's, or every chapter the first time a v1 save is carried in (its read scenes are matched
 * across all scripts).
 */
function neededChapters(): string[] | "all" {
  const stored = readSaga();
  let v1 = false;
  try { v1 = Boolean(saveStorage.getItem(V1_KEY)); } catch { /* storage blocked: nothing to carry in */ }
  if (v1 && !stored.migratedFromV1 && stored.revision === 0) return "all";
  return [stored.run?.chapterId, stored.parkedRun?.chapterId].filter((id): id is string => Boolean(id));
}

/** Story Mode's home: loads what the stored Saga needs, then shows it; `ensure` loads more before a new run starts. */
type SagaHomeProps = { board: boolean; ledger?: boolean; ledgerChapter?: string; nightShift?: boolean };

export default function SagaHome(props: SagaHomeProps) {
  const [env, setEnv] = useState<RunEnv | null>(() => { const needed = neededChapters(); return needed !== "all" && needed.every((id) => sagaChapterReady(id)) ? sagaEnv() : null; });
  const ensure = useCallback<Ensure>(async (chapterIds) => { const next = await loadSagaChapters(chapterIds); setEnv(next); return next; }, []);
  useEffect(() => { if (!env) loadSagaChapters(neededChapters()).then(setEnv).catch((error) => softFailure("saga-env-load", error)); }, [env]);
  // One <main> per page: the picker, the Ledger and this loading state are the page's main region; the board, its receipt
  // and the Night Shift desk render their own.
  if (!env) return <main className="saga-page"><p className="saga-watch-loading" role="status">Opening Story Mode…</p></main>;
  return <SagaHomeReady {...props} env={env} ensure={ensure} />;
}

function SagaHomeReady({ board, ledger = false, ledgerChapter, nightShift = false, env, ensure }: SagaHomeProps & { env: RunEnv; ensure: Ensure }) {
  const [{ saga, finished }, setState] = useState(() => settle(env));
  const [watching, setWatching] = useState<Watching | null>(null);
  const [celebrating, setCelebrating] = useState<ArcCompleteView | null>(null);
  const { synced, takeStored } = useOtherTabSaga(ensure, setState);
  // A bout handed to Auto and finished in the live pop-up while the board is on screen files now, not on a reload.
  const popUpHold = useBoardBoutReturn(saga.run ?? null, () => { void takeStored({ quiet: true }); });
  const still = cardMotionDisabled();
  const run = finished?.run ?? saga.run;

  // A board address with no run (an old link, a run finished in another tab) shows the picker instead.
  useEffect(() => { if (board && !run && !celebrating) replaceRoute({ page: "campaigns", story: {} }); }, [board, run, celebrating]);

  const play = useCallback(async (arcId: string, chapterId: string) => {
    const ready = await ensure([chapterId]);
    const next = chapterInPlay(saga, arcId, chapterId) ? saga : commitSaga((stored) => playChapter(ready, stored, arcId, chapterId, newRunSeed()));
    if (next) setState({ saga: next, finished: null });
    setCelebrating(null);
    navigate({ page: "campaigns", story: { view: "board" } });
  }, [ensure, saga]);

  /** The hand-off (S14): the next lead's chapter, opened with the perspective switch. */
  const meetNext = async (arcId: string) => {
    const ready = await ensure([arcHandoff(env.pkg, saga, arcId)?.chapterId]);
    const next = commitSaga((stored) => startHandoff(ready, stored, arcId, newRunSeed()));
    if (next) setState({ saga: next, finished: null });
    setCelebrating(null);
    navigate({ page: "campaigns", story: { view: "board" } });
  };

  const onChange = (actions: RunAction[], state: RunState) => {
    const committed = commitSaga((stored) => withActions(stored, actions, state));
    if (committed && !holdsLog(committed, actions)) { takeStored(); return; }
    const next = committed ?? withActions(saga, actions, state);
    setState(finishIfOver(env, next, state));
  };

  /** A run whose state can't be built any more (its log no longer replays): close it with the "Case reassigned" receipt. */
  const closeUnreadableRun = () => { const next = commitSaga((stored) => reconcileSaga(env, stored)); if (next) setState({ saga: next, finished: null }); };

  const markBoutOut = (key: string) => {
    if (saveStorage.available && !atRunStep(readSaga(), key)) { void takeStored(); return false; }
    commitSaga((stored) => withBoutOut(stored, "hand", key));
    return true;
  };

  const onBout = (bout: SagaBout, how: BoutWay, file: BoutFile, { failed, foresee, carryOn }: BoutExtra = {}) => {
    if (!saga.run) return;
    const key = boutKey(saga.run);
    if (saveStorage.available && !atRunStep(readSaga(), key)) { void takeStored(); return; }
    if (how === "watched" || how === "onward") { setWatching({ bout, key, file, foresee, onward: how === "onward", carryOn }); return; }
    if (how === "brief") { fileBrief(bout, key, env.pkg.chapters.get(saga.run.chapterId)?.title ?? "", file, failed); return; }
    // Hand back: the bout taken over and left on the mat finishes in Ringside from where it stands; the mat lets it go.
    if (how === "handback") {
      const from = matSave(key);
      if (!from) { setWatching({ bout, key, file, foresee }); return; }
      setWatching({ bout, key, from, foresee, file: (result) => { clearMatSave(from.raw); return file(result); } });
      return;
    }
    const state = runState(env, saga.run);
    if (state) launchSagaBout(bout, key, boutContext(env, state, bout), { resumeSaved: how !== "restart", beforeOpen: () => markBoutOut(key) });
    else closeUnreadableRun();
  };

  /** Take over (SM2-133, SM2-176): the watched bout goes to the mat at the beat on screen, a short haptic marking it. */
  const takeOver = (watched: Watching, save: SavedSession) => {
    const state = saga.run ? runState(env, saga.run) : null;
    if (!state) { closeUnreadableRun(); return; }
    takeOverSagaBout(watched.bout, watched.key, boutContext(env, state, watched.bout), save, {
      resumeSaved: !watched.from || !isSameMatSave(watched.from.raw),
      beforeOpen: () => {
        const marked = markBoutOut(watched.key);
        // The player finishes this bout on the mat: its result, measured ahead from the reel, is no longer the one.
        dropAhead();
        setWatching(null);
        if (marked) sagaHaptic(still, [10, 40, 10]);
        return marked;
      },
    });
  };

  const toChapters = () => {
    setState((now) => ({ saga: now.saga, finished: null }));
    setCelebrating(null);
    navigate({ page: "campaigns", story: {} });
  };

  if (nightShift) return <div className="saga-page">
    <Suspense fallback={<p className="saga-watch-loading" role="status">Opening the Night Shift desk…</p>}>
      <NightShiftDesk onChapters={toChapters} onResumeChapter={play} loadChapters={ensure} onStarted={(started) => {
        setState({ saga: started, finished: null });
        setCelebrating(null);
      }} />
    </Suspense>
  </div>;

  if (celebrating) {
    return <div className="saga-page is-board">
      <main className={`saga-screen is-receipt${still ? " is-still" : ""}`}>
        <Suspense fallback={<p className="saga-note" role="status">Filing the arc…</p>}><SagaFinale key={celebrating.arcId} view={celebrating} onMeet={() => meetNext(celebrating.arcId)} onForge={() => navigate({ page: "forge" })} onChapters={toChapters} extra={<FoilNote foil={finished?.foil} />} /></Suspense>
      </main>
    </div>;
  }

  if (board && run) {
    const key = saga.run ? boutKey(saga.run) : "";
    const chapterPlace = env.pkg.chapters.get(run.chapterId)?.title ?? "";
    const after = finished ? afterReceipt(env, finished.run, finished.won) : null;
    const arcComplete = finished?.arcComplete ?? null;
    const offer = finished?.won && after ? (saga.arcs as Record<string, { offer?: { deskItems: string[]; cards: string[] }; keepsake?: string | null; card?: string | null }>)[run.arcId] : null;
    const keepsake = offer?.offer && after ? <Suspense fallback={<p className="saga-note" role="status">Opening your keepsake choices…</p>}>
      <KeepsakePicker env={env} offer={offer.offer} chosen={{ keepsake: offer.keepsake ?? null, card: offer.card ?? null }} nextChapter={after.label.replace(/^Play /, "")}
        onChoose={(pick) => { const next = commitSaga((stored) => pickKeepsake(stored, run.arcId, pick)); if (next) setState((now) => ({ ...now, saga: next })); }} />
    </Suspense> : null;
    return <div className="saga-page is-board">
      <SagaChapterPlay key={`${run.chapterId}:${run.seed}:${synced}`} env={env} arcId={run.arcId} chapterId={run.chapterId} seed={run.seed} actions={run.actions} carry={run.carry}
        still={still} granted={finished ? finished.granted : null} shardFiled={finished ? finished.shardFiled : null} onChange={onChange} onBout={onBout} onExit={toChapters}
        canFileBout={(count) => {
          if (!saveStorage.available || count === run.actions.length && atRunStep(readSaga(), key)) return true;
          void takeStored();
          return false;
        }}
        sceneCheckpoint={run.scene} onSceneCheckpoint={(checkpoint) => commitSaga((stored) => withSceneCheckpoint(stored, key, checkpoint))}
        stamp={run.carry?.introScene ? chapterStamp(saga, run.chapterId) : null} receiptExtra={<><FoilNote foil={finished?.foil} /><WorldBulletins bulletins={finished?.worldChanges ?? []} />{keepsake}{finished && <DocketNote env={env} saga={saga} />}</>}
        nextLabel={arcComplete ? "See the arc" : after?.label} onNext={arcComplete ? () => setCelebrating(arcComplete) : after ? () => play(after.arcId, after.chapterId) : undefined}
        boutOnMat={Boolean(saga.run?.bout && boutOnMat(key))} onResumeBout={() => resumeSagaBout(key)} popUpHold={popUpHold ?? (watching ? "ringside" : null)}
        />
      {watching && <Suspense fallback={<p className="saga-watch-loading" role="status">Setting up the bout…</p>}>
        <SagaWatch key={watching.key} bout={watching.bout} boutKey={watching.key} place={chapterPlace} onward={watching.onward} carryOn={watching.carryOn} onFile={(result) => watching.file({ ...result, how: "watched" })} onClose={() => setWatching(null)}
          onOutcome={watching.foresee}
          onTakeOver={(save) => takeOver(watching, save)} from={watching.from?.save ?? null} />
      </Suspense>}
    </div>;
  }

  if (ledger) {
    return <main className="saga-page">
      <Suspense fallback={<p className="saga-watch-loading" role="status">Opening the Ledger…</p>}>
        <SagaLedger env={env} saga={saga} onBack={toChapters} linkedChapter={ledgerChapter} />
      </Suspense>
    </main>;
  }

  return <main className="saga-page">
    <Suspense fallback={<p className="saga-watch-loading" role="status">Opening the chapter picker…</p>}>
      <SagaArcPicker env={env} progress={sagaProgress(saga)} shelf={shelfOf(env, saga)} initialArc={(saga.run?.night ? saga.parkedRun : saga.run)?.arcId ?? nextOnDocket(env.pkg, saga).arcId ?? undefined} onPlay={play} fresh={!saga.run && !sagaProgress(saga).won.length} notice={<ClosedRunNotice env={env} saga={saga} />} />
    </Suspense>
    <PickerFooter />
  </main>;
}

/** Auto-continue's Brief view: the bout played out off screen (the watch module, loaded as Watch loads it) and filed. */
function fileBrief(bout: SagaBout, key: string, place: string, file: BoutFile, failed?: () => void) {
  import("./story-watch").then(({ briefBout }) => file({ ...briefBout(bout, key, place), how: "watched" })).catch((error) => { softFailure("saga-brief-bout", error); failed?.(); });
}

/**
 * Another tab moved the Saga on (SM2-254): take the stored Saga in place of this tab's and say so. `synced` is bumped
 * each time, so the board replays from the stored log.
 */
function useOtherTabSaga(ensure: Ensure, setState: (change: (now: Settled) => Settled) => void) {
  const [synced, setSynced] = useState(0);
  const toast = usePaperToast();
  const takeStored = useCallback(async ({ quiet = false }: { quiet?: boolean } = {}) => {
    const stored = readSaga();
    const ready = await ensure([stored.run?.chapterId, stored.parkedRun?.chapterId]);
    setState((now) => (now.finished ? now : settle(ready)));
    setSynced((count) => count + 1);
    if (!quiet) toast({ kind: "note", eyebrow: "Story Mode", title: "Updated from another tab", message: "The run continues where the other tab left it.", duration: 3600 });
  }, [ensure, setState, toast]);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (event.key === SAGA_KEY) takeStored(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [takeStored]);
  return { synced, takeStored };
}

/** The first completion's foil card, on the receipt. */
function FoilNote({ foil }: { foil: string | null | undefined }) {
  return foil ? <p className="saga-note saga-foil-note"><b>First completion</b> A foil {foil} card is in your collection.</p> : null;
}

/** Under the chapter picker: the Night Shift desk and the Arc Ledger. */
function PickerFooter() {
  return <div className="saga-footer">
    <p><button type="button" className="saga-link" onClick={() => navigate({ page: "campaigns", story: { view: "night-shift" } })}>The Night Shift</button> See the weekend schedule or resume a saved shift.</p>
    <p><button type="button" className="saga-link" onClick={() => navigate({ page: "campaigns", story: { view: "ledger" } })}>Arc Ledger</button> Every arc's chapters, the Gold Stars they paid and your best runs.</p>
  </div>;
}

