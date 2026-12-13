/**
 * What a Boss rules revision 2 fight's players handled, read from its events alone (docs/boss-encounter-v2.md): the
 * armor parts they broke and the times their damage pushed a deadline back. The Quarterly Review raid scores it beside
 * the damage (docs/quarterly-review-v2.md). Pure: it never touches a game, and nothing here names a Boss or a card.
 */

/** `{ partsBroken, deadlinesPushedBack, handled, deepestPhase }` from a fight's events (deepestPhase: -1 before any). */
export function mechanicsHandled(events) {
  let partsBroken = 0; let deadlinesPushedBack = 0; let deepestPhase = -1;
  for (const event of events) {
    if (event.type === "boss-part-broken") partsBroken += 1;
    else if (event.type === "boss-deadline-postponed") deadlinesPushedBack += 1;
    else if (event.type === "boss-phase" && event.revision !== undefined) deepestPhase = Math.max(deepestPhase, event.index);
  }
  return { partsBroken, deadlinesPushedBack, handled: partsBroken + deadlinesPushedBack, deepestPhase };
}
