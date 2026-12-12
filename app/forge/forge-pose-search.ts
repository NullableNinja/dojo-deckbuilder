// The Card Forge's pose sheet, as pure rules (Node tests them): which poses a search and a family chip show, and where
// the arrow keys move in the thumbnail grid. A pose's family and words are data in the actor manifest
// (app/assets/forge/actors-runtime/manifest.json, from app/assets/forge/pose-families.json); nothing here reads meaning
// from a pose's name.

export type PoseFamily = { id: string; label: string };
export type PoseEntry = { id: string; name: string; family: string; words: string[] };
/** "all", or a family id. */
export type FamilyFilter = string;
export const ALL_FAMILIES: FamilyFilter = "all";

const normalise = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Everything a search may match on one pose: its name, its family's label and its words. */
function haystack(pose: PoseEntry, families: PoseFamily[]) {
  const family = families.find((entry) => entry.id === pose.family)?.label ?? "";
  return normalise([pose.name, family, ...pose.words].join(" "));
}

/**
 * The poses a search shows, in their given order. Every word of the query must start a word somewhere in the pose's
 * name, family label or words ("kick" finds "Low sweep kick" and, by family, "Heel-drop chamber"; "pal" finds
 * "Two-palm push"). An empty query shows the whole family.
 */
export function posesMatching<T extends PoseEntry>(poses: T[], families: PoseFamily[], query: string, family: FamilyFilter = ALL_FAMILIES): T[] {
  const terms = normalise(query).split(" ").filter(Boolean);
  return poses.filter((pose) => {
    if (family !== ALL_FAMILIES && pose.family !== family) return false;
    if (!terms.length) return true;
    const words = haystack(pose, families).split(" ");
    return terms.every((term) => words.some((word) => word.startsWith(term)));
  });
}

/** The families a cast member's poses use, in the manifest's order: the chips its sheet offers. */
export const familiesOf = (poses: PoseEntry[], families: PoseFamily[]) => families.filter((family) => poses.some((pose) => pose.family === family.id));

/**
 * Where a key moves the focus in a grid of `count` cells, `columns` across: arrows by one cell or one row, Home and End
 * to the ends. Null for any other key. Movement stops at the edges (no wrapping), as a grid's arrow keys do.
 */
export function gridStep(index: number, key: string, count: number, columns: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  const across = Math.max(1, columns);
  const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, ArrowDown: index + across, ArrowUp: index - across, Home: 0, End: last };
  if (!(key in moves)) return null;
  const next = moves[key];
  if (next < 0 || next > last) return index;
  return next;
}
