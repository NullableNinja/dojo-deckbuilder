// The chapter board as the whole phone screen (framework S4/S5, SM2-018/039/040/058/060/061/179/196): the run strip on
// top, the illustrated board aligned to the package's percentages, the peg travelling space by space, and
// the dice in the thumb zone with each die's result beside it. Spaces are real buttons (44 px, keyboard-reachable) that
// name what they are and how they stand (ahead, passed, landed). Every fact comes from the engine's describe(); the
// board draws, it never decides.
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { boardEdges, boardSpaces, type RunEnv, type RunState } from "./story-view.ts";
import { useMediaQuery } from "../ui/use-media-query";
import type { GoalRole } from "./story-goal-words.ts";
import { sagaBoardArt, sagaPeg, sagaPortrait, sagaStoryArt } from "./story-assets";
import { SpaceShape } from "./space-shapes";

export type BoardLight = { id: string; die: number | string; stop: string; focus: boolean };

/** A small ink glyph per space kind (24 × 24, stroked in currentColor). Unknown kinds get a plain dot. */
const GLYPHS: Record<string, string> = {
  start: "M7 21V4m0 0h10l-2 4 2 4H7",
  bout: "M5 5l14 14M19 5 5 19M4 8l4-4m12 4-4-4",
  elite: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.6 6.6 19.4l1.3-6L3.4 9.3l6-.7z",
  "boss-gate": "M3 7h18M5 4h14M7 7v14m10-14v14M5 11h14",
  event: "M9 9a3 3 0 1 1 4.4 2.6c-.9.5-1.4 1.2-1.4 2.2V15m0 3.5v.5",
  // The Bake Sale: a stall with a scalloped awning over a trestle table (a board-game stall, never a vending machine).
  shop: "M4 4h16l1 5H3zM3 9a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0M5 12v8m14-8v8M4 15h16",
  rest: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zm11 1h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3m3-3v3",
  training: "M3 10v4m3-6v8m12-8v8m3-6v4M6 12h12",
  story: "M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5zm0 0v13",
  treasure: "M4 9h16v10H4zm0 0 2-4h12l2 4M10 13h4",
  hazard: "M12 4l9 16H3zm0 6v4m0 3v.5",
  crossroads: "M12 21v-8m0 0L6 7m6 6 6-6M6 7v4m0-4h4m8 0v4m0-4h-4",
  shortcut: "M4 12h13m-4-5 5 5-5 5M4 7v10",
  witness: "M4 5h16v10H10l-4 4v-4H4z",
  door: "M6 21V4h12v17M4 21h16m-6-9v1",
  key: "M14 10a4 4 0 1 0-1 2.7L21 21m-4-4 2-2m-5-1 2-2",
  carbon: "M4 9h10v11H4zm4-5h12v11h-6M7 13h4m-4 3h4",
};

export function SpaceGlyph({ kind }: { kind: string }) {
  const path = GLYPHS[kind];
  return <svg className="saga-glyph" viewBox="0 0 24 24" aria-hidden="true">{path ? <path d={path} /> : <circle cx="12" cy="12" r="3" />}</svg>;
}

type SagaBoardProps = {
  id?: string;
  env: RunEnv;
  described: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  state: RunState;
  /** Where the peg is drawn now (a space id): the engine's peg, or a space on the journey while it travels. */
  pegAt: string;
  /** Hop length in ms for the peg's move (0 under reduced motion). */
  hopMs: number;
  lights: BoardLight[];
  protagonistId: string;
  onSpace?: (id: string) => void;
  /** Auto-roll and fast play, for the landing effect's tier (app/ui/fx/use-fx.ts). */
  autopilot?: boolean;
  fast?: boolean;
  children?: ReactNode;
};

const GOAL_LABEL: Record<GoalRole, string> = { goal: ", goal space", avoid: ", keep clear for the goal", pickup: ", pick up here for the goal", dropoff: ", bring it here for the goal" };
const MARK_WORDS = { here: "the peg is here", landed: "landed", passed: "passed", ahead: "not yet reached" } as const;
const BoardLanding = lazy(() => import("./story-landing"));

type StampName = "won" | "seen" | "paid" | "rested" | "filed";
type BoardSpace = ReturnType<typeof boardSpaces>[number];
type Stock = { effects?: { kind: string; amount?: number }[] };

function stampFor(space: BoardSpace, state: RunState): StampName | undefined {
  if (!space.visited) return undefined;
  if (state.bouts.some((bout: { tile: string; won: boolean }) => bout.tile === space.id && bout.won)) return "won";
  const { bought, stock } = (state.tiles[space.id] ?? {}) as { bought?: number[]; stock?: Stock[] };
  if (bought?.some((item) => stock?.[item]?.effects?.some((effect) => effect.kind === "receipts" && (effect.amount ?? 0) < 0))) return "paid";
  if (space.kind === "rest" && space.id !== state.peg) return "rested";
  if (space.story?.scene && state.seenScenes.includes(space.story.scene)) return "filed";
  return space.mark === "landed" ? "seen" : undefined;
}

