// The phone dock's commit button: the words it shows for the stood card's hint, and an accessible name that starts with
// those words (WCAG 2.5.3 Label in Name), so a voice control user who says what they see presses it.

/** The words the phone dock shows for a stood card's hint: an Attack is declared, any other hint is its own word. */
export const commitLabel = (hint: string) => hint === "Attack" ? "Declare attack" : hint;

/**
 * "Declare attack: Basic Jab, 1 Power, High": the shown words, then the card and the facts of the table's label
 * (`playLabel`, "Play Attack · 1 Power · High"; its leading verb phrase is dropped, the shown words replace it).
 */
export function commitAccessibleName(shown: string, playLabel: string, cardName: string): string {
  const segments = playLabel.replace(/\s*→\s*$/, "").split(" · ").map((segment) => segment.trim()).filter(Boolean);
  const facts = segments.slice(1).filter((fact) => fact !== cardName);
  const details = [cardName, ...facts].filter(Boolean);
  return details.length ? `${shown}: ${details.join(", ")}` : shown;
}
