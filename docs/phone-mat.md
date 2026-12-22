# The phone mat

`app/mat/phone-mat.tsx` and `app/mat/phone-mat.css` draw the game mat for phones: a full-screen, one-thumb layout that
replaces the table layout on screens up to 720px wide (and on short touch screens, such as a phone on its side).
The table (`app/mat/match-table.tsx`) still owns the session, the timers and every decision; both layouts draw
from `app/mat/mat-parts.tsx` (labels, previews, dock buttons, shared visual parts), so they always offer the same actions.
A player can switch to the full table from the mat menu, and back from the table's "Phone layout" chip; the choice
is kept per device (`paper-fu-mat-layout`).

## What other phone card games taught us

We looked at how phone card games handle a hand, a play and the table between the players:

- **UNO (Mattel, Gameloft)**: the hand runs along the bottom, a sideways swipe browses it, an upward swipe plays a
  card, and playable cards are highlighted so nobody scans the whole hand each turn. Reviewers' main complaint about
  older versions: cards too small to hit reliably.
- **Phase 10: World Tour**: bright, readable cards and a straightforward layout are what players praise.
- **Boss Monster (iOS)**: a strong game held back by a cumbersome interface; automatic damage counting was the part
  players liked. Lesson: do the arithmetic for the player, and keep controls obvious.
- **Slay the Spire (mobile)**: tap a card to raise and read it, drag it to play. The most common complaint: it is
  too easy to play a card by accident while trying to read it.
- **Marvel Snap**: portrait-first and built for short sessions; critics also call parts of its interface busy.

## Decisions

1. **Portrait, one thumb.** Top to bottom: the opponent's strip, the arena, your strip, your hand, then the action
   dock in the thumb zone. Nothing on the mat scrolls; dialogs and sheets do.
2. **The fighters face off.** The arena shows both fighters' posing sprites on the scene, the High / Mid / Low bands
   across their bodies (the active zone lights up), the clash in the middle and the result stamped on it
   ("−4" or "Blocked"). Damage numbers and impact marks land on the fighters.
3. **Read before you play.** A tap stands a card up above the hand, never over it (mat-clunky PR 1): the fan stays
   whole, with the picked card's place an empty dashed slot, and on an upright phone only the card's top shows, so
   the fighters stay in view. Playing takes a deliberate second step: swipe the standing card up, or press the
   dock's button. A card that cannot be played only lifts a little, so the gesture never promises a play. Tapping
   the standing card opens the inspector; swiping it sideways flips to the next card. Tapping anywhere else on the
   mat, or the empty slot, puts it back.
4. **Browse by sliding.** Sliding a finger along the fan stands up whichever card is under it.
5. **Playable cards are obvious.** They sit higher, carry an ember edge and a label (Attack, Play, +1 Focus); answers
   to an incoming strike carry brass and "Block"; the rest are dimmed. In the spotlight, each card behind wears its
   state at the start of its edge strip, in shape and word as well as colour: ember ▲ with its action, or hatched
   ✕ NOT NOW. Each card shows a corner index (kind, its key
   number, its zone) because a fanned card's printed text is too small to read.
6. **The numbers are done for you.** The damage preview appears on the standing card and in the arena; "Take the
   hit" shows exactly what it costs.
7. **A menu, not a toolbar.** Market, Combos, Belt ledger, fight log, both loadouts, sound and the layout switch live
   in one bottom sheet (a native dialog: focus trap and Escape for free).

## Accessibility and motion

- Every control is at least 44px; the dock's buttons are 48px.
- Keyboard: the fan takes arrow keys, Home and End; a selected card's button plays it on a second press; Escape puts
  it back. Focus outlines use the ember action colour in both themes.
- Screen readers: each hand card names its type, zone, key number, whether it is playable and its damage preview;
  the arena announces previews politely.
- Reduced motion (the player's setting or the system's) removes the stand-up, the swipe nudge, the flip and the
  fly-off; gestures still work and the dock buttons do everything the gestures do.
- Haptics are a guarded extra (`navigator.vibrate`, skipped under reduced motion), never the only cue.

## Not yet

- The Ascend desk, the result certificate and the decision sheets are the table's own, already phone-friendly; they
  are not redesigned here.
- Online play (when it arrives) will use the same layout.
