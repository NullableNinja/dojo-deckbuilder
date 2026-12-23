// What a screen reader hears first for a tier-up perk (A11Y-D27): its name, plus its effect when the two fit in a
// dozen words. Everything else on the perk (its kind, the rest of its text, the odds change, its tags) is its
// description, read after a pause, so a radio's name never runs to a paragraph.

const MAX_NAME_WORDS = 12;

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** The effect's first sentence (up to its first full stop, or the whole text when it has none). */
const firstSentence = (text: string) => text.trim().match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text.trim();

/** The perk's accessible name: "Name: first sentence of the effect" within twelve words, else the name alone. */
export function perkName(label: string, text?: string | null): string {
  if (!text?.trim()) return label;
  const effect = firstSentence(text);
  return wordCount(label) + wordCount(effect) <= MAX_NAME_WORDS ? `${label}: ${effect}` : label;
}

/** The part of the effect the name did not say (the whole effect when the name is the label alone). */
export function perkRest(label: string, text?: string | null): string {
  if (!text?.trim()) return "";
  const named = perkName(label, text);
  return named === label ? text.trim() : text.trim().slice(firstSentence(text).length).trim();
}
