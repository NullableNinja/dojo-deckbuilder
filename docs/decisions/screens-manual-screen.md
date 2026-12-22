# Screens: the Field Manual as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22. Daily measured the Field Manual (#manual) on a phone: the whole document
scrolled (1658px on an 844px view), and the search box scrolled away with it. The brief: pin the head and the search,
scroll only the fold list in the body, keep Back-keeps-place and the deep links, and add phone-screens coverage. Daily
is adding entry parts and close focus in the sheet at the same time (#495), so this branch is built on theirs.

## SN-151: the search is the head; the folders scroll

On an upright phone (`usePfScreen()`, 760px or narrower and taller than 500px), the page is
`app/learn/field-manual-screen.tsx`:

- **Head.** The search field, then "Search everything" and "Return to match" when a match is waiting. The search
  never scrolls away. The shell's top bar already says "Field Manual", so the page's title is for screen readers only.
  The eyebrow and the one-line intro are not drawn on the screen.
- **Body.** The six folders as the accordion (or the search results while you type), then the About note.
- **No action row.** An entry is the action.

A screen always uses the accordion. Before, the accordion started at 600px, so an upright phone from 601 to 760px
wide got the tabs with a sticky strip. Inside a screen's body, the accordion is the phone layout.

Landscape phones, tablets and desktops are unchanged.

## SN-152: Back, deep links and the sheet's return are as they were

Entries still open as sheets with their own address, outside the screen and inside `main.manual-page`. Measured at
360, 390 and 412:

- Open the Rewards fold, scroll, open an entry, press Back: the body is at the same scroll position.
- `#manual/rewards/merit` opens Merit's sheet. Closing it lands on `#manual/rewards`, with focus on the Merit row, in
  view in the body. Daily's `returnToRow` scrolls the nearest scroll container, which is now the body.
- A search shows its results in the body, and the page does not scroll.

## Checks

- `scripts/check/phone-screens.mjs` covers `#manual`: no page scroll, the body scrolls to its end, and the screen
  stretches with the phone at every size.
- `tests/learn/manual-screen.test.mjs` covers the structure, the accordion on a screen, the sheet's place, and that
  the CSS uses tokens only. `tests/platform/support.test.mjs` follows the About note into `AboutTheDojo`, still gated
  on the support page.

## Questions for the owner

None.
