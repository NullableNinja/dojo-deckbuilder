// What the Field Agent ID card says (docs/design/nav-shell/plan.md, sections 3–4 and M5), shared by all three card
// variants (A: the Thumb Tabs sheet, B: the Case File flip badge, C: the two merged) so the owner's pick is one swap of
// the renderer, never of the content. Framework-free, so Node tests it.
import type { BadgeAccount } from "./agent-badge.ts";
import type { CloudState } from "./cloud-runtime.ts";

export type CardVariant = "a" | "b" | "c";
/** The variant the card renders until the owner picks (variant C is the plan's recommendation). */
export const CARD_VARIANT: CardVariant = "c";

/** The rubber stamp on the photo: the account state at a glance. */
type PhotoStamp = { word: string; kind: "local" | "hold" | "onfile" | "attn" };
export function photoStamp(account: BadgeAccount, state: CloudState): PhotoStamp {
  switch (account) {
    case "local": return { word: "Saved here", kind: "local" };
    case "framed": return { word: "Own tab only", kind: "hold" };
    case "out": return { word: "Local only", kind: "local" };
    case "in": return { word: "On file", kind: "onfile" };
    case "attention": return { word: state === "offline" ? "Offline" : "Needs a look", kind: "attn" };
  }
}

/** The account strip under the identity: what it says, and where its button goes (the back of the card, or nowhere). */
type AccountStrip = { title: string; line: string; action: string | null; goesTo: "sign-in" | "account" | "saves" | null };
export function accountStrip(account: BadgeAccount, state: CloudState, lastSynced: string | null): AccountStrip {
  switch (account) {
    // Without sign-in a save file or transfer code is the only way to another device: the strip leads to Saves.
    case "local": return { title: "Saved on this device", line: "This build has no sign-in · keep a save file", action: "Back up", goesTo: "saves" };
    case "framed": return { title: "Open in its own tab", line: "Sign-in is off inside a frame", action: null, goesTo: null };
    case "out": return { title: "Not on file", line: "Progress lives only in this browser", action: "Sign in", goesTo: "sign-in" };
    case "in": return { title: "On file", line: state === "working" ? "Filing now…" : lastSynced ? `Synced ${lastSynced}` : "Synced", action: "Account", goesTo: "account" };
    case "attention": return { title: "On file", line: state === "offline" ? "Offline · safe on this device" : "Sync needs a look", action: "Account", goesTo: "account" };
  }
}

/** The Packs quick button, or none while the Collection is still closed: a closed mode is never shown. */
type PacksButton = { label: string; note: string };
export function packsButton(tickets: number, packsOpen: boolean): PacksButton | null {
  return packsOpen ? { label: "Packs", note: tickets ? `${tickets} ready` : "None waiting" } : null;
}

/** The lighting choices on the card: the device's own (the default), or a fixed one. */
export const LIGHTING_CHOICES = [
  { id: "system", label: "Device" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
] as const;
