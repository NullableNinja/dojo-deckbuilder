// The desktop HUD's small line over each fighter's name (design study W2-18): whose fighter it is. Pure, for tests.
import type { EngineSeat } from "./engine-session.ts";

/** The HUD's small line: whose fighter it is ("YOU", "COMPUTER", "OPPONENT · Dana", "BOSS"), never repeating the fighter's name. */
export function hudKicker(seat: Pick<EngineSeat, "isBoss" | "character">, side: "player" | "ai", title: string, kicker?: string): string {
  // Your side is just YOU (SN-125): a handle or worn title after it read like a name ("You · Thrifty Underdog").
  if (side === "player") return "YOU";
  const role = seat.isBoss ? "BOSS" : kicker;
  const parts = [role, title];
  const seen = new Set<string>([seat.character.name.toLocaleUpperCase()]);
  return parts.filter((part): part is string => { if (!part || seen.has(part.toLocaleUpperCase())) return false; seen.add(part.toLocaleUpperCase()); return true; }).join(" · ");
}

