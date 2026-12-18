// The desktop HUD's small line over each fighter's name (design study W2-18): whose fighter it is. Pure, for tests.
import type { EngineSeat } from "./engine-session.ts";

/** The HUD's small line: whose fighter it is ("YOU · Eternal Inbox", "COMPUTER", "BOSS"), never repeating the fighter's name. */
export function hudKicker(seat: Pick<EngineSeat, "isBoss" | "character">, side: "player" | "ai", title: string, kicker?: string): string {
  const role = side === "player" ? "YOU" : seat.isBoss ? "BOSS" : kicker;
  const parts = [role, side === "player" && kicker && kicker !== "Field Agent" ? kicker : null, title];
  const seen = new Set<string>([seat.character.name.toLocaleUpperCase()]);
  return parts.filter((part): part is string => { if (!part || seen.has(part.toLocaleUpperCase())) return false; seen.add(part.toLocaleUpperCase()); return true; }).join(" · ");
}

