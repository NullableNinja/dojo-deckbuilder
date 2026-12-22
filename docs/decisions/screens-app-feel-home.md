# Screens: app feel on Home (Dec 22, 2026)

The owner, Dec 21: "The interface FEELS like a webpage, it doesn't feel like a mobile app yet." The lead merged the Screens
audit with Mobile-2's into one app-feel plan. This is the Home share: H2 to H6. H1 (the floating Top button) shipped
with R2 in #408. All of it is the phone and small-tablet Home (`MobileDojoHome` and its lower folder). The stacked
wide-screen Home is unchanged, except for the app bar title (SN-130), which is one rule at every width.

## SN-129: Card of the Day is one card with one action (H2)

On a phone the challenge read like an article: a five-line rules paragraph, a bullet list that said it again, a boxed
"The prize:", and two buttons. Now:

- The rules paragraph is gone. The goals already say it ("Win the bout", "Use No Soliciting Sign", "Win by the end of round
  3"), and they show as a row of flat, tinted pills (no border, so they read as facts, not buttons).
- The prize is one short line.
- The card has one action: Take the challenge, full width.
- The Card Library button is left to the wide Home, because a phone has the CARDS tab.

The Daily Bout's own page keeps the full brief. `ChallengeBrief` takes `compact`, and only Home's folder passes it.

## SN-130: the app bar on Home names the game (H3)

On every other page the app bar names the page. On Home it said "HOME", which is the browser-tab habit: the HOME tab
in the bottom bar already says where you are. An app's first screen shows the app, so on Home the bar reads "Dojo
Deckbuilder" (`GAME_NAME`, the name the brand mark and the page title use). Per review, this is shell-top's own rule
for Home, not the place's `short` label, whose contract is "the same name, shorter, never a different name".

## SN-131: the other modes are tiles (H4)

"More ways to play" was a box of arrow links ("Quick Duel →"). It is now one row of equal tiles. Each tile is the
mode's portrait (the same art the Desk uses for that place, `placeById(id).art`), over the mode's name, at least 44px.
No new art: each tile reuses the Desk's art for its place. The portrait is decoration, so each tile's name is the mode
alone. Tiles are links drawn as paper, so they join the shared paper press (app/ui/globals.css, App feel #5) instead of
the link fade, and their hover only applies where a pointer can hover.

## SN-132: app section labels and a segmented control (H5, H6)

- "Today's work" was a page headline with a long brass rule. It is now a small section label, with its arrow at the
  right edge of a full-width row, like a phone app's "See all".
- Card of the day · Forge Five were underlined web tabs. They are now a segmented control: equal segments on one track,
  the chosen one filled ink-blue (`--pf-blue-fill`, W1-16). The chosen segment's keyboard ring is the on-stage focus
  colour, because the usual ink-blue ring vanished on the ink-blue fill in light.
- A new player has only Card of the day. One segment would read as a button, so a lone view gets the same small section
  label as Today's work instead. The label is for sight only, because the card's own heading already says "Card of the
  day" to a screen reader.
- H6, the page's length: the veteran Home at 390 is now 1,243px for an 844px window (about 1.5 screens), down from
  1,449px. A new player's is 1,161px, down from 1,281px. No content was cut beyond the duplicates above.

Light and dark share every token used here.
