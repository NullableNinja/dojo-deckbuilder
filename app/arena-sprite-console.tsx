// The Test Arena's Sprites console: pick who fights, see the full pose sheet of a fighter (drawn, standing in for a
// missing pose, or the portrait), pin any pose on the mat, play through every pose, or let the fight drive the poses.
import { useEffect, useMemo, useState } from "react";
import type { EngineCard } from "./clash-engine.ts";
import { artistUrl } from "./card-art";
import { POSES, drawnPoseCount, poseName, resolveSprite, spritesFor, type PoseId } from "./fighter-sprites";
import type { LivePose } from "./fighter-sprite";

const SOURCE_LABEL = { sprite: "Drawn", "stand-in": "Stand-in", portrait: "Portrait" } as const;
const SIDES = [{ seat: 0, label: "You" }, { seat: 1, label: "Opponent" }] as const;

export function SpriteConsole({ fighters, roster, onFighters, pinned, onPin, live }: {
  fighters: [EngineCard, EngineCard];
  roster: EngineCard[];
  onFighters: (ids: [string, string]) => void;
  pinned: Partial<Record<number, PoseId>>;
  onPin: (seat: number, pose: PoseId | null) => void;
  live: Partial<Record<number, LivePose>>;
}) {
  const [side, setSide] = useState<0 | 1>(0);
  const [playing, setPlaying] = useState(false);
  const card = fighters[side];
  const drawn = spritesFor(card);
  const count = drawnPoseCount(card);
  const sheet = useMemo(() => POSES.map((pose) => ({ ...pose, sprite: resolveSprite(card, pose.id) })), [card]);
  // Play every pose: step the pin through the list, then hand the fighter back to the fight.
  useEffect(() => {
    if (!playing) return;
    let index = 0;
    onPin(side, POSES[0].id);
    const timer = window.setInterval(() => {
      index += 1;
      if (index >= POSES.length) { window.clearInterval(timer); setPlaying(false); onPin(side, null); return; }
      onPin(side, POSES[index].id);
    }, 900);
    return () => window.clearInterval(timer);
  }, [playing, side]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>
    <section aria-label="Fighters">
      <h3>Fighters</h3>
      {SIDES.map((entry) => <label key={entry.seat} className="arena-field"><span>{entry.label}</span>
        <select value={fighters[entry.seat].catalogId} onChange={(event) => { const ids: [string, string] = [fighters[0].catalogId, fighters[1].catalogId]; ids[entry.seat] = event.target.value; onFighters(ids); }}>
          {roster.map((fighter) => { const size = drawnPoseCount(fighter); return <option key={fighter.catalogId} value={fighter.catalogId}>{fighter.name}{size ? ` · ${size}/${POSES.length} sprites` : ""}</option>; })}
        </select></label>)}
      <p className="arena-help">Changing a fighter starts a new battle.</p>
    </section>

    <section aria-label="Sprite sheet">
      <div className="arena-seg" role="radiogroup" aria-label="Whose sprites">{SIDES.map((entry) => <button type="button" role="radio" aria-checked={side === entry.seat} key={entry.seat} className={side === entry.seat ? "is-on" : ""} onClick={() => { if (side === entry.seat) return; if (playing) onPin(side, null); setPlaying(false); setSide(entry.seat); }}>{entry.label}</button>)}</div>
      <h3>{card.name} <small>· {count} of {POSES.length} drawn</small></h3>
      {Object.keys(drawn.poses).length === 0 && <p className="arena-help">No sprites yet: every pose shows the portrait, exactly as the game does today. Add images to <code>app/assets/sprites/{slugHint(card.name)}/</code>.</p>}
      {drawn.unmatched.length > 0 && <p className="arena-help arena-warn">Not recognised (rename to a pose name): {drawn.unmatched.join(", ")}</p>}
      <div className="arena-row">
        <button type="button" className="button primary" onClick={() => setPlaying(true)} disabled={playing}>{playing ? "Playing…" : `Play all ${POSES.length}`}</button>
        <button type="button" className="button ghost" onClick={() => { setPlaying(false); onPin(side, null); }} disabled={!pinned[side] && !playing}>Let the fight pose</button>
      </div>
      <p className="arena-now"><b>On the mat</b><span>{live[side] ? `${poseName(live[side]!.wanted)}${live[side]!.source === "sprite" ? "" : live[side]!.source === "stand-in" ? ` (stand-in: ${poseName(live[side]!.pose)})` : " (portrait)"}` : "—"}{pinned[side] ? " · pinned" : " · driven by the fight"}</span></p>
      <ol className="sprite-sheet">{sheet.map((pose) => <li key={pose.id}>
        <button type="button" className={`sprite-tile is-${pose.sprite.source}${pinned[side] === pose.id ? " is-pinned" : ""}`} aria-pressed={pinned[side] === pose.id} title={`${pose.name}: ${pose.when}. Click to pin it on the mat.`} onClick={() => { setPlaying(false); onPin(side, pinned[side] === pose.id ? null : pose.id); }}>
          <span className="sprite-tile__art"><img src={pose.sprite.url ?? artistUrl(card)} alt="" loading="lazy" /></span>
          <b>{pose.number}. {pose.name}</b>
          <small>{pose.group} · {pose.when}</small>
          <em>{SOURCE_LABEL[pose.sprite.source]}{pose.sprite.source === "stand-in" ? `: ${poseName(pose.sprite.pose)}` : ""}</em>
        </button>
      </li>)}</ol>
    </section>
  </>;
}

const slugHint = (name: string) => name.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
