// Whether a forged design may go to a table, and in words why not. The engine already refuses a spec outside the
// Card Forge menu (engine/custom-cards.mjs customCardProblems); this is the one gate every app path that deals a
// forged card goes through first (the Forge Five hand, the Forge's test bench and the Corporate Ladder's run copy), so
// a design that is not ready sits out with its reason instead of reaching applyCustomCards and throwing.
import { customCardProblems } from "../../engine/custom-cards.mjs";
import { FORGE_MENU, specOf, type ForgeDesign } from "./card-forge.ts";

type Readiness = { ready: true; reasons: [] } | { ready: false; reasons: string[] };

/** The engine's problem codes (customCardProblems) as the player reads them. */
function reasonFor(problem: string): string {
  if (problem === "name") return "Give it a name (up to 40 letters)";
  if (problem === "kind") return "Pick a type: Attack, Defense or Kata";
  if (problem === "zone") return "Pick a zone";
  if (problem === "power") return "Set its power within the menu";
  if (problem === "effects") return "Pick its effects (a Kata needs one; at most two)";
  if (problem === "an effect twice") return "Use each effect once";
  if (problem === "catalogId") return "Save it to your binder first";
  if (problem.endsWith(" amount")) return "Set each effect's amount within the menu";
  if (problem.startsWith("effect ")) return "Swap out an effect this type cannot take";
  return `Fix its ${problem}`;
}

/** A card needs a picture on its face: a character or prop on the stage, or the player's own picture. */
const hasArt = (design: ForgeDesign) => Boolean(design.picture) || design.scene.layers.length > 0;

/**
 * Whether a design can be dealt, with every reason it cannot. `uid` is the catalog ID it would play under (a binder
 * design's uid, or the test bench's slot number), exactly as the table would build it.
 */
export function forgeReadiness(design: ForgeDesign, uid: string | number = 1): Readiness {
  const problems = customCardProblems(FORGE_MENU, specOf(design, uid)) as string[];
  const reasons = [...new Set(problems.map(reasonFor))];
  if (!hasArt(design)) reasons.push("Add art: a character, a prop or your own picture");
  return reasons.length ? { ready: false, reasons } : { ready: true, reasons: [] };
}