/** Illustration, ink paths, operable spaces and peg share one percentage box. */
export function SagaBoard({ id, env, described, state, pegAt, hopMs, lights, protagonistId, onSpace, autopilot, fast }: SagaBoardProps) {
  const spaces = useMemo(() => boardSpaces({ ...described, peg: pegAt }), [described, pegAt]);
  const byId = useMemo(() => new Map(spaces.map((space) => [space.id, space])), [spaces]);
  const edges = useMemo(() => boardEdges(env, described.chapterId), [env, described.chapterId]);
  const lit = new Map(lights.map((light) => [light.id, light]));
  const peg = byId.get(pegAt);
  // The board is one tab stop (SM2-188): the space under focus, else the peg's. Left and Right follow the road.
  // Up and Down browse all spaces in list order, including side paths.
  const [focusId, setFocusId] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const roving = focusId && byId.has(focusId) ? focusId : described.peg;
  const { ahead, behind } = useMemo(() => {
    const next = new Map<string, string>(), previous = new Map<string, string>();
    for (const [from, to] of edges) { if (!next.has(from)) next.set(from, to); if (!previous.has(to)) previous.set(to, from); }
    return { ahead: next, behind: previous };
  }, [edges]);
  const board = env.pkg.chapters.get(described.chapterId)?.board;
  const art = sagaBoardArt(described.chapterId, board?.art);
  const [failedImage, setFailedImage] = useState<string>();
  const illustrated = Boolean(art.image && failedImage !== art.image);
  const moveFocus = (id: string | undefined) => {
    if (!id || !byId.has(id)) return;
    setFocusId(id);
    list.current?.querySelector<HTMLButtonElement>(`[data-space="${CSS.escape(id)}"]`)?.focus();
  };
  const onKey = (event: KeyboardEvent<HTMLOListElement>) => {
    const at = (event.target as HTMLElement).closest<HTMLElement>("[data-space]")?.dataset.space;
    if (!at) return;
    const index = spaces.findIndex((space) => space.id === at);
    const destinations: Record<string, string | undefined> = {
      ArrowRight: ahead.get(at),
      ArrowLeft: behind.get(at),
      ArrowDown: spaces[index + 1]?.id,
      ArrowUp: spaces[index - 1]?.id,
      Home: board?.start,
      End: board?.bossGate,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    moveFocus(destinations[event.key]);
  };
  const standee = sagaPeg(protagonistId);
  const portrait = standee ?? sagaPortrait(protagonistId);
  // Where the board is taller than its window (a phone held sideways), the window follows the peg, so where you are and
  // the spaces the dice light stay in view without scrolling for them (mobile audit story-3), never past the paper (UX-04).
  // Neighbouring spaces closer than one target are nudged apart, so their hit areas never overlap (UX-04).
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = list.current;
    if (!target) return;
    let current = true;
    let stop: (() => void) | undefined;
    void import("./story-board-spread").then(({ spreadSpaces }) => { if (current) stop = spreadSpaces(target); });
    return () => { current = false; stop?.(); };
  }, [described.chapterId]);
  const pegY = peg?.y;
  useMapFollow(boardRef, pegAt, pegY, hopMs, illustrated);
  usePegAboveSheets(boardRef, pegY);
  return <div id={id} ref={boardRef} className={`saga-board${illustrated ? " is-illustrated" : ""}`} role="group" aria-label={`The board: ${spaces.length} spaces`}>
    {illustrated && <img className="saga-board-art" src={art.image} srcSet={art.compact ? `${art.compact} 540w, ${art.image} 1080w` : undefined}
      sizes="(max-width: 440px) calc(100vw - 24px), 420px" width={1080} height={1920} alt="" onError={() => setFailedImage(art.image)} />}
    {illustrated && art.landmarks.length > 0 && <ul className="saga-board-landmarks" aria-label="Chapter landmarks">
      {art.landmarks.map(([label, x, y, width]) => <li className="saga-board-landmark" key={label}
        style={{ "--x": `${x}%`, "--y": `${y}%`, "--plate-width": `${width}%` } as CSSProperties}>{label}</li>)}
    </ul>}
    <svg className="saga-board-ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {edges.map(([from, to]) => {
        const a = byId.get(from), b = byId.get(to);
        if (!a || !b) return null;
        const walked = (a.mark !== "ahead") && (b.mark !== "ahead");
        return <line key={`${from}-${to}`} className={walked ? "is-walked" : undefined} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
    <ol className="saga-spaces" ref={list} onKeyDown={onKey} aria-label="Board spaces. Left and Right follow the road. Up and Down browse every space, including side paths. Home goes to the Front Desk and End goes to the boss gate.">
      {spaces.map((space) => {
        const light = lit.get(space.id);
        const goal: GoalRole | null = space.goal ?? null;
        const stamp = stampFor(space, state);
        const stampArt = sagaStoryArt("stamps", stamp);
        const label = `${space.name}${space.wing ? `, ${board?.wings?.[space.wing]?.label ?? space.wing}` : ""}${space.story ? ", story stop" : ""}${goal ? GOAL_LABEL[goal] : ""}${space.fresh ? ", new this lap" : ""}: ${MARK_WORDS[space.mark as keyof typeof MARK_WORDS]}${stamp && stamp !== "seen" ? `, ${stamp}` : ""}${light ? `. A ${light.die} lands here${light.stop === "halt" ? " (the story stops the move here)" : ""}` : ""}`;
        return <li key={space.id} className={`saga-space is-${space.kind} mark-${space.mark}${light ? " is-lit" : ""}${light?.focus ? " is-lit-focus" : ""}${goal ? ` is-objective is-goal-${goal}` : ""}${space.fresh ? " is-fresh" : ""}`} style={{ "--x": `${space.x}%`, "--y": `${space.y}%` } as CSSProperties}>
          <button type="button" aria-label={label} onClick={() => onSpace?.(space.id)} data-space={space.id} tabIndex={space.id === roving ? 0 : -1} onFocus={() => setFocusId(space.id)}>
            <SpaceShape kind={space.kind} />
            <SpaceGlyph kind={space.kind} />
            {stampArt ? <img className="saga-board-stamp" data-board-piece={stamp} src={stampArt} alt="" width={400} height={400} />
              : space.mark === "landed" && <i className="saga-stamp" aria-hidden="true" />}
            {space.mark === "passed" && <i className="saga-tick" aria-hidden="true" />}
            {space.fresh && <i className="saga-fresh" aria-hidden="true">New</i>}
          </button>
          {light && <b className="saga-light-die" aria-hidden="true">{light.die}</b>}
        </li>;
      })}
    </ol>
    {byId.get(described.peg) && <Suspense fallback={null}><BoardLanding spaceId={described.peg} settled={pegAt === described.peg} x={byId.get(described.peg)!.x} y={byId.get(described.peg)!.y} autopilot={autopilot} fast={fast} /></Suspense>}{peg && <span className="saga-peg" aria-hidden="true" style={{ "--x": `${peg.x}%`, "--y": `${peg.y}%`, "--hop": `${hopMs}ms` } as CSSProperties}>
      {portrait ? <img className={standee ? "saga-standee" : undefined} data-board-piece="peg" src={portrait} alt="" decoding="async" /> : <i />}
    </span>}
    {/* Announced once the move ends (the engine's peg), not on every hop. */}
    <p className="sr-only" role="status" aria-live="polite">{byId.get(described.peg) ? `The peg is on ${byId.get(described.peg)!.name}.` : ""}</p>
  </div>;
}

