// The Field Agent badge's account state in words (docs/design/nav-shell/plan.md, section 1): the top-right badge says
// where the player's file lives, never with an unexplained dot. Framework-free so Node tests it.
import type { CloudState } from "./cloud-runtime";

export type BadgeAccount = "local" | "framed" | "out" | "in" | "attention";

/** Which account face to show: no cloud in this build, a framed page, signed out, signed in, or sync needs a look. */
export function badgeAccount({ configured, framed, state }: { configured: boolean; framed: boolean; state: CloudState }): BadgeAccount {
  if (!configured || state === "off") return "local";
  if (framed) return "framed";
  if (state === "signed-out") return "out";
  if (state === "offline" || state === "attention") return "attention";
  return "in";
}

export function badgeWord(account: BadgeAccount, state: CloudState): string {
  switch (account) {
    case "local": return "Saved here";
    case "framed": return "Own tab";
    case "out": return "Not on file";
    case "in": return "On file";
    case "attention": return state === "offline" ? "Offline" : "Needs a look";
  }
}

/** The sentence the badge's accessible name ends with. */
export function badgeSentence(account: BadgeAccount, state: CloudState): string {
  switch (account) {
    case "local": return "Saved on this device";
    case "framed": return "Open the game in its own tab to sign in";
    case "out": return "Not signed in: progress is only on this device";
    case "in": return "Signed in and synced";
    case "attention": return state === "offline" ? "Signed in, offline for now" : "Signed in, sync needs a look";
  }
}

/** The badge's accessible name: the words it shows come first, so the name holds its visible label (WCAG 2.5.3). */
export function badgeLabel({ name, level, word, sentence, ticketsWaiting, news = false }: { name: string; level: number | null; word: string; sentence: string; ticketsWaiting: number; news?: boolean }): string {
  const shown = level !== null ? `${name}, CL ${level}, ${word}` : `${name}, ${word}`;
  const clearance = level !== null ? `, Clearance Level ${level}` : "";
  const waiting = ticketsWaiting > 0 ? ` ${ticketsWaiting} Booster ${ticketsWaiting === 1 ? "Ticket" : "Tickets"} waiting.` : "";
  return `${shown}. Your Field Agent ID card${clearance}. ${sentence}.${waiting}${news ? " New updates in What's new." : ""}`;
}
