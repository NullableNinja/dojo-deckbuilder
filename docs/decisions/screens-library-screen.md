# Screens: the Card Library as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22: the Card Library (#cards) as a phone screen. It should have a short head (the
title and the card count, or "N of M" while filtering), the search and filters pinned in one row, and the grid
scrolling in the body. Back from a card should keep your place, with no action row unless a natural one exists.
Mobile-2 measured that the Library is now genuinely long (its content ends at 2053 of 2205), so the scroll must live
in the body.

## SN-149: the head is the count and the search row; everything else scrolls

On an upright phone (`usePfScreen()`, 760px or narrower and taller than 500px), the cards are
`app/cards/library-screen.tsx`, inside the lazy printing page:

- **Head.** One count line: "634 cards · 100 collected", or "52 of 634 cards" while a search or a filter is on. In
  the Dojo Binder it reads "5 saved cards". Under it is the existing search row: the search field and the 44px
  Filters button, which opens the filter sheet. When filters are on, their × chips sit under the row. The count line is
  `app/cards/library-count.ts`.
- **Body.** The Pack Counter and Card Forge buttons, All cards / Dojo Binder, About, the view row (List / Cards, Sort,
  Larger cards), the grid and "Show more". Nothing here was removed; it all moved below the head.
- **No action row.** A card is the action. The Pack Counter is a way out, not the one thing to do here, so it stays a
  button at the top of the body.

The body's totals line and the view row's "24 of 634 cards" are still read by screen readers, the second as a live
status. They are hidden visually because the head says the same thing. The shell's top bar says "Card Library", so the
page's h1 is screen-reader only while the screen is up.

Back from a card: the dossier opens over the screen (`#cards/second-printing/<id>`), so the grid stays mounted with
its scroll and its "Show more" count. Measured at 360, 390 and 412: after Show more and a scroll, opening a card and
pressing Back leaves the body at the same scroll position, with 48 cards still shown.

Landscape phones, tablets and desktops are unchanged.

## SN-150: a screen measures at least a window tall

The first version came out short. The screen fits itself once its content is in, measuring with the body at its
content's height. The Library's cards arrive a moment after the screen mounts, so the first fit saw a short page, and
the frame's min-height gap under it was counted as "room below". When the cards arrived, no box the screen watches
changed size, so it was never fitted again. At 390x844 the body was 233px tall, with 392px of dead space under it.

The fix is in `app/ui/pf-screen.css`: while measuring, the body is at least a window tall (`min-height: 100vh`), so the
page is always longer than any frame's min-height. This is what the existing comment there already meant ("no frame's
min-height gap reads as room below the screen"); it only held for content longer than the window. Screens whose
content was already long are unchanged (see the shots).

`scripts/check/phone-screens.mjs` now checks that a fixed screen stretches with the phone. What it leaves above the
thumb bar is the page's own margin, so it must be the same at every size, within 2px. Without the fix the check fails
on #cards (from 101px to 463px); with it, every route passes. The check also covers `#cards`, and a screen with no
action row is checked for its scroll alone (the same measure as in #446 and #481).

## Checks

- `tests/cards/library-screen.test.mjs`: the count line's wording, the screen's structure, and the CSS.
- `tests/ui/pf-screen.test.mjs`: the measuring rule and the stretch check.
- The Library stays lazy. Home's first paint is 249.7 KB on this branch and on its base.

## Questions for the owner

None.
