// Fighter sprites: 25 named poses per fighter, so a fighter on the mat changes pose with the fight (Paper-Fu
// standee style) instead of always showing one image. Presentation only.
//
// Files live in app/assets/fighters/<fighter-slug>/sprites/ (see app/assets/fighters/README.md). File names are matched loosely:
// "ready-stance.webp", "01 Ready Stance.png" and "sensei-ducktape_strike-high.png" all work, and a bare number
// ("07.png") is read as the pose's place in the list below.
//
// Missing poses never break anything: a pose falls back to the closest pose the fighter has, then to any sprite
// the fighter has, then to the fighter's current portrait. A fighter with no sprites looks exactly as before.
import { fighterIllustrationUrl, presentationSlug, type ArtCard } from "./card-art";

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

export type PoseId = (typeof POSES)[number]["id"];
export type SpriteSource = "sprite" | "stand-in" | "portrait";
export type ResolvedSprite = { url: string | undefined; source: SpriteSource; pose: PoseId | null };

/** The closest substitutes for a missing pose, best first. Everything ends at Ready Stance, then the portrait. */
const FALLBACK: Record<PoseId, PoseId[]> = {
  "ready-stance": ["roster-portrait"],
  "strike-high": ["strike-mid", "strike-low"],
  "strike-mid": ["strike-high", "strike-low"],
  "strike-low": ["strike-mid", "strike-high"],
  "guard-high": ["guard-low"],
  "guard-low": ["guard-high"],
  "hit-reel": ["heavy-hit", "winded"],
  "heavy-hit": ["hit-reel"],
  reversal: ["strike-mid", "strike-high"],
  "ko-flat": ["defeat", "heavy-hit", "hit-reel"],
  "yell-kiai": ["ready-stance"],
  "kata-flow": ["focus-meditate", "ready-stance"],
  "focus-meditate": ["kata-flow"],
  "combo-flourish": ["yell-kiai", "strike-high"],
  shopping: ["ready-stance"],
  "gearing-up": ["shopping", "ready-stance"],
  winded: ["hit-reel"],
  "status-afflicted": ["winded", "hit-reel"],
  recovering: ["focus-meditate"],
  "tag-swap": ["ready-stance"],
  "roster-portrait": ["unmasked-reveal", "victory"],
  "unmasked-reveal": ["victory", "roster-portrait"],
  victory: ["yell-kiai", "unmasked-reveal"],
  defeat: ["ko-flat", "winded"],
  "belt-up-bow": ["victory", "roster-portrait"],
};

const POSE_IDS = POSES.map((pose) => pose.id) as PoseId[];
const ALIASES: [PoseId, string[]][] = POSES.map((pose) => [pose.id, [pose.id, presentationSlug(pose.name.replace(/\./g, "")), ...presentationSlug(pose.name.replace(/\./g, "")).split("-or-")]]);

