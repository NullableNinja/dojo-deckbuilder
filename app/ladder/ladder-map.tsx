// The Corporate Ladder's map: the building as a ladder of floors you climb (left; a strip on phones) and the floor
// you are on as a winding paper path of stops, with your board token (app/story/board-token.tsx) where you stand and the
// floor boss waiting at the end. A half floor ("1½") sits between two floors as a half step on the ladder, and while you
// stand on one the path turns into the half floor's vertical path with its fork (app/ladder/ladder-stops-ui.tsx).
// Presentation only: it reads the run and the floor plan (app/ladder/ladder-run.ts).
import { lazy, Suspense, useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { BoardToken, useTokenHop } from "../story/board-token";
import { facingProps } from "../cards/card-art";
import { bossTitle, FLOORS, forkFor, halfFloorFor, isFight, opponentFor, stopsFor, twistFor, type FieldRun, type Stop, type StopKind } from "./ladder-run";
import { chainStamps, stampWords, type NodeStamp } from "./ladder-chain-stamps";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import { rungStates } from "./ladder-rungs";
import { HALF_FLOOR_ICONS, HalfFloorPath, HalfStep, NoticeSlip, type MapState, type PathLane, type PathStop } from "./ladder-stops-ui";
import { useFx, useLandingKey } from "../ui/fx/use-fx";
import { tileName } from "./ladder-floor-copy";
import heroCards from "../../content/hero-cards.json";
import { FloorClearedNote } from "./ladder-floor-ui";
import "./ladder-map.css";

const STOP_LABEL: Record<StopKind, string> = { bout: "Bout", elite: "Elite", boss: "Floor boss", boon: "Lucky find", supply: "Supply Closet", vending: "Vending", event: "Incident", infirmary: "Infirmary", rival: "Grudge match", shop: "Merchant", fork: "Fork", corridor: "Corridor" };
/** What an event stop is called by the deck it deals from (a half floor's landing, door, Coffee Break, ...). */
export const DECK_LABEL: Record<string, string> = { office: "Incident", landing: "Landing", door: "The door", "coffee-break": "Coffee Break", wager: "Office Pool", errand: "Errand", payoff: "Errand" };
/** A stop's name on the map and the stage: its deck's name for an event stop, else its kind's. */
export const stopLabel = (stop: Pick<Stop, "kind" | "deck">) => (stop.deck ? DECK_LABEL[stop.deck] : undefined) ?? STOP_LABEL[stop.kind] ?? stop.kind;
/** The icon a stop draws: its deck's, when there is one, else its kind's. */
const iconKind = (stop: Pick<Stop, "kind" | "deck">) => (stop.deck && PATH_ICONS[stop.deck] ? stop.deck : stop.kind);
/** "The Toner Annex, Floor 2½" on a half floor, "Floor 3, The Open Plan" on a floor: where a stop is, in one line. */
export function placeLine(run: FieldRun, stopIndex = run.stop) {
  const half = halfFloorFor(run, stopIndex);
  if (half) return `${half.name}, Floor ${half.number}`;
  const floor = FLOORS[stopsFor(run)[stopIndex]?.floor ?? 0];
  return floor ? `${floor.name}, Floor ${FLOORS.indexOf(floor) + 1}` : "";
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
/** One small line icon per kind of stop. */
const LADDER_ICONS: Record<string, ReactNode> = {
  bout: <><path {...stroke} d="M5 19 15 9M15 9l2-5 3 3-5 2M7 14l3 3M4 20l2-2" /></>,
  elite: <><path {...stroke} d="M4 18h16M5 18 4 8l5 4 3-6 3 6 5-4-1 10" /><circle cx="12" cy="14" r="1.4" fill="currentColor" /></>,
  boss: <><path {...stroke} d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z" /></>,
  boon: <><path {...stroke} d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></>,
  supply: <><path {...stroke} d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" /></>,
  vending: <><rect {...stroke} x="5" y="3" width="14" height="18" rx="2" /><path {...stroke} d="M8 7h5M8 11h5M8 15h5M16 7v8" /></>,
  event: <><path {...stroke} d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.5-1.5 1.2-1.5 2.3M12 18h.01" /><circle {...stroke} cx="12" cy="12" r="9" /></>,
  infirmary: <><path {...stroke} d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" /></>,
  corridor: HALF_FLOOR_ICONS.corridor,
};

/**
 * Every path icon, by kind: the Ladder's stops and Story Mode's spaces (app/story-board.tsx). One drawing per meaning,
 * so a bout, an elite, a find or a vending machine looks the same on both boards.
 */
const PATH_ICONS: Record<string, ReactNode> = {
  ...LADDER_ICONS,
  encounter: LADDER_ICONS.bout,
  "act-elite": LADDER_ICONS.boss,
  mystery: LADDER_ICONS.event,
  chapter: <><path {...stroke} d="M5 21V4M5 4h11l-2 4 2 4H5" /></>,
  fork: <><path {...stroke} d="M12 21v-7M12 14 6 8M12 14l6-6M6 8V4M6 4 3.5 6.5M6 4l2.5 2.5M18 8V4M18 4l-2.5 2.5M18 4l2.5 2.5" /></>,
  special: <><path {...stroke} d="M6 3h9l3 3v15H6zM15 3v3h3M9 11h6M9 15h6" /></>,
  "key-object": <><circle {...stroke} cx="8" cy="12" r="4" /><path {...stroke} d="M12 12h9M18 12v3M21 12v2" /></>,
  "torn-page": <><path {...stroke} d="M6 3h12v9l-2 2 2 2-2 2 2 2v1H6zM9 8h6M9 12h4" /></>,
  witness: <><circle {...stroke} cx="12" cy="8" r="3.5" /><path {...stroke} d="M5 20c1-4 4-6 7-6s6 2 7 6" /></>,
  dinner: <><path {...stroke} d="M3 12h18M5 12c0 4 3 7 7 7s7-3 7-7M9 9c0-2 1-2 1-4M13 9c0-2 1-2 1-4" /></>,
  dummy: <><circle {...stroke} cx="12" cy="12" r="8" /><circle {...stroke} cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /></>,
  "lost-found": <><path {...stroke} d="M4 9h16v11H4zM4 9l2-5h12l2 5M10 13h4" /></>,
  auditor: <><path {...stroke} d="M8 4h8v3H8zM6 6H5v15h14V6h-1M8 12h8M8 16h5" /></>,
  tease: <><path {...stroke} d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14" /></>,
  bridge: <><path {...stroke} d="M3 17c3-6 15-6 18 0M3 17h18M8 13v4M16 13v4M12 12v5" /></>,
};
// The half floor's own kinds (rival, shop, landing, coffee-break, door, errand, wager) join the map's icons; the Ladder's
// drawing wins where both have one.
for (const [kind, icon] of Object.entries(HALF_FLOOR_ICONS)) PATH_ICONS[kind] ??= icon;
PATH_ICONS.payoff = PATH_ICONS.errand;
PATH_ICONS.opening = PATH_ICONS.tease;
PATH_ICONS.ending = PATH_ICONS.tease;
PATH_ICONS["post-credits"] = PATH_ICONS.special;

export const StopIcon = ({ kind }: { kind: string }) => <svg className="ladder-icon" viewBox="0 0 24 24" aria-hidden="true">{PATH_ICONS[kind] ?? PATH_ICONS.event}</svg>;

type Indexed = Stop & { at: number };
const AtlasConfetti = lazy(() => import("../ui/fx/atlas-confetti"));
const LandingSlam = lazy(() => import("../ui/fx/fx-atlas"));

/** The ladder's rungs, ground up: every floor, with each half floor's step after the floor it follows. */
function Rungs({ run, stops }: { run: FieldRun; stops: readonly Indexed[] }) {
  const states = rungStates(run);
  const halves = [...states.halves.keys()];
  const floorState = (index: number): MapState => states.floors[index];
  const halfState = (half: number): MapState => states.halves.get(half)!;
  return <ol className={`ladder-rungs${halves.length ? " ladder-rungs--with-halves" : ""}`} aria-label="Floors, from the ground up">
    {FLOORS.map((floor, index) => {
      const state = floorState(index);
      const half = halves.find((item) => stops.find((stop) => stop.half === item)?.floor === index + 1);
      const info = half === undefined ? null : halfFloorFor(run, stops.find((stop) => stop.half === half)!.at);
      return [
        <li key={floor.id} className={`ladder-rung is-${state}`} aria-current={state === "here" ? "step" : undefined}>
          <span className="ladder-rung-number">{index + 1}</span><span className="ladder-rung-name">{floor.name.replace(/^The /, "")}</span>
          <span className="sr-only">{state === "done" ? ", cleared" : state === "here" ? ", you are on this floor" : ""}</span>
        </li>,
        info && half !== undefined ? <HalfStep key={`half-${half}`} number={info.number} name={info.name} state={halfState(half)} /> : null,
      ];
    })}
  </ol>;
}

/** The half floor you stand on, as its vertical path: the landing and the fork, both routes, then the merchant to the door. */
function HalfFloorMap({ run, stops, here }: { run: FieldRun; stops: readonly Indexed[]; here: Indexed }) {
  const info = halfFloorFor(run, here.at)!;
  const pathRef = useRef<HTMLDivElement>(null);
  useTokenHop(pathRef, info.id, String(run.stop));
  const mine = stops.filter((stop) => stop.half === here.half && stop.segment === "half");
  const forkAt = mine.find((stop) => stop.kind === "fork")?.at;
  const fork = forkAt === undefined ? null : forkFor({ ...run, stop: forkAt });
  const chosen = run.lanes?.[here.half!] ?? null;
  const state = (stop: Indexed): MapState => stop.at === run.stop ? "here" : stop.at < run.stop && (!stop.lane || stop.lane === chosen) ? "done" : "ahead";
  const node = (stop: Indexed, label = stopLabel(stop)): PathStop => ({ kind: iconKind(stop), label, state: state(stop) });
  const lanes: PathLane[] = (fork?.lanes ?? []).map((lane) => ({
    id: lane.id, name: lane.name, stamp: lane.stamp,
    stops: mine.filter((stop) => stop.lane === lane.id).map((stop, index) => ({ ...node(stop, lane.stops[index]?.label), chip: lane.stops[index]?.chip })),
  }));
  return <div className="ladder-half" data-place={info.id} ref={pathRef}>
    <HalfFloorPath number={info.number} name={info.name} chosen={chosen} icon={(kind) => <StopIcon kind={kind} />}
      piece={<BoardToken className="ladder-half-token" />}
      head={mine.filter((stop) => stop.part === "head" || stop.part === "fork").map((stop) => node(stop))}
      lanes={lanes}
      tail={mine.filter((stop) => stop.part === "tail").map((stop) => node(stop))} />
  </div>;
}

/**
 * `live` (auto-continue running): the stop in play gets a brass ring, and each cleared bout node carries its pay stamp
 * (ladder-chain-stamps.ts); the path follows the token smoothly unless motion is reduced.
 */
export function LadderMap({ run, portrait, live = false }: { run: FieldRun; portrait: (catalogId: string) => string | undefined; live?: boolean }) {
  const stops: Indexed[] = stopsFor(run).map((stop, at) => ({ ...stop, at }));
  const here = run.status === "active" ? stops[run.stop] ?? null : null;
  const floorIndex = here?.floor ?? (run.status === "won" ? FLOORS.length - 1 : stops[Math.min(run.stop, stops.length - 1)]?.floor ?? 0);
  const onHalf = here?.segment === "half";
  const path = stops.filter((stop) => stop.floor === floorIndex && stop.segment === "floor");
  const done = (index: number) => index < run.stop || run.status === "won";
  // Keep the stop you are on in view along the path (phones scroll it sideways), without moving the page.
  const pathRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const path = pathRef.current;
    const current = path?.querySelector<HTMLElement>("[aria-current='step']");
    if (path && current) path.scrollTo({ left: current.offsetLeft - path.clientWidth / 2 + current.offsetWidth / 2, behavior: live && !prefersReducedMotion() ? "smooth" : "auto" });
  }, [run.stop]); // eslint-disable-line react-hooks/exhaustive-deps
  const stamps = live ? chainStamps(run) : {};
  useTokenHop(pathRef, `floor-${floorIndex}`, `${run.status}:${run.stop}`);
  const half = onHalf ? halfFloorFor(run) : null, fx = useFx({ autopilot: Boolean(run.autoContinue?.on) }), landed = useLandingKey(run.stop), floorCleared = useLandingKey(floorIndex);
  return <section className="ladder-map" aria-label="The Corporate Ladder">
    {floorCleared && <Suspense fallback={null}><AtlasConfetti key={floorCleared} fx={fx} seed={floorIndex + 1} /></Suspense>}
    <Rungs run={run} stops={stops} />
    <div className="ladder-floor">
      <header>
        {half ? <><span className="eyebrow">Half floor · between Floors {floorIndex} and {floorIndex + 1}</span><b>{half.name}, Floor {half.number}</b></>
          : <><span className="eyebrow">Floor {floorIndex + 1}</span><b>{FLOORS[floorIndex].name}</b></>}
        {/* At the run's very start the stage shows the full slip; from then on the floor header carries it. */}
        {run.buildingNotice && run.status === "active" && (run.stop > 0 || run.bouts.length > 0) && <NoticeSlip compact title={run.buildingNotice.title} line={run.buildingNotice.line} />}{!half && run.status === "active" && path[0]?.at === run.stop && <FloorClearedNote floorIndex={floorIndex} />}
      </header>
      {/* The path and its key share one frame, so the key sits in the path's corner at every width (W2-12). */}
      <div className="ladder-path-frame">{onHalf && here ? <HalfFloorMap run={run} stops={stops} here={here} /> : <ol ref={pathRef} className="ladder-path" data-place={FLOORS[floorIndex].id} tabIndex={0} aria-label={`${FLOORS[floorIndex].name}: stops`}>
        {path.map((stop, step) => {
          const state = done(stop.at) ? "done" : here && stop.at === run.stop ? "here" : "ahead";
          const boss = stop.kind === "boss" ? opponentFor({ ...run, stop: stop.at }) : null;
          const twist = state !== "done" ? twistFor(run, stop.at) : null;
          const label = stop.kind === "boss" ? bossTitle(stop.floor) ?? STOP_LABEL.boss : tileName(stop.floor, stop.kind) ?? stopLabel(stop);
          const stamp = stamps[stop.at];
          const inPlay = live && state === "here" && isFight(stop.kind);
          return <li key={stop.at} className={`ladder-stop is-${state} is-${stop.kind}${step % 2 ? " is-low" : ""}${inPlay ? " is-live" : ""}`} aria-current={state === "here" ? "step" : undefined}>
            {state === "here" && <BoardToken className="ladder-token" />}
            {inPlay && <span className="ladder-live-ring" aria-hidden="true" />}
            <span className="ladder-node">{state === "here" && landed && <Suspense fallback={null}><LandingSlam key={landed} fx={fx} seed={run.stop} /></Suspense>}
              {boss && state !== "done" ? <img className="ladder-boss" src={portrait(boss)} alt="" {...facingProps(portrait(boss))} /> : <StopIcon kind={iconKind(stop)} />}
              {state === "done" && <span className="ladder-check" aria-hidden="true">✓</span>}
              {stamp && <NodeStampMark stamp={stamp} />}
            </span>
            <span className="ladder-label">{label}</span>
            {twist && <span className={`ladder-twist is-${twist.kind}`} title={twist.text}><span className="sr-only">{twist.kind === "case" ? "Case" : "Twist"}: </span>{twist.name}</span>}
            <span className="sr-only">{state === "done" ? `, cleared${stampWords(stamp)}` : state === "here" ? `, you are here${inPlay ? ", in play" : ""}${stampWords(stamp)}` : ""}</span>
          </li>;
        })}
      </ol>}<MapKey /></div>
    </div>
  </section>;
}

