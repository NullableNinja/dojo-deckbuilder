# Decisions: mobile/mat-hud-compact

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-28 | A phone-mat fighter strip is a 44px head row (portrait \| name over HP and Focus \| Stats), one row of stats, statuses and the hand count or Combos, then the meter | Each strip was 145px (166 with a team roster) because Stats sat inside the name row and Focus was a 44px box; two strips plus a briefing left Boss Blitz and Free-for-All no arena at 360×800. Now 105px (opponent) / 117px (you, Combos is a 44px button). Nothing is dropped: HP, Focus, ATK/DEF/SPD, gear, statuses, hand count, Combos and the meter are all still on the strip; the portrait and Stats still open the details. UX-17 holds: the name keeps the row up to Stats. |
| Mobile-29 | On the phone mat the Boss ladder brief is its three-step strip; the run title and filing line are visually hidden but kept for screen readers | 121px → 40px. Every stage keeps its name or HP and Current/Cleared state at 12px (was 11px). The filing line is also on Play's setup and the receipt. |
| Mobile-30 | Sideways, your strip shares the last row with the action row; the hand starts at the briefing row | Your strip spanned two rows and stretched into blank paper. Quick Duel 85 → 90px, Kata 33 → 49px. Free-for-All keeps its seat ring row. |
| Mobile-31 | Tag Team / Free-for-All / Boss Blitz sideways stay tight (about 0–11px of arena, as on main) | The right column's action row with the team bench is 170–177px on a 360px-tall screen; fixing that needs a sideways layout for multi-fighter modes, its own PR. |
