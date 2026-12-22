// Plain-language labels for career rewards, shared by the payroll slip, the header panel and the Collection page.
import { currencyName, economy, GOLD_STAR_REWARD, type CareerState, type Reward } from "./career";
import modesJson from "../../content/modes.json";
import { cosmeticLabel } from "../collection/cosmetics";
import { isAbsorbedMode } from "../play/mode-unlocks";

export const titleCase = (key: string) => key.split(/[-:\s]+/).filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
export const packName = (id?: string) => economy.boosters.find((pack) => pack.id === id)?.name ?? titleCase(id ?? "");

const MODE_NAMES = new Map(modesJson.modes.map((mode) => [mode.id, mode.name]));
/** A mode's name from content/modes.json. */
export const modeName = (id?: string) => MODE_NAMES.get(id ?? "") ?? titleCase(id ?? "");

export function rewardLabel(reward: Reward) {
  if (reward.kind === "booster-ticket") return plural(reward.count ?? 1, "Booster Ticket");
  if (reward.kind === "foil-sheet") return `${reward.count ?? 1} ${currencyName("foil-sheet", reward.count ?? 1)}`;
  if (reward.kind === "unlock-mode") return `${modeName(reward.mode)} opens`;
  if (reward.kind === "unlock-character" && reward.comingSoon) return `${reward.name}: coming soon`;
  if (reward.kind === "unlock-booster") return `${packName(reward.pack)} series opens`;
  if (reward.kind === "unlock-character") return `${reward.name} cleared for duty`;
  if (reward.kind === "unlock-boss") return `New Boss: ${reward.name}`;
  if (reward.kind === "unlock-edition") return `${reward.name} cleared for play`;
  if (reward.kind === "forge-slot") return reward.slot === 1 ? "Forge Five slot 1: a card you forge joins your matches' Market" : `Forge Five slot ${reward.slot} opens: one more forged card in your Market`;
  if (reward.kind === GOLD_STAR_REWARD) return `${plural(reward.count ?? 1, "Gold Star")} for the Card Forge: improve a card or upgrade a fighter`;
  return cosmeticLabel(reward.id ?? "");
}

/** What stands in for a mode that has not opened yet, on every list of rewards to come: a new mode is never named
 *  before it opens. It arrives as a surprise, with the unlock reveal on Home (app/mode-reveal.tsx). */
export const SURPRISE_LABEL = "Something new opens";

/** A level's rewards without the unlock of a retired mode folded into another (Job Board into Today, Case Files into
 *  Boss Blitz): the level track still lists it (content/packs.json), but it opens nothing new, so it is never announced. */
export const announcedRewards = (rewards: readonly Reward[]) => rewards.filter((reward) => !(reward.kind === "unlock-mode" && isAbsorbedMode(reward.mode)));

/** Reward labels with the modes folded into one unnamed "Something new opens" (first, where the modes were). */
export function surpriseLabels(all: readonly Reward[]): string[] {
  const rewards = announcedRewards(all);
  const modes = rewards.some((reward) => reward.kind === "unlock-mode");
  return [...(modes ? [SURPRISE_LABEL] : []), ...rewards.filter((reward) => reward.kind !== "unlock-mode").map(rewardLabel)];
}

/** What a ticket button should say. Tickets open packs; foils come from Foil Sheets. */
export function ticketActionLabel(_state: CareerState | null, tickets: number) {
  return tickets === 1 ? "Open your pack" : `Open ${tickets} packs`;
}
