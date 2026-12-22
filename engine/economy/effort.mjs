// The effort bonus (packs.json earnRules effortMeritMultiplier, eventMeritMultipliers) pays for effort (owner, Dec 13:
// hand play out-earns Auto everywhere): Auto turns finished unwatched earn earnRules.autoPlay.unwatchedEffortShare of
// it, and what attended turns kept is never charged to the Timesheet or weighted as unwatched. Event kinds whose Auto
// pays as by hand (earnRules.autoPlay.handRateEvents, Story Mode) keep the whole bonus. Pure.
import { wholeMerit } from "./wallet.mjs";

/**
 * The share of a match's effort bonus its player earned (packs.json earnRules.autoPlay.unwatchedEffortShare): each
 * Auto turn finished unwatched earns that share of its part of the bonus (the bonus pays for effort; Story Mode is
 * never charged to the Timesheet, so a bout skipped to its result would otherwise keep all of it). A hand-off (fewer than
 * handOffFullCreditShare of the turns by hand, then skipped) counts its hand turns as skipped too, as controlShares does.
 * 1 when the rule is unset or no turn was finished unwatched.
 */
export function effortAttendance(e, autoShare) {
  const keep = e.earn.autoPlay?.unwatchedEffortShare;
  const { turns = 0, autoTurns = 0, unwatchedTurns = 0 } = autoShare.line ?? {};
  if (keep === undefined || !unwatchedTurns || autoShare.asHand) return 1;
  const handedOff = (turns - autoTurns) / turns < (e.clearanceRules?.handOffFullCreditShare ?? 0);
  return 1 - ((handedOff ? turns - autoTurns + unwatchedTurns : unwatchedTurns) / turns) * (1 - Math.min(1, Math.max(0, keep)));
}

/**
 * The Timesheet parts of a match's lines, with the effort line's own: effortAttendance already took the skipped turns'
 * part of that bonus out, so only what skipped turns still earn of it (unwatchedEffortShare) is unwatched play; the rest
 * was earned on attended turns and is never charged to the Timesheet or weighted as unwatched a second time.
 */
export function effortParts(earn, lines, parts, autoShare) {
  const index = lines.findIndex((line) => line.id === "effort" && line.rate !== undefined);
  if (index < 0) return parts;
  const { merit, rate } = lines[index];
  // rate = 1 - skipped x (1 - keep), so the skipped turns' kept part of it is skipped x keep.
  const keep = Math.min(1, Math.max(0, earn.autoPlay.unwatchedEffortShare));
  const skipped = keep < 1 ? (1 - rate) / (1 - keep) : autoShare.line.unwatchedTurns / autoShare.line.turns;
  const own = rate > 0 ? wholeMerit((merit * skipped * keep) / rate) : 0;
  return parts.map((part, at) => (at === index ? Math.min(part, own) : part));
}

/**
 * Whether Auto on a match of this event kind pays as by hand (packs.json earnRules.autoPlay.handRateEvents; owner,
 * Dec 22: Story Mode's Auto is for following the story, so it must never pay less): every line, Tickets and the effort
 * bonus pay in full at any speed and when skipped. Level progress still counts the time spent watching
 * (earnRules.clearance: watchedBySpeed and the unwatched weight), as it does on the Ladder.
 */
export function autoPaysAsHand(e, event) {
  return Boolean(event) && Boolean(e.earn.autoPlay?.handRateEvents?.includes(event));
}

/** The share of hand pay a match of this event kind pays when Auto plays every turn: 1 where Auto pays as by hand. */
export function autoMeritShare(e, event) {
  return autoPaysAsHand(e, event) ? 1 : Math.min(1, Math.max(0, e.earn.autoPlay?.allAutoMeritShare ?? 1));
}
