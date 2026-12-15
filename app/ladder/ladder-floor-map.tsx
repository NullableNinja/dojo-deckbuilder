// The Corporate Ladder's floor map for the run view (app/ladder/ladder-run-view.tsx): the map of the climb
// (app/ladder/ladder-map.tsx) and, on a phone during an active run, the one status strip the floor row folds into.
import { useState } from "react";
import config from "../../content/field-test.json";
import { facingProps } from "../cards/card-art";
import { currentStop, FLOORS, floorPlace, halfFloorFor, type FieldRun } from "./ladder-run";
import { LadderMap } from "./ladder-map";
import { portrait, shortName } from "./ladder-fighters";
import { useMediaQuery } from "../ui/use-media-query";

/** The half floors between the floors, in order (content/field-test.json), for the status strip's floor row. */
const HALF_FLOORS = config.halfFloors as { id: string; name: string; number: string }[];

/**
 * The phone's one status strip: who climbs and their HP, where they are (the floor's name and number), and the floor row
 * (seven floors and the half floors between them) folded in as one thin track, so the map above the stop shrinks to
 * its path (docs/cleanup/plan.md §2.1 #1).
 */
function RunStatusStrip({ run, floor }: { run: FieldRun; floor: number }) {
  const art = portrait(run.fighterId);
  const half = halfFloorFor(run);
  // The climb as 13 steps: Floor 1, 1½, 2, ... 7. A half floor sits after the floor it is numbered from.
  const steps = FLOORS.flatMap((entry, index) => [{ key: entry.id, label: `${index + 1}`, at: index * 2 }, ...(index < HALF_FLOORS.length ? [{ key: HALF_FLOORS[index].id, label: HALF_FLOORS[index].number, at: index * 2 + 1 }] : [])]);
  const here = half ? HALF_FLOORS.findIndex((entry) => entry.id === half.id) * 2 + 1 : floor * 2;
  const where = half ? half.name : FLOORS[floor].name;
  return <section className="field-run-status" aria-label="Current run">
    {art && <img src={art} alt="" {...facingProps(art)} />}
    <div><h2>{shortName(run.fighterId)}</h2><div className="field-status-hp"><progress aria-label="Fighter HP" value={run.hp} max={run.maxHp} /><b>{run.hp}/{run.maxHp} HP</b></div></div>
    <span>{half ? `Floor ${half.number}` : `Floor ${floor + 1}`}</span>
    <div className="field-run-status__track">
      <p>{where}</p>
      <ol aria-hidden="true">{steps.map((step) => <li key={step.key} className={`${step.at < here ? "is-done" : step.at === here ? "is-here" : ""}${step.at % 2 ? " is-half" : ""}`}>{step.at % 2 ? "" : step.label}</li>)}</ol>
    </div>
  </section>;
}

/** The status strip (phones, active run only) above the map of the climb. */
export function FloorMap({ run, compact }: { run: FieldRun; compact: boolean }) {
  const stop = currentStop(run);
  const shortPortrait = useMediaQuery("(max-width: 440px) and (max-height: 660px) and (orientation: portrait)");
  const [mapOpen, setMapOpen] = useState(false);
  const active = run.status === "active";
  const half = stop?.segment === "half";
  const foldMap = active && (shortPortrait || (compact && half));
  const place = floorPlace(run);
  const map = <LadderMap run={run} portrait={portrait} />;
  return <>
    {compact && stop && active && <RunStatusStrip run={run} floor={stop.floor} />}
    {foldMap ? <details className="field-map-fold" open={mapOpen} onToggle={(event) => setMapOpen(event.currentTarget.open)}><summary>{half ? "Half-floor map" : "Floor map"} · Stop {place.at} of {place.of}</summary>{mapOpen && map}</details> : map}
  </>;
}
