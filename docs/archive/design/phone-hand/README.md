# Phone hand: three prototypes (Dec 12)

Owner, verbatim: "Feedback playing a hand on mobile... it's kinda gross. The cards in your hand are damn near unusable until you expand them to look at them better. The artwork is almost completely lost, I'd almost like to see a better spread so that I can see the cards fanned out a little more?"

Three hand layouts on the real phone mat with real Second Printing cards. **Built (Dec 12, owner's go-ahead for the recommendation):** the spotlight is now the phone hand. `?hand=fan` on the address brings back the old fan, `?hand=wide` and `?hand=rail` keep the other two prototypes for comparison (no setting, nothing in a menu). Branch `phone-hand`.

| Layout | Address | What it does |
|---|---|---|
| The old fan | `?hand=fan` | 92–100 px cards overlapping on a shallow arc: each shows only its left badge strip |
| **Wide fan** | `?hand=wide` | Bigger cards (112–124 px) turned about a pivot below the hand, so every card's top, name and a wedge of its art show |
| **Spotlight** (built, the default) | (none) | One card upright at full size (128–140 px) in the hand: art and rules readable without opening anything. The rest fan small behind it. Swipe along the hand or press ← → to bring another card up; a tap on any card picks it (the standing card with Play, as today, so the first-match tour's taps still work) |
| **Rail** | `?hand=rail` | No overlap: one sideways row of whole cards (112–120 px) that scrolls, about two and a half in view |

## Sheets

- The comparison sheets (`compare-390-*.webp`, `sheet-*.webp`, `picked-390.webp`, `built-spotlight.webp`) were removed from main in the Dec 12 repo cleanup; they stay in git history and on the `phone-hand` branch history.
- `shots/`: every screenshot on its own (`<layout>-<cards>-<width>-<theme>.webp`; `-sel` = a card picked). Kept on the `phone-hand` branch only, not on main (decision 292).

## Checked

- **Keyboard:** ← → Home End move along the hand in every layout. In the spotlight they bring a card upright without picking it (moving on from the card in focus); Enter picks it and Escape puts it back. The focus ring (2 px) shows on the focused card in all four.
- **Touch:** the fan's sideways scrub works in today's fan, the wide fan and the spotlight (in the spotlight it changes the upright card). In the rail a sideways swipe scrolls the rail and never picks; a tap picks. Every layout keeps `data-pager-ignore`.
- **Reduced motion:** the cards move without transitions (the mat's still mode). The layouts are static positions, so nothing else changes.
- **Themes:** the same tokens in light and dark. No sideways page overflow at 360, 390 or 430.

## Pick

**Spotlight.** It is the only layout where a card is readable in the hand without opening it: the whole face, art and rules, at the size the owner opens cards to read today. It keeps the one-thumb scrub, so flipping through the hand is one swipe, and it is the candidate AGENTS.md names for the game-mat phase. The wide fan shows more art at once but no card is readable. The rail shows whole cards but only two and a half at a time, and it costs the arena about 50 px. Built with two of its follow-ups:
- The upright card leans toward the emptier side, so a hand whose first or last card is up still sits centred, and each side of the fan spreads over the room it has.
- The card that stands up by default is the one picked, else the one Auto is about to play, else the first playable card, else the first that is not Junk.
- Still open: a name strip on the cards behind, so an 8-card hand reads at a glance.

The layout maths is in `app/mat/hand-layouts.ts` (tested in `tests/mat/hand-layouts.test.mjs`).
