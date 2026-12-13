// The Card Forge's art desk (the Look step's "Art desk"): stage presets, the backdrop, the scene editor at the card's true proportions, the selected
// layer's tools (the pose sheet for a character, app/forge/forge-pose-sheet.tsx), the cast and props, your own picture, foil and flavor. Undo and Redo (buttons, Ctrl+Z and
// Ctrl+Shift+Z) take back scene edits; the history itself lives in the page (app/forge/forge-history.ts).
import type { KeyboardEvent } from "react";
import type { ForgeDesign } from "./card-forge";
import { MAX_LAYERS, newLayer, SCALE_RANGE, type Scene, type SceneLayer } from "./forge-scene";
import { CAST_MEMBERS, poseRetired, PROPS } from "./forge-assets";
import { ForgePosePicker } from "./forge-pose-sheet";
import { ForgeSceneEditor, layerName } from "./forge-scene-view";
import { RadioSegment } from "./forge-segment";
import { BACKDROPS, PLAIN_BACKDROP, STAGE_PRESETS, withBackdrop, withPreset } from "./forge-starters";

type ArtDeskProps = {
  design: ForgeDesign;
  onScene: (scene: Scene, mergeKey?: string) => void;
  onField: <K extends "flavor" | "foil" | "picture">(key: K, value: ForgeDesign[K]) => void;
  onUpload: (file: File | undefined) => void;
  selected: number | null; onSelect: (index: number | null) => void;
  undo: { can: boolean; run: () => void }; redo: { can: boolean; run: () => void };
};

const BACKDROP_IDS = BACKDROPS.map((backdrop) => backdrop.id);
const backdropLabel = (id: string) => BACKDROPS.find((backdrop) => backdrop.id === id)?.label ?? id;
/** Text-entry fields keep their own Ctrl+Z; a slider, checkbox or file field does not, so the scene's Undo runs there. */
const TEXT_ENTRY = new Set(["text", "search", "url"]);
const ownsUndo = (target: EventTarget) => target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && TEXT_ENTRY.has(target.type));

/** Adding, changing, reordering and removing the stage's layers; `selected` is the layer being edited. */
function layerMoves({ design, onScene, selected, onSelect }: Pick<ArtDeskProps, "design" | "onScene" | "selected" | "onSelect">) {
  const scene = design.scene;
  const layers = scene.layers;
  const full = layers.length >= MAX_LAYERS;
  const addLayer = (kind: SceneLayer["kind"], id: string) => { if (full) return; onScene({ ...scene, layers: [...layers, newLayer(kind, id)] }); onSelect(layers.length); };
  const editLayer = (patch: Partial<SceneLayer>, mergeKey?: string) => { if (selected === null) return; onScene({ ...scene, layers: layers.map((layer, index) => index === selected ? { ...layer, ...patch } : layer) }, mergeKey); };
  const moveLayer = (by: number) => {
    if (selected === null) return;
    const to = selected + by;
    if (to < 0 || to >= layers.length) return;
    const next = [...layers]; [next[selected], next[to]] = [next[to], next[selected]];
    onScene({ ...scene, layers: next }); onSelect(to);
  };
  const removeLayer = () => { if (selected === null) return; onScene({ ...scene, layers: layers.filter((_, index) => index !== selected) }); onSelect(null); };
  return { full, addLayer, editLayer, moveLayer, removeLayer };
}

/** Ctrl/Cmd+Z undoes the scene, Shift+Z or Y redoes it, except inside a field that keeps its own undo. */
const sceneShortcuts = ({ undo, redo }: Pick<ArtDeskProps, "undo" | "redo">) => (event: KeyboardEvent) => {
  if (!(event.ctrlKey || event.metaKey) || ownsUndo(event.target)) return;
  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) { event.preventDefault(); undo.run(); }
  else if ((key === "z" && event.shiftKey) || key === "y") { event.preventDefault(); redo.run(); }
};

