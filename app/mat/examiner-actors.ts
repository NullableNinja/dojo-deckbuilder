// The Fundamentals' examiners (content/fundamentals.json) are drawn with the Forge actor packs
// (app/assets/forge/actors-runtime/<actor>/). This maps each examiner's name, as a fighter slug, to its actor folder,
// and each actor pose to the mat's pose names, so the mat, the portraits and the face-off find their art.
import config from "../../content/fundamentals.json" with { type: "json" };

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** [fighter slug, actor folder] for every examiner. */
export const EXAMINER_ACTORS: [string, string][] = config.examiners.map((examiner) => [slug(examiner.name), examiner.actor]);

/** Actor pose file name -> the mat's pose (app/mat/fighter-sprites.ts). An actor need not have every pose: the mat falls back. */
export const ACTOR_POSES: Record<string, string> = {
  ready: "ready-stance", "punch-high": "strike-high", "punch-mid": "strike-mid", "kick-low": "strike-low",
  "block-high": "guard-high", "block-mid": "guard-mid", "block-low": "guard-low", "hit-mid": "hit-reel", "hit-high": "heavy-hit",
  "hit-low": "weakened", fallen: "ko-flat", focus: "focus-meditate", recover: "recovering", dodge: "dodge", uppercut: "reversal",
  "jump-kick": "signature-attack", lunge: "advance-lunge", "kick-front": "counterattack", "kick-side": "critical-strike", crouch: "thinking",
  // The Dummy is a target: it has no attacks, but it does bend and crumple.
  "bent-forward": "block-impact", "bent-back": "knockdown", crumpled: "critical-impact",
};
