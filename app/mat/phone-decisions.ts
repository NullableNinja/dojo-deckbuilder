// The phone's next-action summary. The engine still owns which actions are available and what each one does.
import type { EngineGame, EnginePending } from "./engine-session.ts";
import { choicePrompt, choiceTitle, type MatPhase, type PreviewLine } from "./mat-view.ts";

export type PhoneDecision = { owner: string; title: string; detail: string | null; priority: "action" | "reaction" | "wait" };
type DecisionState = {
  game: EngineGame;
  phase: MatPhase;
  viewer: number;
  actor: string;
  ownsDecision: boolean;
  pending: EnginePending | null;
  selectedName: string | null;
  /** The selected card's action (`bad-habit-focus` gets its own words), and whether it shows a preview to check. */
  selectedAction?: string | null;
  selectedPreview?: boolean;
  damage: PreviewLine | null;
};

const TURN: Record<"player-initiate" | "player-yell" | "player-ascend", { title: string; detail: string }> = {
  "player-initiate": { title: "Prepare your fighter", detail: "Equip a card, or Start attacking." },
  "player-yell": { title: "Make your play", detail: "Play an available card, or Done · Upgrade." },
  "player-ascend": { title: "Upgrade or end the turn", detail: "Spend Focus in the Market or check your Belt." },
};

export function phoneDecision({ game, phase, viewer, actor, ownsDecision, pending, selectedName, selectedAction = null, selectedPreview = false, damage }: DecisionState): PhoneDecision {
  if (!ownsDecision || phase === "ai-ready") {
    return { owner: actor, title: "Waiting for the next decision", detail: null, priority: "wait" };
  }
  // On the opponent's turn a choice of yours (a Defense, a Reaction) is an answer, not your move (new-player pass, row 15).
  const owner = game.activePlayer === viewer ? "Your move" : "Your answer";
  const action = (title: string, detail: string | null, priority: PhoneDecision["priority"] = "action"): PhoneDecision =>
    ({ owner, title, detail, priority });
  if (pending) {
    if (pending.kind === "defense") {
      const title = selectedName ? `Confirm ${selectedName}` : pending.zone ? `Defend the ${pending.zone} attack` : "Defend the incoming attack";
      const detail = damage ? (damage.amount > 0 ? `Taking the hit costs ${damage.amount} HP.` : "Taking the hit costs no HP.") : "Choose a legal Defense or take the hit.";
      return action(title, detail, "reaction");
    }
    return action(selectedName ? `Confirm ${selectedName}` : choiceTitle(pending), choicePrompt(game, pending, viewer), "reaction");
  }
  if (selectedName && selectedAction === "bad-habit-focus") return action("Discard for +1 Focus", `${selectedName} goes to your discard pile.`);
  if (selectedName) return action(`Confirm ${selectedName}`, selectedPreview ? "Check the preview before playing." : null);
  if (phase === "defense-window" || phase === "reversal-window") return action("Answer the opening move", null, "reaction");
  return action(TURN[phase].title, TURN[phase].detail);
}
