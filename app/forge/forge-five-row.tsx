// The Play setup's Forge Five row (Step 3, Table): whether the player's starred forged cards join this match's Market,
// as a 44 px switch, with the slots open, the next one to earn, a link to the Card Forge, and why they sit out when
// they cannot play. The switch is the binder's `fiveOn`: it lives here, never in Settings.
import { commitBinder, useForgeBinder } from "./forge-binder-store";
import { fiveEntries } from "./forge-binder";
import { forgeFiveHand, forgeFiveSitsOut, forgeSlots, nextSlotLine, slotsLine, type ForgeSlots } from "./forge-five";
import { Switch } from "../play/play-setup-parts";
import { navigate } from "../shell/routing";
import { useCareer } from "../career/use-career";
import type { Binder } from "./forge-binder";
import type { Edition } from "../play/editions";

const plural = (count: number) => (count === 1 ? "1 card" : `${count} cards`);

/** The Forge Five as the Play page's "Card Forge" entry reads: "1 of 1 in your Forge Five", or "Make your own card". */
export function forgeKicker(binder: Binder, slots: ForgeSlots) {
  if (!binder.designs.length) return "Make your own card";
  return `${fiveEntries(binder, slots.open).length} of ${slots.open} in your Forge Five`;
}

/** The Play page's link badge once there is a binder: "★ 1 of 1". */
export const forgeBadge = (binder: Binder, slots: ForgeSlots) => binder.designs.length ? `★ ${fiveEntries(binder, slots.open).length} of ${slots.open}` : undefined;

/** Why the switch cannot put them in this match, or null when it can. */
function sitOutNote(reason: ReturnType<typeof forgeFiveSitsOut>, slots: ForgeSlots) {
  if (reason === "empty") return slots.open === 1 ? "Star a card in the Card Forge to fill your slot." : `Pick up to ${slots.open} in the Card Forge.`;
  if (reason === "excluded") return "This format keeps the table the same for everyone.";
  if (reason === "printing") return "Forged cards don't play in this format yet.";
  return null;
}

export function ForgeFiveRow({ edition, mode }: { edition: Edition; mode: string }) {
  const binder = useForgeBinder();
  const slots = forgeSlots(useCareer().state);
  const hand = forgeFiveHand(binder, slots);
  const printing = edition === "second-printing" ? { printing: "combat-v3" } : {};
  const reason = forgeFiveSitsOut("play", printing, { ...hand, on: true }, mode);
  const next = nextSlotLine(slots);
  const waiting = fiveEntries(binder, slots.open).length - hand.specs.length;
  const description = [
    `Either side may buy them at the Forge's price; the match pays as usual. ${slotsLine(hand.specs.length, slots)}${next ? ` · ${next}` : ""}.`,
    sitOutNote(reason, slots),
    waiting ? `${plural(waiting)} starred ${waiting === 1 ? "sits" : "sit"} out until fixed in the Card Forge.` : null,
  ].filter(Boolean).join(" ");
  return <div className="play-forge-five">
    <Switch label={`Your Forge Five in the Market · ${plural(hand.specs.length)}`} description={description} checked={binder.fiveOn && !reason} disabled={Boolean(reason)} onChange={(on) => commitBinder({ ...binder, fiveOn: on })} />
    <button type="button" className="text-link play-forge-five__edit" onClick={() => navigate({ page: "forge" })}>Edit in the Card Forge →</button>
  </div>;
}
