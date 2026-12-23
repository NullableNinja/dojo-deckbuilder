// The Auto battle styles (content/auto-styles.json) for the mat and the engine session: checked once at load, so a
// bad edit fails the build's tests instead of a match. Framework-free.
import data from "../../content/auto-styles.json" with { type: "json" };
import { autoStyle, styleLadderHabits, validateAutoStyles } from "../../engine/seat-control.mjs";

export type AutoStyle = { id: string; name: string; line: string; gauges: { attack: number; guard: number; focus: number }; habits: Record<string, unknown>; ladderHabits?: Record<string, unknown> };
type AutoStyles = { base: string; peeksAtHand: boolean; default: string; ladderHabits?: Record<string, unknown>; watchers?: Record<string, unknown>; styles: AutoStyle[] };
type PolicySpec = { level: string; habits?: Record<string, unknown>; peeksAtHand?: boolean };

export const AUTO_STYLES = data as unknown as AutoStyles;
const errors = validateAutoStyles(AUTO_STYLES);
if (errors.length) throw new Error(errors.join("; "));

/** The styles in the order the style sheet shows them. */
export const autoStyles = (): readonly AutoStyle[] => AUTO_STYLES.styles;
/** A style by id, or the default style for an id no longer on file (an older save). */
export const autoStyleById = (id: string | undefined): AutoStyle => (id && autoStyle(AUTO_STYLES, id)) || autoStyle(AUTO_STYLES, AUTO_STYLES.default)!;
/**
 * The habits a style plays by on the Corporate Ladder (engine/seat-control.mjs styleLadderHabits): its own, the file's
 * `ladderHabits`, then its own `ladderHabits`. A Ladder run keeps its HP and deck from bout to bout, so a style may buy
 * differently there, and the Ladder plays a bout whole on screen before its reel (data, never a style ID in code).
 */
export const ladderHabitsOf = (style: AutoStyle): Record<string, unknown> => styleLadderHabits(AUTO_STYLES, style);

/**
 * Your agent's judgement wherever a bout plays itself for you (plan §2.4): the styles' base level on a game plan's
 * habits, as blind to the opponent's hand as the mat's Auto styles. Never a peek.
 */
const agentSpec = (habits: Record<string, unknown> = {}): PolicySpec => ({ level: AUTO_STYLES.base, habits, peeksAtHand: AUTO_STYLES.peeksAtHand });

const isSpec = (value: unknown): value is PolicySpec => Boolean(value) && typeof value === "object" && typeof (value as PolicySpec).level === "string";
/**
 * Who plays a mode's self-playing bouts for you: the mode's own watcher when content/auto-styles.json `watchers` still
 * lists one (data, so moving a mode onto your agent is deleting its entry), else your agent on `habits`.
 */
export function watcherSpec(mode: string, habits: Record<string, unknown> = {}): PolicySpec {
  const own = AUTO_STYLES.watchers?.[mode];
  return isSpec(own) ? own : agentSpec(habits);
}
