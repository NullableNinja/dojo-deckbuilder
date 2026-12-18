// The pack opening's haptic beats (design study W2-20): a short double tap as the bag tears, a buzz when a teased card
// turns, a longer one for a foil. Patterns only; app/ui/haptics.ts is the one guarded door that plays them, and the
// ceremony asks for none under reduced motion. Sound and the card itself always say the same thing.

/** The tear: two short taps. */
export const TEAR_HAPTIC: number[] = [12, 40, 18];

type RevealedSlot = { foil: boolean; teaser: { glow: string } | null };

/** The pattern for a card as it turns face up, or null for a plain card (it gets the press's own tap and no more). */
export function revealHaptic(slot: RevealedSlot): number | number[] | null {
  if (slot.foil) return [10, 30, 10, 30, 24];
  return slot.teaser ? 18 : null;
}
