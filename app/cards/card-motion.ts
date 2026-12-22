// Presentation-only card motion: work out which cards changed zones between two renders.
// Pure and DOM-free so it can be unit tested; see docs/paper-fu-card-motion-plan.md.

type CardZone = "deck" | "hand" | "discard" | "playArea" | "destroyed" | "market" | "filing";
type CardMotionName = "fold-in" | "crumple" | "draw" | "restock" | "destroy" | "move";
export type ZoneSnapshot = Partial<Record<CardZone, readonly string[]>>;

/** One physical card copy: the id plus which copy it is (two Bad Habits are two cards). */
export type CardMotion = {
  cardId: string;
  copy: number;
  from: CardZone | null;
  to: CardZone | null;
  motion: CardMotionName;
};

const ZONES: CardZone[] = ["deck", "hand", "discard", "playArea", "destroyed", "market", "filing"];

const copiesByZone = (snapshot: ZoneSnapshot) => {
  const map = new Map<string, CardZone[]>();
  for (const zone of ZONES) {
    for (const id of snapshot[zone] ?? []) {
      const list = map.get(id) ?? [];
      list.push(zone);
      map.set(id, list);
    }
  }
  return map;
};

/** Pick the animation for a zone change. `null` means the card is not on screen on that side. */
export function motionFor(from: CardZone | null, to: CardZone | null): CardMotionName {
  if (to === "destroyed") return "destroy";
  if (to === "discard" && (from === "hand" || from === "playArea" || from === "filing")) return "crumple";
  // Anything arriving in hand (drawn, returned from discard or play) slides in like a draw.
  if (to === "hand") return "draw";
  if (to === "market") return "restock";
  if (to === "playArea" || to === "filing") return "fold-in";
  return "move";
}

/**
 * Whether two snapshots hold the same cards in the same order in every zone. When they do, nothing moved and no card sits
 * anywhere new, so the motion hook can skip both the diff and its layout read (app/cards/use-card-motion.ts).
 */
export function sameZones(previous: ZoneSnapshot, next: ZoneSnapshot): boolean {
  const zones = new Set([...Object.keys(previous), ...Object.keys(next)]) as Set<keyof ZoneSnapshot>;
  for (const zone of zones) {
    const before = previous[zone] ?? [], after = next[zone] ?? [];
    if (before.length !== after.length || before.some((id, index) => id !== after[index])) return false;
  }
  return true;
}

/**
 * Compare two snapshots and list every card copy whose zone changed.
 * Copies keep their zone when possible, so a hand of [A, A] that discards one A reports a
 * single crumple, not two moves. Zones not present in a snapshot are treated as empty.
 */
export function diffCardZones(previous: ZoneSnapshot, next: ZoneSnapshot): CardMotion[] {
  const before = copiesByZone(previous);
  const after = copiesByZone(next);
  const ids = new Set([...before.keys(), ...after.keys()]);
  const motions: CardMotion[] = [];

  for (const cardId of ids) {
    const left = [...(before.get(cardId) ?? [])];
    const right = [...(after.get(cardId) ?? [])];
    // Cancel out copies that stayed in the same zone.
    for (let i = left.length - 1; i >= 0; i -= 1) {
      const match = right.indexOf(left[i]);
      if (match !== -1) {
        left.splice(i, 1);
        right.splice(match, 1);
      }
    }
    // Pair remaining copies in zone order: each pair is one card that moved.
    const pairs = Math.max(left.length, right.length);
    for (let copy = 0; copy < pairs; copy += 1) {
      const from = left[copy] ?? null;
      const to = right[copy] ?? null;
      motions.push({ cardId, copy, from, to, motion: motionFor(from, to) });
    }
  }
  return motions;
}

/** Durations in ms, mirrored by the CSS keyframes in app/mat/mat.css (CARD MOTION PRIMITIVES). */
export const CARD_MOTION_DURATION: Record<CardMotionName, number> = {
  "fold-in": 420,
  crumple: 380,
  draw: 320,
  restock: 360,
  destroy: 450,
  move: 260,
};

/** A flight's ghost stays this much past its motion, so the card is seen landing. */
export const CARD_MOTION_TAIL_MS = 80;
/** The longest a card takes to land, tail included. */
export const CARD_MOTION_LONGEST_MS = Math.max(...Object.values(CARD_MOTION_DURATION)) + CARD_MOTION_TAIL_MS;

/** True when any reduced-motion signal is on: OS setting, site Settings, or the in-game Motion select. */
export function cardMotionDisabled(gameMotion?: string): boolean {
  if (gameMotion === "off" || gameMotion === "reduced") return true;
  if (typeof document !== "undefined" && document.documentElement.dataset.motion === "reduced") return true;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}
