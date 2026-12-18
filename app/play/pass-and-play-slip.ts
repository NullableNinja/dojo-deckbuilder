// The last pass-and-play slip (P2-07): both names, both fighters, Escalate to HR and how defenses are answered, stored as
// the friends edit it, so coming back to Fight a Friend (or Back to setup) finds the slip as they left it. A setting
// record that belongs to the player (it moves with the account slot); every field is checked, and a slip that does not
// fit reads as none.
import cardsJson from "../data/cards.json" with { type: "json" };
import { saveKey } from "../platform/save-manifest.ts";
import { asObject, defineRecord } from "../platform/save-record.ts";
import type { Orders } from "./friend-duel.ts";

export type PassAndPlaySlip = { version: 1; names: [string, string]; fighters: [string, string]; escalate: boolean; defending: Orders };

/** Pass and play answers defenses by standing orders unless the friends switch back to asking (IP2-B1). */
export const DEFAULT_DEFENDING: Orders = "auto";
/** Both seats share one choice. */
export const hotseatOrders = (defending: Orders): [Orders, Orders] => [defending, defending];

const FIGHTER_IDS = new Set((cardsJson as unknown as { cards: { catalogId: string; cardType: string }[] }).cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId));
const NAME_LIMIT = 24;
const isName = (value: unknown) => typeof value === "string" && [...value].length <= NAME_LIMIT;
const isPair = (value: unknown, each: (entry: unknown) => boolean) => Array.isArray(value) && value.length === 2 && value.every(each);

function parseSlip(raw: unknown): PassAndPlaySlip | null {
  const slip = asObject(raw);
  if (!slip || slip.version !== 1 || !isPair(slip.names, isName) || !isPair(slip.fighters, (id) => FIGHTER_IDS.has(id as string))) return null;
  if (typeof slip.escalate !== "boolean" || (slip.defending !== "auto" && slip.defending !== "ask")) return null;
  return slip as unknown as PassAndPlaySlip;
}

export const passAndPlaySlipRecord = defineRecord<PassAndPlaySlip | null>({ label: "Pass-and-Play slip", key: saveKey("paper-fu-pass-and-play-slip-v1"), version: 1, parse: parseSlip, empty: () => null });

/** The slip with one edit applied, stored at once so leaving the page before Start duel keeps it. */
export function editSlip(slip: PassAndPlaySlip, edit: Partial<PassAndPlaySlip>, store?: Parameters<typeof passAndPlaySlipRecord.write>[1]): PassAndPlaySlip {
  const next = { ...slip, ...edit };
  passAndPlaySlipRecord.write(next, store);
  return next;
}
