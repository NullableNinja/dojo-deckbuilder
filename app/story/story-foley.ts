// Paper Foley on the Story board (framework M4, SM2-175, SM2-176): which office prop each thing a chapter run logs
// sounds like, timed to the animation (the throw rattles as the dice tumble, a pencil tick on each hop, the stamp as the
// space is revealed). Pure so it is tested without audio; the site's sound setting decides whether anything plays
// (app/ui/paper-foley.ts). A landing also asks for a short guarded haptic: never the only feedback, never under reduced motion.
import { haptic } from "../ui/haptics.ts";
import type { FoleyCue, FoleySound } from "../mat/foley-cues";

type Entry = { kind: string; [key: string]: unknown };
/** When the throw ends, each hop lands and the space is revealed (ms after the tap; all zero under reduced motion). */
export type CueTiming = { tumble: number; hops: number[]; reveal: number };

/** What each logged moment sounds like, and how loud; entries not listed are silent. */
const SOUNDS: Record<string, { sound: FoleySound; intensity: number }> = {
  levelUp: { sound: "chime", intensity: 1 }, boutQueued: { sound: "bell", intensity: 1 }, mutation: { sound: "stapler", intensity: 0.8 },
  deskItem: { sound: "tape", intensity: 1 }, card: { sound: "card", intensity: 0.8 }, objective: { sound: "fanfare", intensity: 0.6 },
  pass: { sound: "tear", intensity: 0.4 }, iouDue: { sound: "register", intensity: 0.8 }, gamble: { sound: "shuffle", intensity: 1 },
  spareUniform: { sound: "slide", intensity: 1 }, carbonLost: { sound: "crumple", intensity: 0.8 }, door: { sound: "slide", intensity: 0.6 },
  objectiveDone: { sound: "fanfare", intensity: 0.6 }, objectivePickup: { sound: "tape", intensity: 0.6 }, objectiveFailed: { sound: "crumple", intensity: 0.6 },
};

/**
 * The cues for one action's log. The throw rattles at once; hops tick in time with the peg; the landing stamps at the
 * reveal, with everything the landing set off (a bell for a bout, a chime for a level-up, the register for Receipts)
 * just after it. A chapter's end plays the victory or defeat jingle.
 */
export function sagaCuesFor(log: Entry[], timing: CueTiming): FoleyCue[] {
  const cues: FoleyCue[] = [];
  let hop = 0;
  let after = timing.reveal;
  const later = (sound: FoleySound, intensity: number, gap = 120) => { cues.push({ sound, delay: after, intensity }); after += gap; };
  for (const entry of log) {
    if (entry.kind === "throw") { cues.push({ sound: "shuffle", delay: 0, intensity: 0.9 }); continue; }
    if (entry.kind === "hop") { cues.push({ sound: "tick", delay: timing.hops[hop] ?? timing.tumble, intensity: 0.35 }); hop += 1; continue; }
    if (entry.kind === "land" || entry.kind === "halt") { cues.push({ sound: "stamp", delay: timing.reveal, intensity: 0.8 }); after = timing.reveal + 140; continue; }
    if (entry.kind === "receipts" && Number(entry.amount) > 0) { later("register", 0.7); continue; }
    if (entry.kind === "chapterEnd") { later(entry.won ? "victory" : "defeat", 1, 0); continue; }
    if (entry.kind === "deskItem" && entry.action !== "add") continue;
    if (entry.kind === "card" && entry.action !== "add") continue;
    const sound = SOUNDS[entry.kind];
    if (sound) later(sound.sound, sound.intensity);
  }
  return cues;
}

/** Whether the log stamps a space (the moment a guarded haptic marks). */
export const stampsSpace = (log: Entry[]) => log.some((entry) => entry.kind === "land" || entry.kind === "halt");

/** A short guarded haptic: skipped under reduced motion, where unsupported, or when the browser refuses it. */
export function sagaHaptic(still: boolean, pattern: number | number[] = 10) {
  if (!still) haptic(pattern);
}
