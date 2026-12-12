// The Ringside Commentary Desk: turns engine events into lines from two announcers, using the script in
// content/commentary.json. Pure: the same events always give the same lines (picked by event position), so a
// replay hears the same broadcast. Presentation only; nothing here decides a rule.
import script from "../../content/commentary.json" with { type: "json" };

export type Voice = "pbp" | "color";
type CommentaryKey = keyof typeof script.lines;
export type CommentaryLine = { id: string; voice: Voice; key: CommentaryKey; text: string };
export type Script = { lines: Record<string, Partial<Record<Voice, string[]>>> };
export const ANNOUNCERS = script.announcers;

type CommentaryEvent = { type: string; [key: string]: unknown };
export type Names = {
  /** A seat's fighter name. */
  fighter: (seat: unknown) => string;
  /** A card's printed name from its catalog ID. */
  card: (catalogId: unknown) => string;
  /** A seat's HP right now (after the batch), for "hanging on" calls. */
  hp: (seat: unknown) => number;
};

/** A small stable hash so neighbouring events do not always pick neighbouring lines. */
function mix(value: number) {
  let hash = (value + 0x9e3779b9) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 12), 0x297a2d39) >>> 0;
  return (hash ^ (hash >>> 15)) >>> 0;
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? "")).replace(/\s{2,}/g, " ").replace(/\s([.,!?:])/g, "$1").trim();
}

/** Big moments always get a colour line; ordinary ones only now and then. */
const ALWAYS_COLOR = new Set<CommentaryKey>(["knockout", "hit-big", "promotion", "combo", "victory", "boss", "reversal"]);

/**
 * Lines for a batch of fresh events. `firstIndex` is the position of the first event in the game's event log,
 * which keeps the choice of line stable. At most three lines per batch, most important first, so a computer
 * turn played in one step does not flood the desk.
 */
export function commentaryFor(events: CommentaryEvent[], firstIndex: number, names: Names, source: Script = script as Script): CommentaryLine[] {
  const candidates: { priority: number; line: CommentaryLine }[] = [];
  const say = (key: CommentaryKey, index: number, priority: number, values: Record<string, string | number>) => {
    const pool = source.lines[key];
    if (!pool?.pbp?.length) return;
    const seed = mix(index);
    candidates.push({ priority, line: { id: `${index}-pbp`, voice: "pbp", key, text: fill(pool.pbp[seed % pool.pbp.length], values) } });
    const colors = pool.color ?? [];
    if (colors.length && (ALWAYS_COLOR.has(key) || seed % 3 === 0)) candidates.push({ priority: priority - 0.5, line: { id: `${index}-color`, voice: "color", key, text: fill(colors[(seed >>> 8) % colors.length], values) } });
  };
  events.forEach((event, offset) => {
    const index = firstIndex + offset;
    switch (event.type) {
      case "honor": say("round", index, 1, { round: Number(event.round) || 1 }); break;
      case "attack": {
        const damage = Number(event.damage) || 0;
        const values = { attacker: names.fighter(event.attacker), defender: names.fighter(event.defender), card: names.card(event.card), damage, zone: typeof event.zone === "string" ? event.zone : "" };
        if (event.reversal && damage > 0) say("reversal", index, 6, values);
        else if (damage <= 0) say("block", index, 3, values);
        else say(damage >= 7 ? "hit-big" : "hit", index, damage >= 7 ? 6 : 4, values);
        const left = names.hp(event.defender);
        if (damage > 0 && left > 0 && left <= 3) say("close-call", index + 0.5, 5, { defender: values.defender, hp: left });
        break;
      }
      case "knockout": say("knockout", index, 9, { fighter: typeof event.character === "string" ? names.card(event.character) : names.fighter(event.player) }); break;
      case "promotion": say("promotion", index, 7, { fighter: names.fighter(event.player), belt: String(event.belt ?? "") }); break;
      case "combo-completed": say("combo", index, 7, { fighter: names.fighter(event.player), combo: names.card(event.combo) }); break;
      case "purchase": say("purchase", index, 2, { fighter: names.fighter(event.player), card: names.card(event.card) }); break;
      case "equipment-broke": say("broke", index, 4, { fighter: names.fighter(event.player), card: names.card(event.card) }); break;
      // A refill (discards shuffled back in) gets a call; the opening deal and a card's own shuffle stay in the fight log.
      case "shuffle": if (event.reason === "refill") say("shuffle", index, 1.5, { fighter: names.fighter(event.player), cards: Number(event.cards) || 0 }); break;
      case "scene-change": say("scene", index, 2, { location: typeof event.name === "string" ? event.name : names.card(event.location) }); break;
      case "training-stripe-spent": say("heal", index, 3, { fighter: names.fighter(event.player) }); break;
      case "boss-stage": say("boss", index, 8, { boss: names.card(event.profile) }); break;
      case "victory": say("victory", index, 10, { fighter: names.fighter(event.player) }); break;
      default: break;
    }
  });
  // Keep the three most important, then put them back in the order they happened.
  const kept = new Set([...candidates].sort((a, b) => b.priority - a.priority).slice(0, 3));
  return candidates.filter((candidate) => kept.has(candidate)).map((candidate) => candidate.line);
}
