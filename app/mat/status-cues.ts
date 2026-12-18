// Status moments on the mat (docs/status-effects-display.md): what the centre cue says and how a status landing looks,
// read from the engine's `arena-effect` events. Whether a status helps or hurts its fighter comes from the status data
// (content/experimental/status-effects.json `buff`, the mat vocabulary every printing's statuses map to in the engine),
// never from a status's name or ID: a status that helps lands with the boost cue on whoever gains it, one that hurts
// with the debuff cue, on either side of the table. Presentation only; nothing here decides a rule.
import effectsJson from "../../content/experimental/status-effects.json" with { type: "json" };

type Polarity = "positive" | "negative";
export type Side = "human" | "computer";
type StatusCue = { cue: string; accent: string; rank: number; polarity: Polarity | null; lands: boolean };
/** A status landing on one fighter, for selecting the central cue. */
export type StatusMoment = { side: Side; polarity: Polarity; effect: string };
type ArenaEvent = { type: string; [key: string]: unknown };

type EffectRule = { id: string; name: string; buff?: boolean };
const RULES = (effectsJson as { effects: EffectRule[] }).effects;
const BY_ID = new Map(RULES.map((rule) => [rule.id, rule]));

/** Every status the mat knows how to show (its mat ID). */
export const MAT_STATUS_IDS: readonly string[] = RULES.map((rule) => rule.id);

/** Whether a status helps (positive) or hurts (negative) the fighter wearing it; null for an ID the mat does not know. */
export function statusPolarity(effect: string): Polarity | null {
  const rule = BY_ID.get(effect);
  return rule ? (rule.buff ? "positive" : "negative") : null;
}

/** The word for each status landing. A status without one says its own name. */
const LAND_WORD: Record<string, string> = { burn: "FWOOSH!", poison: "SPLORT!", freeze: "SEALED!", stapled: "KA-CHUNK!", redtape: "ZZZIP!", denied: "DENIED!", papercut: "SHHK!", wetfloor: "SPLOOSH!", barrier: "SNAP!", shock: "ZZZT!", haste: "RUSH!", brittle: "CRUMPLE!" };

/** The cue for one status event, or null for an event the mat does not announce. */
function statusCueFor(event: ArenaEvent): StatusCue | null {
  const effect = String(event.effect ?? ""); const amount = Number(event.amount ?? 0);
  const polarity = statusPolarity(effect);
  switch (event.kind) {
    case "applied": case "stacked": return { cue: LAND_WORD[effect] ?? `${String(event.effectName ?? effect).toUpperCase()}!`, accent: effect, rank: 8, polarity, lands: true };
    case "tear": return { cue: "RIIIP!", accent: "freeze", rank: 9, polarity: null, lands: false };
    case "tick": return { cue: effect === "burn" ? `SIZZLE −${amount}` : `DRIP −${amount}`, accent: effect, rank: 7, polarity: null, lands: false };
    case "jolt": return { cue: `ZZZT! −${amount}`, accent: "shock", rank: 8, polarity: null, lands: false };
    case "denied": return { cue: "VOID!", accent: "denied", rank: 8, polarity: null, lands: false };
    case "cut": return { cue: `SHHK! −${amount}`, accent: "papercut", rank: 6, polarity: null, lands: false };
    case "crease": return { cue: `CRINKLE +${amount}`, accent: "brittle", rank: 5, polarity: null, lands: false };
    case "absorbed": return { cue: `FILED! −${amount}`, accent: "barrier", rank: 6, polarity: null, lands: false };
    case "prevented": return { cue: `SAVED! −${amount}`, accent: "barrier", rank: 6, polarity: null, lands: false };
    case "reimburse": return { cue: `KA-CHING! +${amount}`, accent: "reimburse", rank: 6, polarity: null, lands: false };
    case "zone-locked": return { cue: "PINNED!", accent: "stapled", rank: 4, polarity: null, lands: false };
    case "rush-draw": return { cue: "+1 CARD", accent: "haste", rank: 3, polarity: null, lands: false };
    case "resisted": return { cue: "RESISTED", accent: "stapled", rank: 3, polarity: null, lands: false };
    case "ended": {
      const cue = effect === "denied" && event.reason === "denied" ? "FOCUS REDUCED" : `${event.effectName ?? BY_ID.get(effect)?.name ?? effect} cleared`;
      return { cue, accent: effect, rank: 1, polarity: null, lands: false };
    }
    default: return null;
  }
}

/** The status part of a mat moment: the strongest status event in a batch, as the cue and the fighter's own moment. */
export type StatusVfx = {
  cue: string; cueScale: number; accent: string; announcement: string;
  /** The cue's look: boost for a status that helps whoever gains it, debuff for one that hurts, summary for the rest. */
  tone: "boost" | "debuff" | "summary";
  /** The fighter a status landed on, with its polarity (null for ticks, tears and the like). */
  status: StatusMoment | null;
  /** Who the status event belongs to, and what kind of event it was (applied, tear, tick...). */
  side: Side;
  kind: string;
};

export function statusVfx(events: ArenaEvent[], side: (seat: unknown) => Side): StatusVfx | null {
  const cues = events.filter((event) => event.type === "arena-effect").map((event) => ({ event, cue: statusCueFor(event) })).filter((entry): entry is { event: ArenaEvent; cue: StatusCue } => Boolean(entry.cue));
  if (!cues.length) return null;
  const top = cues.reduce((best, entry) => (entry.cue.rank > best.cue.rank ? entry : best), cues[0]);
  const who = side(top.event.player);
  const { cue } = top;
  const tone = cue.lands && cue.polarity === "positive" ? "boost" : cue.lands && cue.polarity === "negative" ? "debuff" : "summary";
  const subject = who === "human" ? "You" : "The opponent";
  const name = String(top.event.effectName ?? BY_ID.get(cue.accent)?.name ?? cue.accent);
  const stacks = Number(top.event.stacks) > 1 ? ` ×${top.event.stacks}` : "";
  const announcement = cue.lands ? `${subject} ${who === "human" ? "gain" : "gains"} ${name}${stacks}.` : `${subject}: ${cue.cue.toLowerCase()}`;
  return {
    cue: cue.cue, cueScale: cue.rank >= 8 ? 1.35 : 1.1, accent: cue.accent, tone, side: who, kind: String(top.event.kind),
    announcement,
    status: cue.lands && cue.polarity ? { side: who, polarity: cue.polarity, effect: cue.accent } : null,
  };
}

/**
 * Whether a status that landed during an attack takes over the attack's moment: only a status that hurts the fighter
 * who was struck, or a tear. A status the striker or the defender gains for themselves (Rush Order on a block) leaves
 * the exchange's own hit or block look alone and plays on its fighter instead.
 */
export function statusTakesOverAttack(status: StatusVfx, defender: Side): boolean {
  if (status.kind === "tear") return true;
  return status.status?.polarity === "negative" && status.status.side === defender;
}
