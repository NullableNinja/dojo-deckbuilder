// What a Gold Star change tells the player (app/forge/forge-gold-stars.tsx): a stamp when the change is kept, else why not.
// The Forge shows it as a toast and says it in its status region, so spending a Gold Star is never silent.
import type { WorkshopResult } from "./workshop.ts";

export type GoldNotice = { kind: "stamp" | "warning"; title: string; message: string };

/** The notice for a Workshop change: its refusal, a browser that would not keep it, or the change itself. */
export function goldNotice(result: Pick<WorkshopResult, "error">, message: string, kept: boolean): GoldNotice {
  if (result.error) return { kind: "warning", title: "Nothing changed", message: result.error };
  if (!kept) return { kind: "warning", title: "Not saved", message: "This browser would not keep that change, so nothing was spent." };
  return { kind: "stamp", title: "Gold Stars", message };
}
