// The rules behind the shared fighter picker (app/ui/fighter-picker-chip.tsx), kept free of React so they can be
// tested on their own: which fighters a search shows, and where an arrow key moves the focus in the listbox.

/** One fighter as the picker shows it: a portrait, a name and an optional short note ("Recommended · DEF 3"). */
export type PickerFighter = { id: string; name: string; art?: string; note?: string };

/** The fighters whose name contains the search, in the order given; an empty search shows them all. */
export function fightersMatching(fighters: readonly PickerFighter[], search: string): PickerFighter[] {
  const wanted = search.trim().toLocaleLowerCase();
  return wanted ? fighters.filter((fighter) => fighter.name.toLocaleLowerCase().includes(wanted)) : [...fighters];
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * The option a key moves to, as a listbox does: arrows step one option and wrap, Home and End jump to the ends.
 * Undefined for any other key, so the key keeps its usual job.
 */
export function optionAfterKey(ids: readonly string[], current: string, key: string): string | undefined {
  if (!ids.length) return undefined;
  if (key === "Home") return ids[0];
  if (key === "End") return ids[ids.length - 1];
  const step = STEPS[key];
  if (!step) return undefined;
  const at = ids.indexOf(current);
  if (at < 0) return ids[0];
  return ids[(at + step + ids.length) % ids.length];
}

/** The first letter of the fighter's name, shown on the portrait tile while a fighter has no portrait yet. */
export const portraitInitial = (name: string) => name.trim().charAt(0).toLocaleUpperCase() || "?";
