// Fighter sprites: named poses let a fighter on the mat change with the fight (Paper-Fu
// standee style) instead of always showing one image. Presentation only.
//
// Files live in app/assets/fighters/<fighter-slug>/sprites/ (see app/assets/fighters/README.md). File names are matched loosely:
// "ready-stance.webp", "01 Ready Stance.png" and "sensei-ducktape_strike-high.png" all work, and a bare number
// ("07.png") is read as the pose's place in the list below.
//
// Missing poses never break anything: a pose falls back to the closest pose the fighter has, then to any sprite
// the fighter has, then to the fighter's current portrait. A fighter with no sprites looks exactly as before.
import { fighterIllustrationUrl, presentationSlug, type ArtCard } from "../cards/card-art";
import { ACTOR_POSES, EXAMINER_ACTORS } from "./examiner-actors";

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

// V2's numbered sprite sets use a different order and include these additional named poses.
const V2_POSES = [
  "guard-mid", "block-impact", "dodge", "attack-windup", "attack-recovery", "advance-lunge", "retreat",
  "counterattack", "knockdown", "get-up", "critical-strike", "critical-impact", "focus", "kata", "use-item",
  "signature-attack", "power-up", "recover-heal", "thinking", "status-affliction", "weakened", "entrance", "taunt",
  "talk", "talk-gesture", "point", "listen", "surprised", "laugh", "sad", "annoyed", "walk", "sit", "arms-crossed", "shrug",
] as const;
export type PoseId = (typeof POSES)[number]["id"] | (typeof V2_POSES)[number];
type SpriteSource = "sprite" | "stand-in" | "portrait";
export type ResolvedSprite = { url: string | undefined; source: SpriteSource; pose: PoseId | null };

/** The closest substitutes for a missing pose, best first. Everything ends at Ready Stance, then the portrait. */
const FALLBACK: Partial<Record<PoseId, PoseId[]>> = {
  "ready-stance": ["roster-portrait", "entrance"],
  "strike-high": ["strike-mid", "strike-low"],
  "strike-mid": ["strike-high", "strike-low"],
  "strike-low": ["strike-mid", "strike-high"],
  "guard-high": ["block-impact", "guard-low"],
  "guard-mid": ["block-impact", "guard-high", "guard-low"],
  "guard-low": ["block-impact", "guard-high"],
  "hit-reel": ["heavy-hit", "winded"],
  "heavy-hit": ["critical-impact", "hit-reel"],
  reversal: ["counterattack", "strike-mid", "strike-high"],
  "ko-flat": ["knockdown", "defeat", "heavy-hit", "hit-reel"],
  "yell-kiai": ["taunt", "ready-stance"],
  "kata-flow": ["kata", "focus-meditate", "ready-stance"],
  "focus-meditate": ["focus", "kata-flow"],
  "combo-flourish": ["signature-attack", "yell-kiai", "strike-high"],
  shopping: ["ready-stance"],
  "gearing-up": ["use-item", "shopping", "ready-stance"],
  winded: ["weakened", "hit-reel"],
  "status-afflicted": ["status-affliction", "winded", "hit-reel"],
  recovering: ["recover-heal", "get-up", "focus-meditate"],
  "tag-swap": ["entrance", "ready-stance"],
  "roster-portrait": ["unmasked-reveal", "victory"],
  "unmasked-reveal": ["victory", "roster-portrait"],
  victory: ["yell-kiai", "unmasked-reveal"],
  defeat: ["ko-flat", "winded"],
  "belt-up-bow": ["power-up", "victory", "roster-portrait"],
};

const POSE_IDS = POSES.map((pose) => pose.id) as PoseId[];
const V2_POSE_IDS: ReadonlySet<string> = new Set(V2_POSES);
const ALIASES: [PoseId, string[]][] = POSES.map((pose) => [pose.id, [pose.id, presentationSlug(pose.name.replace(/\./g, "")), ...presentationSlug(pose.name.replace(/\./g, "")).split("-or-")]]);

