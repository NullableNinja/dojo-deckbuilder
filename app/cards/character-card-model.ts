// The facts a character (fighter) card face reads (docs/card-faces-plan.md, "Character cards"): the Character frame,
// the stats each with its word, the tagline, the ability as a one-line summary and in full, the stamps the caller
// adds (a rank, "STORY LOAN") and what a screen reader hears. It reads either printing's fighter data generically:
// a Second Printing fighter's `rail`, else a First Printing fighter's `stats` object, in the data's own order, so a
// stat the data adds later (a Tempo study, say) shows up with its own word and no code change. Never keyed on a
// fighter's ID or name. Pure.
import { FRAMES, type CardFrame } from "./card-frame.ts";
import { fighterPowers, type FighterPower } from "../mat/fighter-abilities.ts";

type CharacterStatData = { label: string; value: string | number; role?: string };
export type CharacterCardData = {
  catalogId: string; id?: string; name: string; cardType?: string; designType?: string; edition?: string;
  stats?: Record<string, unknown> | null; rail?: CharacterStatData[] | null;
  rulesText?: string | null; flavorText?: string | null; image?: string | null;
  /** The series line, when the fighter is not a printing's card (a Fundamentals examiner). */
  series?: string;
};

/** One stat with its word: "25" "HP". `label` is the data's own label, for speech and the full card. */
type CharacterStat = { value: string; word: string; label: string };
type CharacterModel = {
  frame: CardFrame;
  typeWord: string;
  /** The first stat in the data (both printings lead with HP): the number the crest badge holds. */
  badge: CharacterStat | null;
  /** Every stat after the badge's, in data order. */
  stats: CharacterStat[];
  tagline: string | null;
  powers: FighterPower[];
  /** The ability in one line: the powers' names when the text names them, else the text itself (clamped by the face). */
  summary: string | null;
  series: string;
};

const shown = (value: unknown) => value !== null && value !== undefined && value !== "" && value !== "—";

/** A stat's printed word: the label's last word in capitals ("Starting HP" → "HP", "Speed" → "SPEED"). */
export const statWord = (label: string) => (label.trim().split(/\s+/).at(-1) ?? label).toUpperCase();

/** The stats in the data's order: a Second Printing rail, else a First Printing stats object. */
export function characterStats(card: Pick<CharacterCardData, "rail" | "stats">): CharacterStat[] {
  const entries: [string, unknown][] = card.rail?.length
    ? card.rail.map((cell) => [cell.label, cell.value])
    : Object.entries(card.stats ?? {});
  return entries.filter(([, value]) => shown(value)).map(([label, value]) => ({ value: String(value), word: statWord(label), label }));
}

function characterSummary(powers: readonly FighterPower[]): string | null {
  if (!powers.length) return null;
  if (powers.every((power) => power.name)) return powers.map((power) => power.name).join(" · ");
  return powers.map((power) => power.text).join(" ");
}

export function characterModel(card: CharacterCardData): CharacterModel {
  const [badge = null, ...stats] = characterStats(card);
  const powers = fighterPowers(card.rulesText);
  return {
    frame: FRAMES.fighter,
    typeWord: "FIGHTER",
    badge,
    stats,
    tagline: shown(card.flavorText) ? String(card.flavorText) : null,
    powers,
    summary: characterSummary(powers),
    series: (card.series ?? "Dojo Deckbuilder · Fighter").toUpperCase(),
  };
}

const sentenceCase = (word: string) => `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`;

/** "<Name>. Fighter, 25 HP, 2 ATK, 4 DEF, 3 Speed. Ability: … Story loan." */
export function characterSpeech(card: Pick<CharacterCardData, "name" | "rulesText">, model: CharacterModel, stamps: readonly string[] = []): string {
  const stat = (entry: CharacterStat) => `${entry.value} ${entry.word.length <= 3 ? entry.word : sentenceCase(entry.word)}`;
  const facts = ["Fighter", ...[model.badge, ...model.stats].filter(Boolean).map((entry) => stat(entry!))].join(", ");
  const ability = (card.rulesText ?? "").trim();
  return [`${card.name}.`, `${facts}.`, ability ? `Ability: ${ability}` : "", ...stamps.map((stamp) => `${sentenceCase(stamp)}.`)].filter(Boolean).join(" ");
}

/** A Fundamentals examiner (content/fundamentals.json) as a character card: HP first, then its stats; the bio is its tagline. */
export function examinerCharacter(examiner: { id: string; name: string; hp?: number; stats?: Record<string, string | number>; bio?: string }): CharacterCardData {
  return { catalogId: examiner.id, name: examiner.name, stats: { HP: examiner.hp ?? "—", ...examiner.stats }, flavorText: examiner.bio ?? null, rulesText: null, series: "Fundamentals · Examiner" };
}
