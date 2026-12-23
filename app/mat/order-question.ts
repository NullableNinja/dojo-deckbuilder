// Reading the engine's order questions for the mat: "put the rest on the bottom in your choice of order" arrives as one
// program question per card (deepest first). These helpers find such a question, the card asking it, and turn a full
// order back into the answers the engine expects. Pure, no React; generic over every card that asks.

import { type EnginePending } from "./engine-session.ts";

type ProgramRequest = { deepestFirst?: boolean };
type ProgramContinuation = { sourceId?: string; request?: ProgramRequest };

/** The card a program decision runs from: the one the engine names, or the card whose program asks. */
export function decisionSourceId(pending: EnginePending): string | undefined {
  if (typeof pending.sourceCardId === "string") return pending.sourceCardId;
  return (pending.continuation as ProgramContinuation | undefined)?.sourceId;
}

/** The cards an order question has left to place ("put the rest on the bottom in your choice of order"), or null. */
export function orderQuestionCards(pending: EnginePending | null): string[] | null {
  if (pending?.kind !== "sp-program") return null;
  const request = (pending.continuation as ProgramContinuation | undefined)?.request;
  if (!request?.deepestFirst) return null;
  return pending.options.filter((option) => option.id !== "done").map((option) => option.id);
}

/** "Collate and Conquer: choose the card to put on the very bottom": an order question names the card asking. A prompt the
 * engine already prefixed with its asker ("Night Desk: Card to put …", another seat's card or the Location) keeps it. */
export function orderQuestionPrompt(sourceName: string | null, prompt: string): string {
  const prefixed = prompt.match(/^([^:]+): (.*)$/);
  const asker = prefixed ? prefixed[1] : sourceName;
  const asked = `choose the ${lowerFirst(prefixed ? prefixed[2] : prompt)}`;
  return asker ? `${asker}: ${asked}` : `C${asked.slice(1)}`;
}
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

/** The engine asks for all but the last card: the order's answers, deepest first. */
export const orderAnswers = (order: string[], left: string[]) => [...order, ...left.filter((id) => !order.includes(id))].slice(0, left.length - 1);
