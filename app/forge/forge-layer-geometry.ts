// Where a scene layer sits on the Card Forge's 4:3 stage, and where its visible body is. Actor poses and props share a
// 4:3 canvas that is mostly transparent, so the editor sizes a layer's tap area and outline to the picture's opaque
// box (measured when the pictures are built: scripts/build-forge-props.py), not to the whole canvas. A layer in front
// then never steals a tap from the visible body of the layer behind it.
//
// Pure data and arithmetic, read from the asset manifests, so it runs (and is tested) outside the browser.
import actorManifest from "../assets/forge/actors-runtime/manifest.json" with { type: "json" };
import propManifest from "../assets/forge/props-runtime/manifest.json" with { type: "json" };
import { DEFAULT_POSE, NATURAL_HEIGHT, type SceneLayer } from "./forge-scene.ts";

/** A rectangle as shares (0..1) of whatever holds it: a picture's canvas, or the stage. */
export type Box = { left: number; top: number; right: number; bottom: number };
type Corners = [number, number, number, number];
type ActorManifest = { actors: Record<string, { poses: { id: string; box: Corners }[] }> };
type PropManifest = { props: Record<string, { box: Corners }> };

const ACTORS = (actorManifest as unknown as ActorManifest).actors;
const PROP_BOXES = (propManifest as unknown as PropManifest).props;
export const WHOLE_CANVAS: Box = { left: 0, top: 0, right: 1, bottom: 1 };
/** An old standing cast picture (no actor pack) is about 3 wide for 4 tall. */
const PORTRAIT_WIDTH = 0.75;

const boxOf = ([left, top, right, bottom]: Corners): Box => ({ left, top, right, bottom });

/** Whether a layer is drawn on the shared 4:3 canvas (actor packs and props) or is an old portrait-shaped cast image. */
const onCanvas = (layer: SceneLayer) => layer.kind === "prop" || Object.hasOwn(ACTORS, layer.id);

/** A layer's size as shares of the 4:3 stage: on a 4:3 stage a 4:3 picture is as wide (in %) as it is tall. */
export function layerSize(layer: SceneLayer) {
  const height = NATURAL_HEIGHT[layer.kind] * layer.scale;
  return { height, width: onCanvas(layer) ? height : height * PORTRAIT_WIDTH };
}

/**
 * The opaque part of a layer's picture, as shares of its own canvas, unflipped. The pose drawn is the chosen one when
 * its file exists, else the ready stance (as app/forge/forge-assets.ts picks the file); a picture without a measured box
 * (an old portrait, a missing file) counts as all body.
 */
export function opaqueBox(layer: SceneLayer): Box {
  if (layer.kind === "prop") return Object.hasOwn(PROP_BOXES, layer.id) ? boxOf(PROP_BOXES[layer.id].box) : WHOLE_CANVAS;
  const poses = Object.hasOwn(ACTORS, layer.id) ? ACTORS[layer.id].poses : [];
  const drawn = poses.find((pose) => pose.id === layer.pose) ?? poses.find((pose) => pose.id === DEFAULT_POSE) ?? poses[0];
  return drawn ? boxOf(drawn.box) : WHOLE_CANVAS;
}

/** Where a layer's visible body lies on the stage (shares of the stage), mirrored when the layer is flipped. */
export function visibleArea(layer: SceneLayer): Box {
  const { width, height } = layerSize(layer);
  const box = opaqueBox(layer);
  const [left, right] = layer.flip ? [1 - box.right, 1 - box.left] : [box.left, box.right];
  const originX = layer.x - width / 2;
  const originY = layer.y - height;
  return { left: originX + left * width, right: originX + right * width, top: originY + box.top * height, bottom: originY + box.bottom * height };
}

export const contains = (box: Box, x: number, y: number) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
