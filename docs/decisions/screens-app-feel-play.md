# Screens: app feel on Play setup (Dec 22, 2026)

The owner, Dec 21: "The interface FEELS like a webpage, it doesn't feel like a mobile app yet." This is the Play setup
share of the app-feel plan: P1 to P5 from the Screens audit. All of it is the phone and portrait-tablet ticket
(`app/play/play-phone.tsx`); the wide Play desk is unchanged.

## SN-133: one heading (P1)

The app bar already names the game being set up ("QUICK DUEL"). A second, bigger "CHOOSE YOUR FIGHT" under it was a
web page's headline. The page keeps its `h1` for screen readers; it is no longer drawn.

## SN-134: no web text links on the ticket (P2, P3)

- The fighter's power stays clipped to two lines. The orange "Full ability ▾" text link is replaced by a 44px chevron
  beside the text that turns over when open, the app disclosure pattern. Its name is fixed, "Full ability", and
  `aria-expanded` says whether it is open (review).
- "All modes" was an underlined text link. Per review it is gone: the grid below shows every mode and the Game row opens
  the game tiles, so its sheet only repeated what is on screen.

## SN-135: one way to say "change" (P4)

The ticket said change three ways: a "Change fighter ›" button, the word CHANGE on Game and Rules, and "SETTINGS ›" on
Cards. Every row now ends in the same chevron. The Cards row's name still says the change is made in Settings.

## SN-136: one card style for the other modes, all in view (P5)

"More ways to play" mixed round pills (Story Mode) with square paper cards (Daily Bout), on a sideways rail that cut
the last one off ("The Job Bo…") and left the screen below it empty. It is now a two-column grid of equal paper cards.
Every mode is in view, and the empty space below Start is used.

Light and dark use the same tokens; the dark theme keeps its brighter ember for the chevrons, as before.
