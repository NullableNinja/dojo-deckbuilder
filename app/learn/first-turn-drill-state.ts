// Quick Start's first-turn drill as data (design study W2-22, QS-1): the three actions of a first turn and what the
// mini-mat shows after each. Teaching copy only; the real turn lives in the engine.

export type DrillPhaseName = "Initiate" | "Yell" | "Ascend" | "Hide";

/** The round's four phases, I.Y.A.H., as the mat's rail shows them. */
export const DRILL_PHASES: { letter: string; name: DrillPhaseName }[] = [
  { letter: "I", name: "Initiate" },
  { letter: "Y", name: "Yell" },
  { letter: "A", name: "Ascend" },
  { letter: "H", name: "Hide" },
];

export type DrillStep = { phase: DrillPhaseName; action: string; instruction: string };

export const FIRST_TURN: DrillStep[] = [
  { phase: "Initiate", action: "Start attacking →", instruction: "Equip a card if you have one. If you're ready to fight, press Start attacking: that moves you on to Yell." },
  { phase: "Yell", action: "Play Basic Jab", instruction: "Basic Jab attacks High. When you play it, you gain 1 Focus." },
  { phase: "Ascend", action: "Done · Upgrade →", instruction: "When you’re done fighting, press Done · Upgrade: that moves you on to Ascend, where you spend any Focus you saved." },
];

/** What the mat shows once `taken` actions are done: the lit phase, whether Basic Jab is on the mat, and the Focus. */
export function drillState(taken: number) {
  const step = FIRST_TURN[taken] ?? null;
  const jabPlayed = taken >= 2;
  return { phase: step?.phase ?? "Ascend", jabPlayed, focus: jabPlayed ? 1 : 0, step, done: step === null };
}
