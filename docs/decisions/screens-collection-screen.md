# Screens: the Collection's Series tab as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22: make #collection, the card collection and the pack shelf, a phone screen the
way Today, Play and the Ladder pre-run are. The pack shelf (the Packs tab, the Pack Counter) has been a screen since
mobile app-feel #1. This branch makes the card collection (the Series tab, `#collection/cards`) one too.

## SN-145: the Series tab is the screen; the page head and the six tabs stay above it

On a phone the Collection is a page with a short head (Clearance Level, Collector Score, Merit ›), six folder tabs,
and one tab's panel under them. The structure stays as it is: the head and the tabs are shared by all six tabs, and
the Packs tab is already a screen inside that panel, so the Series tab becomes a screen inside the panel too. It is
not a new top-level page.

On an upright phone (`usePfScreen()`, 760px or narrower and taller than 500px), the Series tab is
`app/collection/series-screen.tsx`:

- **Head.** The series picker (a `<select>` naming the series, "· Level N" for one that is still closed) and the
  count, "12 / 62 collected" (plus foils, or "complete"). Under them, pinned, the All / Collected / Uncollected / Foil
  filter, its four chips on one row. It is the same shared filter as the binder had.
- **Body.** The whole binder page: every card of the series that passes the filter, two to a row, then the series
  rewards. There is no eight-card preview strip and no "All N cards" sheet, because the body scrolls. The binder
  is `SeriesBinder` with `headless`, which leaves its title and filter to the screen's head.
- **Action.** One button to the Pack Counter for that series. It says "Open a pack" when you hold a Booster Ticket,
  and "Get packs" when you don't, where the counter sells a pack or says how to earn one.

Opening a card goes to the Card Library (`#cards/<id>`). Back returns to the grid where it was, because a screen's body
keeps its scroll for each history entry (`PfScreen`). Measured at 360, 390 and 412: after scrolling 600px, opening a
card and pressing Back, the body is still at 600px.

Landscape phones, tablets and desktops keep the series rail with the eight-card preview and its sheet. These have no
screen, so the page scrolls as before. Short phones (`data-fit="flow"`) let the page flow, with the action row pinned,
as every screen does.

The series rail's cards (bars, "open", completion reward) are not in the screen. The picker carries the series, the
count is beside it, and the rewards are at the foot of the binder page.

## SN-146: no search box on the Series screen

The lead's brief names "the filter/search controls". The Series tab has never had a search, only the ownership
filter. Searching cards is the Card Library's job (the shell's search, and `#cards`). A second search inside one
series' 60-odd cards would duplicate it, so the pinned row is the filter alone.

## Checks

- `scripts/check/phone-screens.mjs` (in `npm run shell:check`) now covers `#collection/cards` as well as
  `#collection`. It checks for no page scroll, that the body reaches its end, and that the action stays in view, at
  every phone size, short ones included.
- `tests/collection/series-screen.test.mjs` covers the screen's structure, its action, its 44px targets and that it
  uses tokens only.
- The Collection stays lazy. The new code is in the Collection's chunk, and Home's first paint is unchanged
  (249.1 KB on this branch and on its base).

## Questions for the owner

None.
