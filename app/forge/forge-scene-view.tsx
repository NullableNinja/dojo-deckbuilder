// The Card Forge's art on screen (app/forge/forge-scene.ts): a scene drawn on the card, and the editor where layers are
// dragged, resized and flipped. The editor works by pointer and touch (drag a layer to move it; drag its corner handle
// to resize it) and by keyboard (Tab to a layer; arrows move it, Shift for bigger steps; + and - resize; F flips;
// Delete removes it), so every placement can be made without a mouse.
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { NATURAL_HEIGHT, SCALE_RANGE, type Scene, type SceneLayer } from "./forge-scene";
import { CAST_MEMBERS, layerUrl, poseLabel, poseRetired, PROPS } from "./forge-assets";
import { layerSize, opaqueBox, visibleArea, WHOLE_CANVAS, type Box } from "./forge-layer-geometry";
import "./forge-scene.css";

const percent = (share: number) => `${share * 100}%`;

/**
 * Where a layer draws on the stage. The card and the editor both use this one transform on the same 4:3 stage
 * (.forge-stage, fitted inside whatever box holds it), so the editor shows exactly what the card prints.
 */
const layerStyle = (layer: SceneLayer): CSSProperties => {
  const size = layerSize(layer);
  return {
    left: percent(layer.x), top: percent(layer.y), height: percent(size.height), width: percent(size.width),
    transform: `translate(-50%, -100%)${layer.flip ? " scaleX(-1)" : ""}`,
  };
};

/** A box placed inside its holder (a layer's canvas): the tap area and outline cover the picture's opaque body only. */
const boxStyle = (box: Box): CSSProperties => ({ left: percent(box.left), top: percent(box.top), width: percent(box.right - box.left), height: percent(box.bottom - box.top) });

/** The resize handle sits on the top right corner of the layer's visible body, kept inside the stage (a 44 px target never off screen). */
const handleStyle = (layer: SceneLayer): CSSProperties => {
  const area = visibleArea(layer);
  return { left: `clamp(22px, ${percent(area.right)}, calc(100% - 22px))`, top: `clamp(22px, ${percent(area.top)}, calc(100% - 22px))` };
};

/** A layer as the editor names it ("Alice, Front kick"); a pose the library no longer has says "pose retired". */
export const layerName = (layer: SceneLayer) => layer.kind === "cast"
  ? `${CAST_MEMBERS.find((member) => member.id === layer.id)?.name ?? layer.id}${layer.pose ? `, ${poseRetired(layer) ? "pose retired" : poseLabel(layer.pose, layer.id)}` : ""}`
  : PROPS.find((prop) => prop.id === layer.id)?.name ?? layer.id;

