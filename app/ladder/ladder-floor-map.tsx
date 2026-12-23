// The Corporate Ladder's floor map for the run view (app/ladder/ladder-run-view.tsx): the map of the climb
// (app/ladder/ladder-map.tsx) and, on a phone during an active run, the one status strip the floor row folds into.
import { useState } from "react";
import { facingProps } from "../cards/card-art";
import { currentStop, FLOORS, floorPlace, halfFloorFor, type FieldRun } from "./ladder-run";
import { LadderMap } from "./ladder-map";
import { portrait, shortName } from "./ladder-fighters";
import { useMediaQuery } from "../ui/use-media-query";
import { chainTally } from "../mat/auto-continue";
import { formatAmount } from "../ui/amount";

/**
 * The phone's one status strip: who climbs and their HP, where they are (the floor's name and number), and under them
 * the climb as one full-width strip of seven floor segments (design study W2-12). A half floor counts as the floor above
 * it, so on a half floor that floor's segment is lit as "here" with its half-floor number ("1½") and a dashed edge.
 */
function RunStatusStrip({ run, floor }: { run: FieldRun; floor: number }) {
  const tally = run.orders ? chainTally(run) : null;
  const art = portrait(run.fighterId);
  const half = halfFloorFor(run);
  const where = half ? half.name : FLOORS[floor].name;
  const state = (index: number) => (index < floor ? "is-done" : index === floor ? `is-here${half ? " is-landing" : ""}` : "");
  return <section className="field-run-status" aria-label="Current run">
    {art && <img src={art} alt="" {...facingProps(art)} />}
    <div><h2>{shortName(run.fighterId)}</h2><div className="field-status-hp"><progress aria-label="Fighter HP" value={run.hp} max={run.maxHp} /><b>{run.hp}/{run.maxHp} HP</b></div></div>
    <span>{half ? `Floor ${half.number}` : `Floor ${floor + 1}`}</span>
    {tally && <b className="field-run-status__tally">+{formatAmount(tally.merit)} Merit<span className="sr-only"> this run, in all</span></b>}
    <p className="field-run-status__where">{where}</p>
    <ol className="field-floor-strip" aria-hidden="true">{FLOORS.map((entry, index) => <li key={entry.id} className={state(index)}>{index === floor && half ? half.number : index + 1}</li>)}</ol>
  </section>;
}

/**
 * The status strip (phones, active run only) above the map of the climb. While auto-continue runs (`running`) the map
 * is never folded away: the board stays on screen, live (the stop in play ringed, cleared bouts stamped).
 */
export function FloorMap({ run, compact, running = false }: { run: FieldRun; compact: boolean; running?: boolean }) {
  const stop = currentStop(run);
  const shortPortrait = useMediaQuery("(max-width: 440px) and (max-height: 660px) and (orientation: portrait)");
  const [mapOpen, setMapOpen] = useState(false);
  const active = run.status === "active";
  const half = stop?.segment === "half";
  const foldMap = active && !running && (shortPortrait || (compact && half));
  const place = floorPlace(run);
  const map = <LadderMap run={run} portrait={portrait} live={running} />;
  return <>
    {compact && stop && active && <RunStatusStrip run={run} floor={stop.floor} />}
    {foldMap ? <details className="field-map-fold" open={mapOpen} onToggle={(event) => setMapOpen(event.currentTarget.open)}><summary>{half ? "Half-floor map" : "Floor map"} · Stop {place.at} of {place.of}</summary>{mapOpen && map}</details> : map}
  </>;
}
