// Character Sprite Standard v1.0. Order is the art brief, not a filename lookup.
// Stable names let older numbered and newer numbered files coexist without collisions.
export const POSES = [
  { number: 1, id: "ready-stance", name: "Ready Stance", group: "Core Combat", when: "Default combat idle", fallback: ["roster-portrait"] },
  { number: 2, id: "strike-high", name: "Strike High", group: "Core Combat", when: "High-zone Attack", fallback: ["strike-mid","strike-low"] },
  { number: 3, id: "strike-mid", name: "Strike Mid", group: "Core Combat", when: "Mid-zone Attack", fallback: ["strike-high","strike-low"] },
  { number: 4, id: "strike-low", name: "Strike Low", group: "Core Combat", when: "Low-zone Attack", fallback: ["strike-mid","strike-high"] },
  { number: 5, id: "guard-high", name: "Guard High", group: "Core Combat", when: "High-zone Defense", fallback: ["guard-mid","guard-low"] },
  { number: 6, id: "guard-mid", name: "Guard Mid", group: "Core Combat", when: "Mid-zone Defense", fallback: ["guard-high","guard-low"] },
  { number: 7, id: "guard-low", name: "Guard Low", group: "Core Combat", when: "Low-zone Defense", fallback: ["guard-mid","guard-high"] },
  { number: 8, id: "block-impact", name: "Block Impact", group: "Core Combat", when: "Successful block impact", fallback: ["guard-mid","guard-high"] },
  { number: 9, id: "hit-reel", name: "Hit Reel", group: "Core Combat", when: "Receiving standard damage", fallback: ["critical-impact","weakened"] },
  { number: 10, id: "dodge", name: "Dodge", group: "Core Combat", when: "Evading an Attack", fallback: ["retreat"] },
  { number: 11, id: "attack-windup", name: "Attack Windup", group: "Combat Animation", when: "Anticipation before an Attack", fallback: ["ready-stance"] },
  { number: 12, id: "attack-recovery", name: "Attack Recovery", group: "Combat Animation", when: "Follow-through after an Attack", fallback: ["strike-mid"] },
  { number: 13, id: "advance-lunge", name: "Advance / Lunge", group: "Combat Animation", when: "Aggressive forward movement", fallback: ["strike-mid"] },
  { number: 14, id: "retreat", name: "Retreat", group: "Combat Animation", when: "Defensive backward movement", fallback: ["guard-mid"] },
  { number: 15, id: "counterattack", name: "Counterattack", group: "Combat Animation", when: "Landing a Reversal", fallback: ["reversal","strike-mid"] },
  { number: 16, id: "knockdown", name: "Knockdown", group: "Combat Animation", when: "Temporarily knocked to the ground", fallback: ["critical-impact","hit-reel"] },
  { number: 17, id: "get-up", name: "Get Up", group: "Combat Animation", when: "Returning to combat", fallback: ["recover-heal"] },
  { number: 18, id: "critical-strike", name: "Critical Strike", group: "Combat Animation", when: "Delivering a particularly powerful hit", fallback: ["strike-mid"] },
  { number: 19, id: "critical-impact", name: "Critical Impact", group: "Combat Animation", when: "Receiving a particularly powerful hit", fallback: ["heavy-hit","hit-reel"] },
  { number: 20, id: "focus", name: "Focus", group: "Gameplay & Abilities", when: "Concentrating or gaining Focus", fallback: ["focus-meditate","kata"] },
  { number: 21, id: "kata", name: "Kata", group: "Gameplay & Abilities", when: "Playing a Kata or practicing", fallback: ["kata-flow","focus"] },
  { number: 22, id: "use-item", name: "Use Item", group: "Gameplay & Abilities", when: "Activating an item or Consumable", fallback: ["gearing-up"] },
  { number: 23, id: "signature-attack", name: "Signature Attack", group: "Gameplay & Abilities", when: "Executing a fighter’s signature technique", fallback: ["strike-mid"] },
  { number: 24, id: "power-up", name: "Power Up", group: "Gameplay & Abilities", when: "Receiving a buff or powering up", fallback: ["yell-kiai","focus"] },
  { number: 25, id: "recover-heal", name: "Recover / Heal", group: "Gameplay & Abilities", when: "Recovering HP or clearing a status", fallback: ["recovering","focus"] },
  { number: 26, id: "thinking", name: "Thinking", group: "Gameplay & Abilities", when: "Considering an action or selecting cards", fallback: ["focus"] },
  { number: 27, id: "status-affliction", name: "Status Affliction", group: "Status & Personality", when: "Reacting to a negative status", fallback: ["status-afflicted","weakened"] },
  { number: 28, id: "weakened", name: "Weakened", group: "Status & Personality", when: "Low-HP idle", fallback: ["winded","hit-reel"] },
  { number: 29, id: "entrance", name: "Entrance", group: "Status & Personality", when: "Entering the match", fallback: ["roster-portrait","ready-stance"] },
  { number: 30, id: "taunt", name: "Taunt", group: "Status & Personality", when: "Expressing the fighter’s personality", fallback: ["yell-kiai","ready-stance"] },
  { number: 31, id: "victory", name: "Victory", group: "Status & Personality", when: "Winning the match", fallback: ["yell-kiai","unmasked-reveal"] },
  { number: 32, id: "defeat", name: "Defeat", group: "Status & Personality", when: "Losing the match", fallback: ["ko-flat","weakened"] },
] as const;

