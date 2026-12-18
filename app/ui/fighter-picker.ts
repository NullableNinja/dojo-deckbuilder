// The rules behind the shared fighter picker (app/ui/fighter-picker-chip.tsx), kept free of React so they can be
// tested on their own: which fighters a search shows, where a key moves the focus in the portrait grid, and which
// fighter typing a name's first letters lands on.

/**
 * One fighter as the picker shows it: a portrait, the full name on its tile, an optional short name for the chip
 * ("Coupon Carl" for "Coupon Carl, Black Belt in Fine Print") and an optional note ("Recommended · DEF 3").
 */
export type PickerFighter = { id: string; name: string; short?: string; art?: string; note?: string };

/** The fighters whose name contains the search, in the order given; an empty search shows them all. */
export function fightersMatching(fighters: readonly PickerFighter[], search: string): PickerFighter[] {
  const wanted = search.trim().toLocaleLowerCase();
  return wanted ? fighters.filter((fighter) => fighter.name.toLocaleLowerCase().includes(wanted)) : [...fighters];
}

/**
 * The option a key moves to in a grid of `columns` portraits read left to right: Left and Right step one option and
 * wrap, Up and Down move a whole row and stop at the edges, Home and End jump to the ends. Undefined for any other
 * key, so the key keeps its usual job.
 */
export function optionAfterKey(ids: readonly string[], current: string, key: string, columns = 1): string | undefined {
  if (!ids.length) return undefined;
  if (key === "Home") return ids[0];
  if (key === "End") return ids[ids.length - 1];
  const at = ids.indexOf(current);
  const row = Math.max(1, columns);
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : key === "ArrowDown" ? row : key === "ArrowUp" ? -row : 0;
  if (!step) return undefined;
  if (at < 0) return ids[0];
  if (Math.abs(step) === 1) return ids[(at + step + ids.length) % ids.length];
  return ids[at + step] ?? current;
}

/**
 * Type-ahead: the first fighter after the current one whose name starts with what was typed (wrapping round), else
 * undefined. A repeated single letter cycles through the fighters starting with it.
 */
export function fighterByPrefix(fighters: readonly PickerFighter[], current: string, typed: string): string | undefined {
  const wanted = typed.toLocaleLowerCase();
  if (!wanted.trim()) return undefined;
  const at = fighters.findIndex((fighter) => fighter.id === current);
  const ordered = [...fighters.slice(at + 1), ...fighters.slice(0, at + 1)];
  const cycling = [...wanted].every((letter) => letter === wanted[0]);
  return (ordered.find((fighter) => fighter.name.toLocaleLowerCase().startsWith(wanted))
    ?? (cycling ? ordered.find((fighter) => fighter.name.toLocaleLowerCase().startsWith(wanted[0])) : undefined))?.id;
}

/** How many fighters a search shows, as the sheet's live region says it. */
export const matchWords = (count: number) => count ? `${count} ${count === 1 ? "fighter" : "fighters"} shown.` : "No fighters match that search.";

/** The first letter of the fighter's name, shown on the portrait tile while a fighter has no portrait yet. */
export const portraitInitial = (name: string) => name.trim().charAt(0).toLocaleUpperCase() || "?";