/** The query story-board-phone.css lays the upright phone board out under: the sheets' band is that board's alone. */
const UPRIGHT_PHONE = "(max-width: 760px) and (min-height: 501px)";
/** The band of map a sheet leaves above itself (the peg's square and the road beside it), or the whole map if smaller. */
const MAP_BAND = 96;

/**
 * While one of the board's sheets is open over the map on a phone held upright (it rises from the bottom), the sheet is
 * capped so a band of the map stays above it, measured from where the map really starts (a taller head, the Stop bar),
 * and the map scrolls the peg's square into that band (mobile app-feel #1). Where the map cannot scroll that far (the
 * peg low on the board), its window takes the sheet's overlap as room below the board while the sheet is open; when the
 * sheet closes, the map centres on the peg again. Sideways a sheet sits beside the map, and a tablet or desktop board is
 * left as it was.
 */
function usePegAboveSheets(boardRef: RefObject<HTMLDivElement | null>, pegY: number | undefined) {
  const upright = useMediaQuery(UPRIGHT_PHONE);
  useEffect(() => {
    const board = boardRef.current, frame = board?.parentElement, screen = frame?.closest<HTMLElement>(".saga-screen");
    if (!upright || !board || !frame || !screen || pegY === undefined) return;
    let request = 0, held = false;
    const centre = (band: number) => {
      const peg = board.offsetTop + (pegY / 100) * board.offsetHeight;
      frame.scrollTo({ top: Math.max(0, Math.min(peg - band / 2, frame.scrollHeight - frame.clientHeight)) });
    };
    const settle = (sheet: HTMLElement) => {
      const view = frame.getBoundingClientRect(), paper = sheet.querySelector(".saga-sheet-paper")?.getBoundingClientRect();
      if (!paper || paper.top >= view.bottom) { centre(frame.clientHeight); return; }
      held = true;
      frame.style.paddingBottom = `${Math.ceil(view.bottom - paper.top) + 10}px`;
      centre(Math.max(0, paper.top - view.top));
    };
    const place = () => {
      cancelAnimationFrame(request);
      const sheet = screen.querySelector<HTMLElement>(":scope > dialog.saga-sheet[open]");
      if (!sheet) {
        if (held) { held = false; frame.style.removeProperty("padding-bottom"); centre(frame.clientHeight); }
        return;
      }
      const view = frame.getBoundingClientRect();
      sheet.style.setProperty("--saga-sheet-cap", `${Math.max(160, Math.floor(window.innerHeight - view.top - Math.min(MAP_BAND, view.height)))}px`);
      request = requestAnimationFrame(() => settle(sheet));
    };
    place();
    // The board's sheets are the screen's own children: watch them come and go, and open or close, nothing else.
    const observer = new MutationObserver(place);
    observer.observe(screen, { childList: true });
    observer.observe(screen, { subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => { observer.disconnect(); cancelAnimationFrame(request); frame.style.removeProperty("padding-bottom"); };
  }, [boardRef, pegY, upright]);
}

/**
 * Puts the map back where it was and keeps it there while the board settles: the overview above it mounts a frame or
 * two later and moves the board down. Re-applied each frame for half a second, stopping once it holds for two frames.
 */
function holdScroll(frame: HTMLElement, at: () => number): () => void {
  let frames = 0, steady = 0, request = 0;
  const apply = () => {
    const top = Math.max(0, Math.round(at()));
    if (Math.abs(frame.scrollTop - top) < 1) steady += 1; else { steady = 0; frame.scrollTop = top; }
    if (steady < 2 && ++frames < 30) request = requestAnimationFrame(apply);
  };
  apply();
  return () => cancelAnimationFrame(request);
}

/**
 * The history-state key the map's scroll is kept under: Back or Forward to the board finds the map where it was. Entry-
 * local (the "entry:" prefix, app/shell/routing.ts), so a new visit (Continue) never inherits an old entry's scroll.
 */
const MAP_STATE = "entry:sagaMapScroll";
/** `top`: the scroll from the board's own top edge, so the overview mounting above the board later shifts both alike. */
type MapState = { top: number; peg: string };

/**
 * Where the board is taller than its window, the window follows the peg (above). Coming back to the board by Back or
 * Forward with the peg where it was (out to a scene's chapter list and back, or a bout on the mat), the map opens where
 * the player left it instead of re-centring (mobile app-feel #1). The scroll is kept in the board's own history entry,
 * so a new visit (Continue) centres on the peg as before.
 */
function useMapFollow(boardRef: RefObject<HTMLDivElement | null>, pegAt: string, pegY: number | undefined, hopMs: number, illustrated: boolean) {
  const restored = useRef(false);
  useEffect(() => {
    const element = boardRef.current;
    const frame = element?.parentElement;
    if (!element || !frame || pegY === undefined || frame.scrollHeight <= frame.clientHeight + 1) return;
    const saved = window.history.state?.[MAP_STATE] as MapState | undefined;
    if (!restored.current && saved?.peg === pegAt) { restored.current = true; return holdScroll(frame, () => element.offsetTop + saved.top); }
    restored.current = true;
    const top = element.offsetTop + (pegY / 100) * element.offsetHeight - frame.clientHeight / 2;
    frame.scrollTo({ top: Math.max(0, Math.min(top, element.offsetTop + element.offsetHeight - frame.clientHeight)), behavior: hopMs ? "smooth" : "auto" });
  }, [boardRef, pegAt, pegY, hopMs, illustrated]);
  useEffect(() => {
    const board = boardRef.current, frame = board?.parentElement;
    if (!board || !frame) return;
    let timer = 0;
    const remember = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const next: MapState = { top: Math.round(frame.scrollTop - board.offsetTop), peg: pegAt };
        window.history.replaceState({ ...(window.history.state ?? {}), [MAP_STATE]: next }, "", window.location.href);
      }, 150);
    };
    frame.addEventListener("scroll", remember, { passive: true });
    // Leaving drops a save still waiting: the address may already be the next page's.
    return () => { window.clearTimeout(timer); frame.removeEventListener("scroll", remember); };
  }, [boardRef, pegAt]);
}