/** A scene as it prints on a card: the backdrop fills the art box, the layers stand on the fitted 4:3 stage. */
export function ForgeScene({ scene }: { scene: Scene }) {
  return <div className="forge-scene" data-backdrop={scene.backdrop} aria-hidden="true">
    <div className="forge-stage">
      {scene.layers.map((layer, index) => { const url = layerUrl(layer); return url ? <img key={index} className={`forge-layer is-${layer.kind}`} src={url} alt="" draggable={false} loading="lazy" decoding="async" style={layerStyle(layer)} /> : null; })}
    </div>
  </div>;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
type Drag = { index: number; mode: "move" | "resize"; startX: number; startY: number; layer: SceneLayer; key: string };

/**
 * The editable scene: drag to move, drag the corner to resize, keys for everything. `onChange` gets a merge key for
 * edits that belong together (one drag; nudging the same layer again), so Undo takes them back as one step. The box
 * is marked data-pager-ignore, so dragging a layer never turns the Forge's page.
 */
export function ForgeSceneEditor({ scene, selected, onSelect, onChange }: { scene: Scene; selected: number | null; onSelect: (index: number | null) => void; onChange: (scene: Scene, mergeKey?: string) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const update = (index: number, patch: Partial<SceneLayer>, mergeKey?: string) => onChange({ ...scene, layers: scene.layers.map((layer, at) => at === index ? { ...layer, ...patch } : layer) }, mergeKey);
  const begin = (event: PointerEvent, index: number, mode: Drag["mode"]) => {
    event.preventDefault(); event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    onSelect(index);
    drag.current = { index, mode, startX: event.clientX, startY: event.clientY, layer: scene.layers[index], key: `${mode}-${event.pointerId}-${Math.round(event.timeStamp)}` };
  };
  const move = (event: PointerEvent) => {
    const active = drag.current;
    const rect = stage.current?.getBoundingClientRect();
    if (!active || !rect) return;
    const dx = (event.clientX - active.startX) / rect.width;
    const dy = (event.clientY - active.startY) / rect.height;
    if (active.mode === "move") update(active.index, { x: Math.round(clamp(active.layer.x + dx, 0, 1) * 1000) / 1000, y: Math.round(clamp(active.layer.y + dy, 0.05, 1) * 1000) / 1000 }, active.key);
    else {
      // Dragging the corner up and out grows the layer; down and in shrinks it.
      const grow = (dx - dy) / NATURAL_HEIGHT[active.layer.kind];
      update(active.index, { scale: Math.round(clamp(active.layer.scale + grow, SCALE_RANGE.min, SCALE_RANGE.max) * 100) / 100 }, active.key);
    }
  };
  const end = () => { drag.current = null; };
  const keys = (event: KeyboardEvent, index: number) => {
    const layer = scene.layers[index];
    const step = event.shiftKey ? 0.1 : 0.02;
    const patch: Partial<SceneLayer> | null =
      event.key === "ArrowLeft" ? { x: clamp(layer.x - step, 0, 1) } : event.key === "ArrowRight" ? { x: clamp(layer.x + step, 0, 1) }
      : event.key === "ArrowUp" ? { y: clamp(layer.y - step, 0.05, 1) } : event.key === "ArrowDown" ? { y: clamp(layer.y + step, 0.05, 1) }
      : event.key === "+" || event.key === "=" ? { scale: clamp(layer.scale + 0.1, SCALE_RANGE.min, SCALE_RANGE.max) } : event.key === "-" || event.key === "_" ? { scale: clamp(layer.scale - 0.1, SCALE_RANGE.min, SCALE_RANGE.max) }
      : event.key.toLowerCase() === "f" && !event.ctrlKey && !event.metaKey ? { flip: !layer.flip } : null;
    if (patch) { event.preventDefault(); update(index, patch, "flip" in patch ? undefined : `nudge-${index}`); return; }
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); onChange({ ...scene, layers: scene.layers.filter((_, at) => at !== index) }); onSelect(null); }
  };
  const active = selected !== null ? scene.layers[selected] : undefined;
  return <div className="forge-scene forge-scene--editor" data-backdrop={scene.backdrop} data-pager-ignore="" onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={() => onSelect(null)}>
    <div ref={stage} className="forge-stage">
      {scene.layers.map((layer, index) => {
        const url = layerUrl(layer);
        const on = selected === index;
        // The layer box (the whole canvas) ignores pointers; only its body, the opaque box, takes taps and drags.
        return <div key={index} className={`forge-edit-layer is-${layer.kind}${on ? " is-selected" : ""}`} style={layerStyle(layer)}>
          {url ? <img src={url} alt="" draggable={false} /> : <span className="forge-layer-missing">{layerName(layer)}</span>}
          <div className="forge-edit-body" style={boxStyle(url ? opaqueBox(layer) : WHOLE_CANVAS)} role="button" tabIndex={0}
            aria-label={`${layerName(layer)}: drag to move. Arrows move, plus and minus resize, F flips, Delete removes.`} aria-pressed={on}
            onPointerDown={(event) => begin(event, index, "move")} onKeyDown={(event) => keys(event, index)} onFocus={() => onSelect(index)} />
        </div>;
      })}
      {active && selected !== null && <span className="forge-resize" style={handleStyle(active)} onPointerDown={(event) => begin(event, selected, "resize")} aria-hidden="true"><i /></span>}
    </div>
    {!scene.layers.length && <p className="forge-scene-empty">Pick a stage above, or add a character or a prop below, then drag it into place.</p>}
  </div>;
}
