// The exact level credit a payroll of a watched reel files (engine/economy/watched-source.mjs ditheredMerit): each line
// of it, weighted whole by the reel's `weight`, dithered by the receipt's `matchId` and the line's place, never more
// than the line paid. Tests compare the payroll's own `counted` with it, so a wrong key, a wrong line index or a quiet
// return to plain rounding fails.
import { ditheredMerit } from "../../engine/economy/watched-source.mjs";

export function ditheredCredit(payroll, weight, matchId) {
  return payroll.lines.reduce((sum, line, index) => (line.id === "watched-time" ? sum : sum + Math.min(line.merit, ditheredMerit(line.merit * weight, matchId, index))), 0);
}
