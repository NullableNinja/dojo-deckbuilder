# Screens: the Wardrobe as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22: the Wardrobe (where card backs, mat frames, board tokens and titles live) as a
phone screen, with a short head, the list in the body, Back keeping your place, both themes, no shell growth and
phone-screens coverage.

## SN-154: the title and the earned count head it; the rows scroll

The Wardrobe is the Collection's last folder tab (`#collection/wardrobe`; `#wardrobe` is its short address). Like the
Packs and Series tabs, it becomes a screen inside the tab's panel. The Collection's head and folder tabs stay above
it, as for the other tabs (SN-145).

On an upright phone (`usePfScreen()`), the tab is `app/collection/wardrobe-screen.tsx`:

- **Head.** "The Wardrobe" and how much of it you have earned ("50 of 70 earned"). The count covers the items the
  Wardrobe lists for you, the same rule its rows use (`listedFor`, `isUnlocked`).
- **Body.** What you wear (the four equipped slots), the four rows, and the Diploma file.
- **No action row.** An item is the action.

The title is now `WardrobeHeading`, drawn in the screen's head on a phone and in the Wardrobe's own header elsewhere.
It keeps its focus landing, so a link into the Wardrobe (Kata Problems' "Open the Wardrobe") still lands on it. The
one-line intro ("Equip cosmetics you have earned…") is left off the screen; the rows say the same.

Back keeps your place. An item's preview opens as a sheet over the screen. Measured at 360, 390 and 412: scroll to the
board tokens, open one, close it, and the body is at the same scroll position, with focus back on the item.

Landscape phones, tablets and desktops are unchanged.

## First paint

The budget line reads 240.7 KB against 240.6 KB. Comparing every shell file byte for byte, the only change is
`main.js`'s lazy-load table, where the Collection chunk's file names have new hashes (+25 B gzip). No Wardrobe code
reaches the shell.

## Checks

- `scripts/check/phone-screens.mjs` covers `#collection/wardrobe`: no page scroll, the body scrolls to its end, and the
  screen stretches with the phone.
- `tests/collection/wardrobe-screen.test.mjs` covers the screen, the head and count, and the title's focus landing.
  `tests/shell/phone-pages.test.mjs` finds the Diploma wall's sheet in its new place.

## Questions for the owner

None.
