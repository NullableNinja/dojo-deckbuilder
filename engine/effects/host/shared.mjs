// Small facts shared by the game (engine/game.mjs) and its host capability adapters (engine/effects/host/).

export const ZONES = ["High", "Mid", "Low"];
export const clone = (value) => structuredClone(value);
/** A Kata, the starter Katas included (they print subtype "Starter" and a Kata tag). */
export const isKataCard = (card) => Boolean(card) && (card.subtype === "Kata" || card.designType === "Kata" || (card.subtype === "Starter" && Boolean(card.tags?.includes("Kata"))));
/** Statuses that help their fighter: removing one is not "removing a negative status". */
export const POSITIVE_STATUSES = new Set(["Barrier", "Rush Order"]);