// These older assets are optional; none is a new production slot. Keep them available
// for their original presentation events and as clearly labeled stand-ins.
const LEGACY_POSES = [
  { id: "heavy-hit", name: "Heavy Hit", fallback: ["critical-impact"] },
  { id: "reversal", name: "Reversal", fallback: ["counterattack"] },
  { id: "ko-flat", name: "K.O. Flat", fallback: ["defeat"] },
  { id: "yell-kiai", name: "Yell / Kiai", fallback: ["power-up"] },
  { id: "kata-flow", name: "Kata Flow", fallback: ["kata"] },
  { id: "focus-meditate", name: "Focus Meditate", fallback: ["focus"] },
  { id: "combo-flourish", name: "Combo Flourish", fallback: ["power-up"] },
  { id: "shopping", name: "Shopping / Haggle", fallback: ["thinking"] },
  { id: "gearing-up", name: "Gearing Up", fallback: ["use-item"] },
  { id: "winded", name: "Winded", fallback: ["weakened"] },
  { id: "status-afflicted", name: "Status Afflicted", fallback: ["status-affliction"] },
  { id: "recovering", name: "Recovering", fallback: ["recover-heal"] },
  { id: "tag-swap", name: "Tag Out / Tag In", fallback: ["entrance"] },
  { id: "roster-portrait", name: "Roster Portrait", fallback: ["entrance"] },
  { id: "unmasked-reveal", name: "Unmasked Reveal", fallback: ["entrance"] },
  { id: "belt-up-bow", name: "Belt Up Bow", fallback: ["victory"] },
] as const;

export type CanonicalPoseId = (typeof POSES)[number]["id"];
export type PoseId = CanonicalPoseId | (typeof LEGACY_POSES)[number]["id"];

const allPoses = [...POSES, ...LEGACY_POSES];
const poseById = new Map<PoseId, { name: string; fallback: readonly PoseId[] }>(allPoses.map((pose) => [pose.id, pose]));
const knownNames = new Map<string, PoseId>();