/** Which pose a file name means, or null when it cannot tell. Exported for tests. */
function poseFromFileName(fileName: string, fighterSlug = ""): PoseId | null {
  let base = presentationSlug(fileName.replace(/\.[a-z0-9]+$/i, "").replace(/\./g, ""));
  if (fighterSlug) base = base.split(fighterSlug).join("-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  base = base.replace(/(^|-)(sprite|sprites|pose|poses)(?=-|$)/g, "$1").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const number = base.match(/^(\d{1,2})(?:-|$)/);
  const words = base.replace(/^\d{1,2}(?:-|$)/, "");
  if (words) {
    if (V2_POSE_IDS.has(words)) return words as (typeof V2_POSES)[number];
    const exact = ALIASES.find(([, names]) => names.includes(words));
    if (exact) return exact[0];
    const partial = [...ALIASES].sort((a, b) => b[0].length - a[0].length).find(([, names]) => names.some((name) => words.startsWith(name) || words.includes(name)));
    return partial?.[0] ?? null;
  }
  const index = number ? Number(number[1]) : NaN;
  return index >= 1 && index <= POSE_IDS.length ? POSE_IDS[index - 1] : null;
}

// The roster's sprite packs, and those of fighters dropped in content/additions/fighters/<slug>/sprites/.
const spriteModules = import.meta.glob<string>(["../assets/fighters/*/sprites/*.{webp,png}", "../../content/additions/fighters/*/sprites/*.{webp,png}"], { eager: true, query: "?url", import: "default" });

type FighterSprites = { poses: Partial<Record<PoseId, string>>; unmatched: string[] };
const SPRITES: Record<string, FighterSprites> = {};
const V2_SPRITES: Record<string, Partial<Record<PoseId, string>>> = {};
const ROSTER_SLUGS: Record<string, string> = { "coupon-carl": "coupon-carl-black-belt-in-fine-print" };
for (const [path, url] of Object.entries(spriteModules)) {
  const [, fighter, file] = path.match(/\/fighters\/([^/]+)\/sprites\/([^/]+)$/) ?? [];
  if (!fighter || !file) continue;
  const slug = ROSTER_SLUGS[fighter] ?? fighter;
  const entry = SPRITES[slug] ??= { poses: {}, unmatched: [] };
  const pose = poseFromFileName(file, fighter);
  if (pose && /^\d{2}-.*\.png$/i.test(file)) (V2_SPRITES[slug] ??= {})[pose] = url;
  else if (pose && (!entry.poses[pose] || file.endsWith(".webp"))) entry.poses[pose] = url;
  else if (!pose) entry.unmatched.push(file);
}
for (const [slug, poses] of Object.entries(V2_SPRITES)) Object.assign(SPRITES[slug].poses, poses);
// The Fundamentals' examiners use the Forge actor packs as their sprites (app/mat/examiner-actors.ts).
const actorModules = import.meta.glob<string>("../assets/forge/actors-runtime/*/*.webp", { eager: true, query: "?url", import: "default" });
for (const [examinerSlug, actor] of EXAMINER_ACTORS) {
  const entry = SPRITES[examinerSlug] ??= { poses: {}, unmatched: [] };
  for (const [path, url] of Object.entries(actorModules)) {
    const [, folder, file] = path.match(/actors-runtime\/([^/]+)\/([^/]+)\.webp$/) ?? [];
    if (folder === actor && ACTOR_POSES[file]) entry.poses[ACTOR_POSES[file] as PoseId] = url;
  }
}

const slugOf = (card: ArtCard) => presentationSlug(card.name);

/** The drawn poses for a fighter (empty when none). */
function spritesFor(card: ArtCard | null | undefined): FighterSprites {
  return (card && SPRITES[slugOf(card)]) || { poses: {}, unmatched: [] };
}


/** The image for a fighter in a pose: the drawn pose, else its closest drawn substitute, else the portrait. */
export function resolveSprite(card: ArtCard, pose: PoseId): ResolvedSprite {
  const { poses } = spritesFor(card);
  const v2 = V2_SPRITES[slugOf(card)];
  if (v2?.[pose]) return { url: v2[pose], source: "sprite", pose };
  const v2Substitute = FALLBACK[pose]?.find((candidate) => v2?.[candidate]);
  if (v2Substitute) return { url: v2?.[v2Substitute], source: "stand-in", pose: v2Substitute };
  if (poses[pose]) return { url: poses[pose], source: "sprite", pose };
  const seen = new Set<PoseId>([pose]);
  const queue = [...(FALLBACK[pose] ?? [])];
  while (queue.length) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    if (poses[next]) return { url: poses[next], source: "stand-in", pose: next };
    queue.push(...(FALLBACK[next] ?? []));
  }
  const ready = poses["ready-stance"] ?? Object.values(poses)[0];
  if (ready) return { url: ready, source: "stand-in", pose: poses["ready-stance"] ? "ready-stance" : (Object.keys(poses)[0] as PoseId) };
  return { url: fighterIllustrationUrl(card), source: "portrait", pose: null };
}


