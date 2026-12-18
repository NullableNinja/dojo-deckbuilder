// The Story audit's payout reconciliation (scripts/story/audit-story.mjs): the engine receipt's bouts against the
// career's Story filings, one by one. Kept apart from the browser audit so it can be unit-tested.

/**
 * Each completed bout on the engine's receipt against the career's filings, one by one. The receipt's own pay comes from
 * the filing (story-play fileAuto), so a total compared with a total is circular: a bout that was never filed simply
 * pays nothing on both sides. Here every bout must be accounted for: an eligible bout (pay with no reason) must match the
 * next Story filing (same opponent, same Merit); an ineligible one (pay with a reason: too short, already paid, ...) is
 * listed and files nothing; a bout with no pay at all is an unexplained missing filing. A filing no bout explains fails.
 */
export function reconcileBouts(bouts, filed) {
  const failures = [];
  const ineligible = [];
  let next = 0;
  bouts.forEach((bout, index) => {
    const name = `bout ${index + 1} (${bout.how ?? "?"} vs ${bout.opponentId ?? "?"})`;
    if (!bout.pay) { failures.push(`${name} has no filing and no reason for one`); return; }
    if (bout.pay.reason) { ineligible.push(`${name}: ${bout.pay.reason}`); return; }
    const filing = filed[next];
    if (!filing) { failures.push(`${name} says +${bout.pay.merit} Merit but the career has no filing for it`); return; }
    next += 1;
    // A filing's id ends in the seated fighters' ids, joined by "+": the opponent must be one of them, whole.
    if (!filing.id.split(":").at(-1).split("+").includes(bout.opponentId)) failures.push(`${name} matched filing ${filing.id}, another opponent`);
    if (filing.merit !== bout.pay.merit) failures.push(`${name} says +${bout.pay.merit} Merit but its filing says ${filing.merit}`);
  });
  for (const extra of filed.slice(next)) failures.push(`the career filed ${extra.id} (${extra.merit} Merit), which no bout on the receipt explains`);
  return { failures, ineligible };
}