function slug(text: string) {
  return text.toLowerCase().replace(/\./g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

for (const { id, name } of allPoses) {
  knownNames.set(id, id);
  knownNames.set(slug(name), id);
}
knownNames.set("defeat-dejected", "defeat");
knownNames.set("advance", "advance-lunge");
knownNames.set("lunge", "advance-lunge");
knownNames.set("recover", "recover-heal");
knownNames.set("heal", "recover-heal");

export function poseFromFileName(fileName: string, fighterSlug = ""): PoseId | null {
  let name = slug(fileName.replace(/\.[a-z0-9]+$/i, ""));
  if (fighterSlug && name.startsWith(fighterSlug + "-")) name = name.slice(fighterSlug.length + 1);
  name = name.replace(/^(?:(?:\d{1,2}|sprites?|poses?)-)+/, "");
  // Never guess from a number or a partial word: 07 changed meaning in the new brief.
  return knownNames.get(name) ?? null;
}

const productionNumbers = new Map<PoseId, number>(POSES.map(({ id, number }) => [id, number]));

function filePriority(file: string, fighter: string, id: PoseId) {
  const name = slug(file.replace(/\.[a-z0-9]+$/i, ""));
  const stem = fighter && name.startsWith(fighter + "-") ? name.slice(fighter.length + 1) : name;
  const number = stem.match(/^(?:sprites?-|poses?-)?(\d{1,2})-/);
  const current = productionNumbers.get(id);
  const priority = !number || Number(number[1]) === current ? 2 : 0;
  return priority + (file.endsWith(".webp") ? 1 : 0);
}

export function indexSpriteFiles(files: readonly (readonly [string, string])[], fighter = "") {
  const poses: Partial<Record<PoseId, string>> = {};
  const priorities: Partial<Record<PoseId, number>> = {};
  const unmatched: string[] = [];
  for (const [file, url] of files) {
    const pose = poseFromFileName(file, fighter);
    if (!pose) {
      unmatched.push(file);
      continue;
    }
    const priority = filePriority(file, fighter, pose);
    if (priority > (priorities[pose] ?? -1)) {
      poses[pose] = url;
      priorities[pose] = priority;
    }
  }
  return { poses, unmatched };
}

export function poseName(pose: PoseId | null) {
  return pose ? poseById.get(pose)?.name ?? "Portrait" : "Portrait";
}

export function fallbackPose(poses: Partial<Record<PoseId, string>>, wanted: PoseId): PoseId | null {
  const seen = new Set<PoseId>();
  const queue: PoseId[] = [wanted];
  while (queue.length) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    if (poses[next]) return next;
    seen.add(next);
    queue.push(...(poseById.get(next)?.fallback ?? []));
  }
  if (poses["ready-stance"]) return "ready-stance";
  // Prefer a neutral image to a random combat pose on a partly drawn fighter.
  return poses["roster-portrait"] ? "roster-portrait" : null;
}

/** What just happened to one fighter, as the mat sees it. */
export type PoseMoment = {
  vfx?: "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
  zone?: string | null;
  damage?: number;
  reversal?: boolean;
  events?: { type: string; [key: string]: unknown }[];
  gained?: { hp: number; focus: number; equipment: number; statuses: number; kata: number; consumables?: number };
};

/** A short-lived pose for a moment, or null when the moment has no pose of its own. */
export function poseForMoment(seatId: number, moment: PoseMoment, hasArt: (pose: PoseId) => boolean = () => true): PoseId | null {
  const zone = moment.zone ?? "";
  if (moment.vfx === "ko") return "ko-flat";
  if (moment.vfx === "promotion") return "belt-up-bow";
  if (moment.vfx === "attack") return moment.reversal ? "counterattack" : (moment.damage ?? 0) >= 7 && hasArt("critical-strike") ? "critical-strike" : zone === "High" ? "strike-high" : zone === "Low" ? "strike-low" : "strike-mid";
  if (moment.vfx === "hit") return (moment.damage ?? 0) >= 7 ? "critical-impact" : "hit-reel";
  if (moment.vfx === "block") return zone === "Low" ? "guard-low" : zone === "Mid" ? "guard-mid" : "guard-high";
  const mine = (moment.events ?? []).filter((event) => event.player === seatId);
  if (mine.some((event) => event.type === "combo-completed")) return "combo-flourish";
  if (mine.some((event) => event.type === "tag")) return "tag-swap";
  const gained = moment.gained;
  if (gained && gained.hp > 0) return "recover-heal";
  if ((gained?.consumables ?? 0) > 0 || mine.some((event) => event.type === "reaction" && event.activated !== true)) return "use-item";
  if (gained && gained.statuses > 0) return "status-affliction";
  if (gained && gained.equipment > 0) return "gearing-up";
  if (mine.some((event) => event.type === "purchase")) return "shopping";
  if ((gained && gained.kata > 0) || mine.some((event) => event.type === "defense-practice")) return "kata";
  if (gained && gained.focus > 0) return "focus";
  return null;
}

/** The resting pose between moments. */
export function restingPose(seat: { hp: number; maxHp: number; id: number }, game: { winner: number | null; activePlayer: number; phase: string }): PoseId {
  if (game.winner !== null) return game.winner === seat.id ? "victory" : "defeat";
  if (seat.hp <= Math.max(1, Math.floor(seat.maxHp * 0.25))) return "weakened";
  if (game.activePlayer === seat.id && game.phase === "Yell") return "yell-kiai";
  return "ready-stance";
}
