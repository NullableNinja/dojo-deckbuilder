// Fighter pose IDs and how a sprite file name maps to one. Pure (no images), so it is tested in Node and shared by the
// loader (app/mat/fighter-sprites.ts), the pose map (app/mat/pose-map.ts) and the checks. Presentation only.
import { presentationSlug } from "./slug.ts";

/** The 25 named poses the mat first asked for, with when each shows. */
export const POSES = [
  { id: "ready-stance", name: "Ready Stance", group: "Fight", when: "Idle on the mat" },
  { id: "strike-high", name: "Strike High", group: "Fight", when: "Attacking the High zone" },
  { id: "strike-mid", name: "Strike Mid", group: "Fight", when: "Attacking the Mid zone" },
  { id: "strike-low", name: "Strike Low", group: "Fight", when: "Attacking the Low zone" },
  { id: "guard-high", name: "Guard High", group: "Fight", when: "Blocking High (and Mid)" },
  { id: "guard-low", name: "Guard Low", group: "Fight", when: "Blocking Low" },
  { id: "hit-reel", name: "Hit Reel", group: "Fight", when: "Taking damage" },
  { id: "heavy-hit", name: "Heavy Hit", group: "Fight", when: "Taking 7+ damage" },
  { id: "reversal", name: "Reversal", group: "Fight", when: "Landing a Reversal" },
  { id: "ko-flat", name: "K.O. Flat", group: "Fight", when: "Knocked out" },
  { id: "yell-kiai", name: "Yell / Kiai", group: "Turn", when: "Your Yell phase" },
  { id: "kata-flow", name: "Kata Flow", group: "Turn", when: "Playing a Kata or practising" },
  { id: "focus-meditate", name: "Focus Meditate", group: "Turn", when: "Gaining Focus" },
  { id: "combo-flourish", name: "Combo Flourish", group: "Turn", when: "A Combo triggers" },
  { id: "shopping", name: "Shopping / Haggle", group: "Turn", when: "Buying from the Market" },
  { id: "gearing-up", name: "Gearing Up", group: "Turn", when: "Equipping Equipment" },
  { id: "winded", name: "Winded", group: "State", when: "Low HP (idle)" },
  { id: "status-afflicted", name: "Status Afflicted", group: "State", when: "A status effect lands" },
  { id: "recovering", name: "Recovering", group: "State", when: "Healing" },
  { id: "tag-swap", name: "Tag Out / Tag In", group: "State", when: "Tag Team swap" },
  { id: "roster-portrait", name: "Roster Portrait", group: "Out of fight", when: "Fighter select and Library" },
  { id: "unmasked-reveal", name: "Unmasked Reveal", group: "Out of fight", when: "Unlock ceremony" },
  { id: "victory", name: "Victory", group: "Out of fight", when: "Winning" },
  { id: "defeat", name: "Defeat / Dejected", group: "Out of fight", when: "Losing" },
  { id: "belt-up-bow", name: "Belt Up Bow", group: "Out of fight", when: "Belt promotion" },
] as const;

/**
 * The 32-pose contract every drawn pack follows, in its numbered order (01-ready-stance … 32-defeat;
 * docs/story-mode-asset-requests.md §8.4). A file named by a bare number ("07.webp") means this order.
 */
export const PACK_ORDER = [
  "ready-stance", "strike-high", "strike-mid", "strike-low", "guard-high", "guard-mid", "guard-low", "block-impact",
  "hit-reel", "dodge", "attack-windup", "attack-recovery", "advance-lunge", "retreat", "counterattack", "knockdown",
  "get-up", "critical-strike", "critical-impact", "focus", "kata", "use-item", "signature-attack", "power-up",
  "recover-heal", "thinking", "status-affliction", "weakened", "entrance", "taunt", "victory", "defeat",
] as const;

/** Steve's 12 dialogue poses (33-44), the Story stage's talking set; other fighters reach them through fallbacks. */
export const DIALOGUE_POSES = ["talk", "talk-gesture", "point", "listen", "surprised", "laugh", "sad", "annoyed", "walk", "sit", "arms-crossed", "shrug"] as const;

export type PoseId = (typeof POSES)[number]["id"] | (typeof PACK_ORDER)[number] | (typeof DIALOGUE_POSES)[number];

/** Every pose ID the game knows. */
export const ALL_POSE_IDS: ReadonlySet<string> = new Set<string>([...POSES.map((pose) => pose.id), ...PACK_ORDER, ...DIALOGUE_POSES]);
const PACK_POSE_IDS: ReadonlySet<string> = new Set<string>([...PACK_ORDER, ...DIALOGUE_POSES]);
const ALIASES: [PoseId, string[]][] = POSES.map((pose) => [pose.id, [pose.id, presentationSlug(pose.name.replace(/\./g, "")), ...presentationSlug(pose.name.replace(/\./g, "")).split("-or-")]]);

/** Which pose a file name means, or null when it cannot tell. Names win; a bare number is its place in PACK_ORDER. */
export function poseFromFileName(fileName: string, fighterSlug = ""): PoseId | null {
  let base = presentationSlug(fileName.replace(/\.[a-z0-9]+$/i, "").replace(/\./g, ""));
  if (fighterSlug) base = base.split(fighterSlug).join("-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  base = base.replace(/(^|-)(sprite|sprites|pose|poses)(?=-|$)/g, "$1").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const number = base.match(/^(\d{1,2})(?:-|$)/);
  const words = base.replace(/^\d{1,2}(?:-|$)/, "");
  if (words) {
    if (PACK_POSE_IDS.has(words)) return words as PoseId;
    const exact = ALIASES.find(([, names]) => names.includes(words));
    if (exact) return exact[0];
    const partial = [...ALIASES].sort((a, b) => b[0].length - a[0].length).find(([, names]) => names.some((name) => words.startsWith(name) || words.includes(name)));
    return partial?.[0] ?? null;
  }
  const index = number ? Number(number[1]) : NaN;
  return index >= 1 && index <= PACK_ORDER.length ? PACK_ORDER[index - 1] : null;
}