/** What just happened to one fighter, as the mat sees it. */
export type PoseMoment = {
  vfx?: "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
  zone?: string | null;
  damage?: number;
  reversal?: boolean;
  events?: { type: string; [key: string]: unknown }[];
  gained?: { hp: number; focus: number; equipment: number; statuses: number; kata: number; items?: number };
};

/** A short-lived pose for a moment, or null when the moment has no pose of its own. */
export function poseForMoment(seatId: number, moment: PoseMoment): PoseId | null {
  const zone = moment.zone ?? "";
  if (moment.vfx === "ko") return "ko-flat";
  if (moment.vfx === "promotion") return "belt-up-bow";
  if (moment.vfx === "attack") return moment.reversal ? "reversal" : zone === "High" ? "strike-high" : zone === "Low" ? "strike-low" : "strike-mid";
  if (moment.vfx === "hit") return (moment.damage ?? 0) >= 7 ? "heavy-hit" : "hit-reel";
  if (moment.vfx === "block") return zone === "Low" ? "guard-low" : zone === "Mid" ? "guard-mid" : "guard-high";
  const mine = (moment.events ?? []).filter((event) => event.player === seatId);
  if (mine.some((event) => event.type === "combo-completed")) return "combo-flourish";
  if (mine.some((event) => event.type === "tag")) return "tag-swap";
  const gained = moment.gained;
  if (gained && gained.hp > 0) return "recovering";
  if (gained && gained.statuses > 0) return "status-afflicted";
  if (gained && gained.equipment > 0) return "gearing-up";
  if (gained && (gained.items ?? 0) > 0) return "use-item";
  if (mine.some((event) => event.type === "purchase")) return "shopping";
  if ((gained && gained.kata > 0) || mine.some((event) => event.type === "defense-practice")) return "kata-flow";
  if (gained && gained.focus > 0) return "focus-meditate";
  return null;
}

/** The resting pose between moments. `drawn` says whether the fighter's sheet has a pose (Thinking is optional). */
export function restingPose(seat: { hp: number; maxHp: number; id: number }, game: { winner: number | null; activePlayer: number; phase: string }, drawn: (pose: PoseId) => boolean = () => false): PoseId {
  if (game.winner !== null) return game.winner === seat.id ? "victory" : "defeat";
  if (seat.hp <= Math.max(1, Math.floor(seat.maxHp * 0.25))) return "winded";
  if (game.activePlayer === seat.id && game.phase === "Yell") return "yell-kiai";
  if (game.activePlayer === seat.id && game.phase === "Ascend" && drawn("thinking")) return "thinking";
  return "ready-stance";
}


/** Whether a fighter's own sheet has this pose drawn (not a stand-in or the portrait). */
export const hasPoseDrawn = (card: ArtCard | null | undefined, pose: PoseId) => Boolean(card) && resolveSprite(card as ArtCard, pose).source === "sprite";
