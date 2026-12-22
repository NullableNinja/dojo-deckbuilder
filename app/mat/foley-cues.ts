// Paper Foley cues: which sound each engine event makes. Pure and framework-free so it can be tested
// without audio. The engine decides what happened; this only says what it sounds like.

export type FoleySound =
  | "stamp" | "tear" | "tear-heavy" | "knockout" | "bell" | "card" | "register" | "tape" | "fanfare"
  | "stapler" | "slide" | "chime" | "victory" | "defeat" | "whoosh" | "tick" | "crackle" | "laminator"
  | "bloop" | "zap" | "splash" | "crumple" | "buzzer" | "snap" | "rip" | "shuffle" | "riffle" | "slap";

/** `variant` picks one of a sound's takes (the slap has one per zone), so a run of hits does not repeat one sample. */
export type FoleyCue = { sound: FoleySound; delay: number; intensity: number; variant?: number };

/** A hit's slap take by the zone it lands in: High is crisp, Mid in between, Low a thud ("Every play lands"). */
const SLAP_TAKE: Record<string, number> = { High: 0, Mid: 1, Low: 2 };

type CueEvent = { type: string; [key: string]: unknown };

/** Status effects (the `arena-effect` vocabulary, engine/game.mjs) each have their own office prop. */
const ARENA_SOUNDS: Record<string, FoleySound> = {
  burn: "crackle", freeze: "laminator", poison: "bloop", shock: "zap", staple: "stapler", stapled: "stapler",
  redtape: "rip", denied: "buzzer", papercut: "rip", wetfloor: "splash", crumple: "crumple", brittle: "crumple",
  barrier: "snap", haste: "whoosh", reimburse: "register",
};

/**
 * The sounds for a batch of fresh engine events, in order, with small delays so a strike and its knockout
 * do not land on the same instant. `listener` is the seat whose victory or defeat the jingle is for.
 */
export function foleyCuesFor(events: CueEvent[], listener: number): FoleyCue[] {
  const cues: FoleyCue[] = [];
  let at = 0;
  const push = (sound: FoleySound, intensity = 1, gap = 90, variant?: number) => { cues.push({ sound, delay: at, intensity, ...(variant === undefined ? {} : { variant }) }); at += gap; };
  for (const event of events) {
    switch (event.type) {
      case "honor": push("bell", 1, 160); break;
      case "play-card": case "practice": case "defense-practice": push("card", 0.8, 70); break;
      case "bad-habit-focus": push("tick", 1, 60); break;
      case "purchase": push("register", 1, 140); break;
      case "activate-equipment": case "equipment-replaced": push("tape", 1, 120); break;
      case "tag": case "replacement": push("whoosh", 1, 120); break;
      case "attack": {
        const damage = Number(event.damage) || 0;
        if (event.reversal) push("whoosh", 1, 80);
        if (damage <= 0) push("stamp", 1, 160);
        else if (damage >= 7) push("tear-heavy", Math.min(1.5, 1 + (damage - 7) / 8), 200);
        else push("slap", 0.6 + damage / 10, 150, SLAP_TAKE[String(event.zone)] ?? 1);
        break;
      }
      case "knockout": push("knockout", 1, 420); break;
      case "promotion": push("fanfare", 1, 600); break;
      // The Personnel Track's powers: a Signature Move landing is a stapled flourish; Second Wind a soft chime.
      case "perk-landed": if (event.action === "signatureMove") push("stapler", 1.3, 220); break;
      case "perk": if (event.action === "heal") push("chime", 1, 200); else if (event.action === "surviveAtOne") push("bell", 1.2, 260); break;
      case "combo-completed": push("stapler", 1, 260); break;
      case "combo-learned": push("stamp", 0.7, 140); break;
      case "scene-change": push("slide", 1, 260); break;
      case "training-stripe-spent": case "recover-training-stripe": push("chime", 1, 200); break;
      case "boss-reveal": case "boss-stage": push("slide", 1.2, 260); break;
      case "boss-guard": push("snap", 1, 120); break;
      case "card-destroyed": push("crumple", 1, 160); break;
      // A deck shuffled mid-match (docs/deck-shuffle.md): a riffle, softer for someone else's deck. The opening deal is silent.
      case "shuffle": if (event.reason !== "setup") push("riffle", event.player === listener ? 1 : 0.55, 220); break;
      case "victory": push(event.player === listener ? "victory" : "defeat", 1, 0); break;
      case "arena-effect": {
        // Only the moments a status lands or bites make a sound; endings, resists and arming stay quiet.
        const kind = String(event.kind ?? "");
        if (kind === "torn") { push("rip", 1, 160); break; }
        if (["ended", "resisted", "armed"].includes(kind)) break;
        const sound = ARENA_SOUNDS[String(event.effect ?? "")];
        if (sound) push(sound, 1, 160);
        break;
      }
      default: break;
    }
  }
  // A long batch (a computer turn played in one step) keeps its rhythm but never runs past four seconds.
  const last = cues.at(-1)?.delay ?? 0;
  if (last > 4000) for (const cue of cues) cue.delay = Math.round(cue.delay * 4000 / last);
  return cues;
}

/** The haptic tick a landed play gives, in ms ("Every play lands"): short enough to read as a tap, not a buzz. */
export const IMPACT_TICK_MS = 10;

/** Whether a batch of fresh events holds a strike `seat` threw or took: the moment a play lands for that player. Never
 *  while Auto plays the seat (`auto`): nobody's thumb made the play, so nothing buzzes under it. */
export const landsOn = (events: CueEvent[], seat: number, { auto = false }: { auto?: boolean } = {}) =>
  !auto && events.some((event) => event.type === "attack" && (event.attacker === seat || event.defender === seat));
