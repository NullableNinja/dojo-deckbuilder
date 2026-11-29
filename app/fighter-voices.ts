// Fighter voices: taunts before a bout, a line after a win or a loss, and named rivalries with their own
// exchange (content/fighter-voices.json). Pure: the same seed picks the same lines. Presentation only.
import voices from "../content/fighter-voices.json" with { type: "json" };

export type VoiceKind = "taunt" | "win" | "lose";
type Voice = { name: string; taunt: string[]; win: string[]; lose: string[] };
export type Rivalry = { id: string; name: string; fighters: [string, string]; lines: [string, string] };

const FIGHTERS = voices.fighters as Record<string, Voice>;
const RIVALRIES = voices.rivalries as Rivalry[];

const pick = (lines: string[] | undefined, seed: number) => lines?.length ? lines[Math.abs(Math.floor(seed)) % lines.length] : null;

export function voiceLine(catalogId: string, kind: VoiceKind, seed: number): string | null {
  return pick(FIGHTERS[catalogId]?.[kind], seed);
}

/** The named rivalry between two fighters, in either order. */
export function rivalryFor(a: string, b: string): Rivalry | null {
  return RIVALRIES.find((rivalry) => (rivalry.fighters[0] === a && rivalry.fighters[1] === b) || (rivalry.fighters[0] === b && rivalry.fighters[1] === a)) ?? null;
}

/** What the two fighters say as they face off: their rivalry's exchange, or a taunt each. */
export function faceOff(left: string, right: string, seed: number): { rivalry: Rivalry | null; left: string | null; right: string | null } {
  const rivalry = rivalryFor(left, right);
  if (rivalry) {
    const leftFirst = rivalry.fighters[0] === left;
    return { rivalry, left: rivalry.lines[leftFirst ? 0 : 1], right: rivalry.lines[leftFirst ? 1 : 0] };
  }
  return { rivalry: null, left: voiceLine(left, "taunt", seed), right: voiceLine(right, "taunt", seed >>> 3) };
}

export const allVoices = () => FIGHTERS;
export const allRivalries = () => RIVALRIES;