export function ForgeArtDesk(props: ArtDeskProps) {
  const { design, onScene, onField, onUpload, selected, onSelect, undo, redo } = props;
  const scene = design.scene;
  const layers = scene.layers;
  const active = selected !== null ? layers[selected] : null;
  const member = active?.kind === "cast" ? CAST_MEMBERS.find((entry) => entry.id === active.id) : null;
  const { full, addLayer, editLayer, moveLayer, removeLayer } = layerMoves(props);
  const shortcuts = sceneShortcuts(props);

  return <div className="forge-art" onKeyDown={shortcuts}>
    <fieldset>
      <legend>Stage <small>drag to move · corner to resize · arrows, + and −, F to flip</small></legend>
      <div className="forge-wide forge-art-bar">
        <div className="forge-chips" role="group" aria-label="Stage presets">{STAGE_PRESETS.map((preset) => <button type="button" key={preset.id} onClick={() => { onScene(withPreset(scene, preset.scene)); onSelect(null); }}>{preset.label}</button>)}</div>
        <div className="forge-history" role="group" aria-label="Undo and redo">
          <button type="button" className="button ghost" onClick={undo.run} disabled={!undo.can} aria-keyshortcuts="Control+Z Meta+Z">↶ Undo</button>
          <button type="button" className="button ghost" onClick={redo.run} disabled={!redo.can} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">↷ Redo</button>
        </div>
      </div>
      <div className="forge-wide">
        <ForgeSceneEditor scene={scene} selected={selected} onSelect={onSelect} onChange={onScene} />
      </div>
      {active && <div className="forge-wide forge-layer-tools" role="group" aria-label={`Selected: ${layerName(active)}`}>
        <b className="forge-layer-name">{layerName(active)}</b>
        {member && <ForgePosePicker key={`${selected}-${member.id}`} member={member} pose={active.pose} retired={poseRetired(active)} onPick={(pose) => editLayer({ pose })} />}
        <button type="button" className="button ghost" aria-pressed={active.flip} onClick={() => editLayer({ flip: !active.flip })}>Facing {active.flip ? "left" : "right"} ⇄</button>
        <label className="forge-size"><span>Size</span><input type="range" min={SCALE_RANGE.min} max={SCALE_RANGE.max} step={0.05} value={active.scale} onChange={(event) => editLayer({ scale: Number(event.target.value) }, `size-${selected}`)} /></label>
        <button type="button" className="button ghost" onClick={() => moveLayer(1)} disabled={selected === layers.length - 1}>Bring forward</button>
        <button type="button" className="button ghost" onClick={() => moveLayer(-1)} disabled={selected === 0}>Send back</button>
        <button type="button" className="button ghost forge-layer-remove" onClick={removeLayer}>Remove</button>
      </div>}
      <div className="forge-wide">
        <h3 className="forge-group-title" id="forge-backdrop-title">Backdrop</h3>
        <RadioSegment label="Backdrop" options={BACKDROP_IDS} value={scene.backdrop ?? PLAIN_BACKDROP} onChange={(id) => onScene(withBackdrop(scene, id))} className="forge-swatches"
          optionLabel={backdropLabel} render={(id) => <><span className="forge-swatch" data-backdrop={id} aria-hidden="true" /><small>{backdropLabel(id)}</small></>} />
      </div>
      <div className="forge-wide">
        <h3 className="forge-group-title">Add a character <small>{layers.length}/{MAX_LAYERS} layers</small></h3>
        <div className="forge-chips" role="group" aria-label="Add a character">{CAST_MEMBERS.map((entry) => <button type="button" key={entry.id} onClick={() => addLayer("cast", entry.id)} disabled={full}>+ Add {entry.name}</button>)}</div>
      </div>
      {/* Tucked away by default: props are an extra, so the shelf of pictures does not take over the editor. */}
      <details className="forge-wide forge-prop-shelf">
        <summary className="forge-group-title">Add a prop <small>{PROPS.length} office props</small></summary>
        <ul className="forge-props" aria-label="Add a prop">{PROPS.map((prop) => <li key={prop.id}><button type="button" onClick={() => addLayer("prop", prop.id)} disabled={full} aria-label={`Add ${prop.name}`} ><img src={prop.url} alt="" loading="lazy" /><small aria-hidden="true">{prop.name}</small></button></li>)}</ul>
      </details>
    </fieldset>
    <fieldset>
      <legend>Finish</legend>
      <label className="forge-wide"><span>Flavor text</span><input value={design.flavor} maxLength={140} onChange={(event) => onField("flavor", event.target.value)} /></label>
      <label className="forge-check forge-wide"><input type="checkbox" checked={design.foil} onChange={(event) => onField("foil", event.target.checked)} /><span>Foil printing</span></label>
      <label className="forge-wide forge-upload"><span>Or use your own picture instead (stays on this device)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onUpload(event.target.files?.[0])} /></label>
      {design.picture && <button type="button" className="button ghost forge-wide" onClick={() => onField("picture", null)}>Remove the picture</button>}
    </fieldset>
  </div>;
}