/** Which pose a file name means, or null when it cannot tell. Exported for tests. */
export function poseFromFileName(fileName: string, fighterSlug = ""): PoseId | null {
  let base = presentationSlug(fileName.replace(/\.[a-z0-9]+$/i, "").replace(/\./g, ""));
  if (fighterSlug) base = base.split(fighterSlug).join("-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  base = base.replace(/(^|-)(sprite|sprites|pose|poses)(?=-|$)/g, "$1").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const number = base.match(/^(\d{1,2})(?:-|$)/);
  const words = base.replace(/^\d{1,2}(?:-|$)/, "");
  if (words) {
    const exact = ALIASES.find(([, names]) => names.includes(words));
    if (exact) return exact[0];
    const partial = [...ALIASES].sort((a, b) => b[0].length - a[0].length).find(([, names]) => names.some((name) => words.startsWith(name) || words.includes(name)));
    if (partial) return partial[0];
  }
  const index = number ? Number(number[1]) : NaN;
  return index >= 1 && index <= POSE_IDS.length ? POSE_IDS[index - 1] : null;
}

const spriteModules = import.meta.glob<string>("./assets/fighters/*/sprites/*.{webp,png}", { eager: true, query: "?url", import: "default" });

type FighterSprites = { poses: Partial<Record<PoseId, string>>; unmatched: string[] };
const SPRITES: Record<string, FighterSprites> = {};
for (const [path, url] of Object.entries(spriteModules)) {
  const [, fighter, file] = path.match(/\/fighters\/([^/]+)\/sprites\/([^/]+)$/) ?? [];
  if (!fighter || !file) continue;
  const entry = SPRITES[fighter] ??= { poses: {}, unmatched: [] };
  const pose = poseFromFileName(file, fighter);
  // A .webp wins over a .png of the same pose (smaller, same picture).
  if (pose && (!entry.poses[pose] || file.endsWith(".webp"))) entry.poses[pose] = url;
  else if (!pose) entry.unmatched.push(file);
}

const slugOf = (card: ArtCard) => presentationSlug(card.name);

/** The drawn poses for a fighter (empty when none). */
export function spritesFor(card: ArtCard | null | undefined): FighterSprites {
  return (card && SPRITES[slugOf(card)]) || { poses: {}, unmatched: [] };
}

export function hasSprites(card: ArtCard | null | undefined) {
  return Object.keys(spritesFor(card).poses).length > 0;
}

/** The image for a fighter in a pose: the drawn pose, else its closest drawn substitute, else the portrait. */
export function resolveSprite(card: ArtCard, pose: PoseId): ResolvedSprite {
  const { poses } = spritesFor(card);
  if (poses[pose]) return { url: poses[pose], source: "sprite", pose };
  const seen = new Set<PoseId>([pose]);
  const queue = [...FALLBACK[pose]];
  while (queue.length) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    if (poses[next]) return { url: poses[next], source: "stand-in", pose: next };
    queue.push(...FALLBACK[next]);
  }
  const ready = poses["ready-stance"] ?? Object.values(poses)[0];
  if (ready) return { url: ready, source: "stand-in", pose: poses["ready-stance"] ? "ready-stance" : (Object.keys(poses)[0] as PoseId) };
  return { url: fighterIllustrationUrl(card), source: "portrait", pose: null };
}

export const poseName = (pose: PoseId | null) => POSES.find((entry) => entry.id === pose)?.name ?? "Portrait";

/** What just happened to one fighter, as the mat sees it. */
export type PoseMoment = {
  vfx?: "attack" | "hit" | "block" | "ko" | "certified" | "promotion";
  zone?: string | null;
  damage?: number;
  reversal?: boolean;
  events?: { type: string; [key: string]: unknown }[];
  gained?: { hp: number; focus: number; equipment: number; statuses: number; kata: number };
};

/** A short-lived pose for a moment, or null when the moment has no pose of its own. */
export function poseForMoment(seatId: number, moment: PoseMoment): PoseId | null {
  const zone = moment.zone ?? "";
  if (moment.vfx === "ko") return "ko-flat";
  if (moment.vfx === "promotion") return "belt-up-bow";
  if (moment.vfx === "attack") return moment.reversal ? "reversal" : zone === "High" ? "strike-high" : zone === "Low" ? "strike-low" : "strike-mid";
  if (moment.vfx === "hit") return (moment.damage ?? 0) >= 7 ? "heavy-hit" : "hit-reel";
  if (moment.vfx === "block") return zone === "Low" ? "guard-low" : "guard-high";
  const mine = (moment.events ?? []).filter((event) => event.player === seatId);
  if (mine.some((event) => event.type === "combo-completed")) return "combo-flourish";
  if (mine.some((event) => event.type === "tag")) return "tag-swap";
  const gained = moment.gained;
  if (gained && gained.hp > 0) return "recovering";
  if (gained && gained.statuses > 0) return "status-afflicted";
  if (gained && gained.equipment > 0) return "gearing-up";
  if (mine.some((event) => event.type === "purchase")) return "shopping";
  if ((gained && gained.kata > 0) || mine.some((event) => event.type === "defense-practice")) return "kata-flow";
  if (gained && gained.focus > 0) return "focus-meditate";
  return null;
}

/** The resting pose between moments. */
export function restingPose(seat: { hp: number; maxHp: number; id: number }, game: { winner: number | null; activePlayer: number; phase: string }): PoseId {
  if (game.winner !== null) return game.winner === seat.id ? "victory" : "defeat";
  if (seat.hp <= Math.max(1, Math.floor(seat.maxHp * 0.25))) return "winded";
  if (game.activePlayer === seat.id && game.phase === "Yell") return "yell-kiai";
  return "ready-stance";
}
