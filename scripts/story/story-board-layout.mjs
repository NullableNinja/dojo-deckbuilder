import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seedFromText } from "../../engine/run/seeds.mjs";

const SETTINGS = new Set(["office", "kitchen", "gym", "warehouse", "theater", "yard", "archive", "night", "hearing", "workshop"]);
const DIRECTIONS = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0], center: [0, 0] };
const SCREEN = { width: 360, height: 640, margin: 27, spacing: 48 };

export function readBoardDesigns(root) {
  const folder = join(root, "art-sources", "story-board-design");
  const designs = new Map();
  for (const name of readdirSync(folder).filter((entry) => /^acts-\d+-\d+\.json$/.test(entry)).sort()) {
    const data = JSON.parse(readFileSync(join(folder, name), "utf8"));
    for (const [chapter, design] of Object.entries(data)) {
      if (designs.has(chapter)) throw new Error(`${name}: duplicate board design for ${chapter}`);
      if (!SETTINGS.has(design.setting) || !Object.hasOwn(DIRECTIONS, design.layout)) {
        throw new Error(`${name}: ${chapter} needs a known setting and layout`);
      }
      const landmarks = design.landmarks;
      if (!Array.isArray(landmarks) || landmarks.length !== 3 || new Set(landmarks).size !== 3 || landmarks.some((label) => typeof label !== "string" || !label.trim())) {
        throw new Error(`${name}: ${chapter} needs three distinct landmark names`);
      }
      designs.set(chapter, design);
    }
  }
  return designs;
}

const inBounds = (value, bound) => Math.max(SCREEN.margin, Math.min(bound - SCREEN.margin, value));
const percent = (value, bound) => Math.round(value / bound * 10000) / 100;

/** A compass direction opens space for the chapter's landmark. A shallow bow in the route follows the room's frontage. */
function positionTile(tile, direction, phase) {
  const x = tile.x / 100;
  const y = tile.y / 100;
  const room = Math.sin(Math.PI * x) * Math.sin(Math.PI * y);
  const horizontalBend = Math.sin(2 * Math.PI * y + phase) * 0.026;
  const verticalBend = Math.sin(2 * Math.PI * x + phase) * 0.022;
  return {
    x: inBounds((x + room * (horizontalBend - direction[0] * 0.065)) * SCREEN.width, SCREEN.width),
    y: inBounds((y + room * (verticalBend - direction[1] * 0.05)) * SCREEN.height, SCREEN.height),
  };
}

/** Separate nearby centers on a phone-sized portrait canvas while keeping the authored route in place. */
function spread(points) {
  for (let pass = 0; pass < 24; pass += 1) {
    for (let first = 0; first < points.length; first += 1) {
      const point = points[first];
      for (let second = first + 1; second < points.length; second += 1) {
        const other = points[second];
        const dx = other.x - point.x;
        const dy = other.y - point.y;
        const distance = Math.hypot(dx, dy);
        if (distance === 0) throw new Error("Two Story board spaces share a center");
        if (distance >= SCREEN.spacing) continue;
        const shift = (SCREEN.spacing - distance) / (distance * 2);
        point.x = inBounds(point.x - dx * shift, SCREEN.width);
        point.y = inBounds(point.y - dy * shift, SCREEN.height);
        other.x = inBounds(other.x + dx * shift, SCREEN.width);
        other.y = inBounds(other.y + dy * shift, SCREEN.height);
      }
    }
  }
}

export function boardLayout(board, chapter, design) {
  const direction = DIRECTIONS[design.layout];
  const phase = seedFromText(chapter) / 2 ** 32 * 2 * Math.PI;
  const positions = board.tiles.map((tile) => positionTile(tile, direction, phase));
  spread(positions);
  const tiles = board.tiles.map((tile, index) => ({
    ...tile,
    x: percent(positions[index].x, SCREEN.width),
    y: percent(positions[index].y, SCREEN.height),
  }));
  return { ...board, tiles };
}
