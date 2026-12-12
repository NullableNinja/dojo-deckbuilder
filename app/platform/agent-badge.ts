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
