// An HP bar in words as well as colour (outside UX review, accessibility; decision 250): the tier a fighter's HP is in
// and its word. Shared by the mat (app/mat/mat-parts.tsx) and the live bout pop-up (app/mat/live-reel.ts). Pure.

type HealthTier = "healthy" | "warning" | "critical";

export function healthTier(hp: number, maxHp: number): HealthTier {
  const ratio = maxHp > 0 ? hp / maxHp : 0;
  return ratio <= .34 ? "critical" : ratio <= .66 ? "warning" : "healthy";
}

const HP_TIER_WORDS: Record<HealthTier, string> = { healthy: "Steady", warning: "Hurt", critical: "Critical" };
export const healthTierWord = (hp: number, maxHp: number) => HP_TIER_WORDS[healthTier(hp, maxHp)];
/** What a screen reader hears for an HP bar: the number and the tier. */
export const hpValueText = (hp: number, maxHp: number) => `${hp} of ${maxHp} HP, ${healthTierWord(hp, maxHp)}`;
