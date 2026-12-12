// The Badge Office (docs/design/nav-shell/plan.md, M6): sign-in and the account, on the back of the Field Agent ID card.
// This is the part every card variant shares: which step to show for the cloud state and what the player did last,
// the e-mail check, the resend wait and the delete confirmation. Framework-free, so Node tests every rule.
//
// The security rules of app/platform/cloud-account.tsx hold here exactly:
//   - no cloud settings (offline package, file://, a build without VITE_SUPABASE_*): only "Saved on this device";
//   - a framed page: no sign-in, Sign out or Delete at all, only "Open Paper-Fu in its own tab";
//   - social buttons only for the providers the build lists (VITE_AUTH_PROVIDERS); nothing here ever reads a key.
import type { CloudState } from "../platform/cloud-runtime.ts";

export type OfficeStep =
  | "local" | "framed"
  | "pitch" | "sent" | "senderror" | "linking" | "offer" | "merged" | "welcome" | "failed"
  | "account" | "delete" | "shredded";

/** What the player last did on the card's back (null: nothing yet, show the step the cloud state calls for). */
export type OfficeAction = null | "sent" | "senderror" | "linking" | "offer" | "merged" | "welcome" | "failed" | "delete" | "shredded";

/** `offerWaiting`: the first account signed in on a device with a guest's progress, and the player has not answered
    "Bring this device's progress into this account?" yet (app/platform/account-slots.ts). */
type OfficeFacts = { configured: boolean; framed: boolean; state: CloudState; signedIn: boolean; action: OfficeAction; offerWaiting?: boolean };

/** The step the back of the card shows. The safety rules come first; then what the player just did; then the state. */
export function officeStep({ configured, framed, state, signedIn, action, offerWaiting = false }: OfficeFacts): OfficeStep {
  if (!configured || state === "off") return "local";
  if (framed) return "framed";
  if (action === "shredded") return "shredded";
  // Nothing syncs until the guest offer is answered, so it comes before any account step.
  if (offerWaiting && signedIn && state !== "signed-out") return "offer";
  if (action === "merged" || action === "welcome") return action;
  if (signedIn && state !== "signed-out") return action === "delete" ? "delete" : "account";
  if (action === "sent" || action === "senderror" || action === "linking" || action === "failed") return action;
  return "pitch";
}

/**
 * What the back shows when the card opens again: what the opener asked for (a cloud arrival), else a link still waiting
 * in the inbox. "Check your inbox" says the card can close, so closing it never drops the step or its resend wait; every
 * other outcome starts fresh.
 */
export const reopenedAction = (last: OfficeAction, asked: OfficeAction | undefined): OfficeAction => (asked !== undefined ? asked : last === "sent" ? "sent" : null);

/** Every cloud state the shell can be in maps to a step a player can act on. */
export const STEP_FOR_STATE: Record<CloudState, OfficeStep> = {
  off: "local", "signed-out": "pitch", working: "account", synced: "account", offline: "account", attention: "account",
};

/** The stamp on the back's mini photo as the player goes (AWAITING SIGNATURE, LINK SENT, FILING, ON FILE). */
export const OFFICE_STAMP: Record<OfficeStep, string> = {
  local: "Saved here", framed: "Own tab only", pitch: "Awaiting signature", sent: "Link sent", senderror: "Not sent", linking: "Filing…", offer: "Your call",
  merged: "On file", welcome: "On file", failed: "Link refused", account: "On file", delete: "Shred?", shredded: "Shredded",
};

/** Buttons that act on the account never show on a framed page or in a build without cloud settings. */
export const showsAccountButtons = (step: OfficeStep) => step !== "framed" && step !== "local";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** The e-mail field's check: null when fine, else what to say. */
export function emailProblem(value: string): string | null {
  const email = value.trim();
  if (!email) return "Type the e-mail address the link should go to.";
  if (email.length > 254 || !EMAIL.test(email)) return "That doesn't look like an e-mail address. Check it and try again.";
  return null;
}

/** "Send it again" waits a minute after each link. */
const RESEND_SECONDS = 60;
export const resendLeft = (sentAt: number | null, now: number) => (sentAt === null ? 0 : Math.max(0, Math.ceil(RESEND_SECONDS - (now - sentAt) / 1000)));
export const resendLabel = (left: number) => (left > 0 ? `Send it again in 0:${String(left).padStart(2, "0")}` : "Send it again");

/** Delete stays disabled until the "I understand" box is ticked, and while it runs. */
export const deleteEnabled = (understood: boolean, busy: boolean) => understood && !busy;

/** Social sign-in buttons: only providers the build lists, in a fixed order. */
const SOCIAL_ORDER = ["google", "discord"] as const;
export const socialButtons = (listed: readonly string[]) => SOCIAL_ORDER.filter((provider) => listed.includes(provider));

/** A masked address for the card's back: f•••••@example.com. */
export const maskedEmail = (email: string | null) => (email ? email.replace(/^(.).*(@.*)$/, "$1•••••$2") : "");