/** A cleared bout's pay stamp, inside its node so it moves with it: the newest at full size, older ones as a small seal. */
function NodeStampMark({ stamp }: { stamp: NodeStamp }) {
  const words = stamp.kind === "paid" ? `+${stamp.merit}` : stamp.kind === "lost" ? "Lost" : stamp.kind === "unpaid" ? "Unpaid" : "Spare used";
  return <span className={`ladder-stamp is-${stamp.kind}${stamp.recent ? " is-recent" : ""}${stamp.spare && stamp.kind !== "spare" ? " is-spare" : ""}`} aria-hidden="true">{words}</span>;
}

/**
 * The map's key (content/hero-cards.json legend): a 44px "(i) Key" chip in the path's corner (design study W2-12) that
 * opens what the bout, elite, rest and boss stops mean. Escape closes it and puts focus back on the chip.
 */
const LEGEND_ICON: Record<string, string> = { fight: "bout", elite: "elite", rest: "infirmary", boss: "boss" };
function MapKey() {
  const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== "Escape" || !event.currentTarget.open) return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus();
  };
  return <details className="ladder-legend" onKeyDown={closeOnEscape}><summary aria-label="Map key"><span aria-hidden="true">i</span>Key</summary>
    <dl>{heroCards.mapLegendTooltips.map((entry) => <div key={entry.id}><dt><StopIcon kind={LEGEND_ICON[entry.id] ?? entry.id} />{entry.label}</dt><dd>{entry.tooltip}</dd></div>)}</dl>
  </details>;
}
