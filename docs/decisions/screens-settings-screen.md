# Screens: Settings as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22: the Settings page behind the Field Agent menu as a phone screen, with a short
head, the list in the body, Back keeping your place, both themes, no shell growth and phone-screens coverage.

## SN-153: the "saved" strip and the tabs head it; the open tab scrolls

On a phone, Settings was already compact at the top: the hero folds to one "Saved on this device" strip, and the four
folder tabs (You, Look, Play, Your saves) sit under it. Only the open tab's rows were long enough to scroll the page,
by up to 466px on the Play tab at 360x800.

On an upright phone (`usePfScreen()`), the open tab is `app/shell/settings-screen.tsx`:

- **Head.** None of its own. The "saved" strip (a live status) and the folder tabs already sit above the screen and
  stay put. The shell's top bar says "Settings".
- **Body.** The open tab's rows and sections.
- **No action row.** Settings has no one primary thing to do; each row opens its own sheet.
- **Each tab starts at its top.** The screen is keyed by the tab, so switching tabs never carries one tab's scroll
  into another.

A row's sheet opens over the screen, so closing it (Escape, Done or Back) finds the rows where they were. Measured at
360, 390 and 412: Play tab scrolled to 300px, open Reminders, close it, and the body is still at 300px.

The hero moved into `SettingsHero`, unchanged, so `SettingsPage` doesn't grow.

Landscape phones, tablets and desktops are unchanged.

## First paint

Home's first paint grows by 27 bytes gzip (240.6 KB to 240.7 KB on the budget line). That is not Settings code. The
shell's lazy-load table lists each lazy page's files, and Settings' entry now also names the shared `pf-screen` chunk
and its stylesheet. Every lazy page that became a screen paid the same few bytes. The Settings code itself stays in
its own chunk.

## Checks

- `scripts/check/phone-screens.mjs` covers `#settings/play`, the longest tab: no page scroll, the body scrolls to its
  end, and the screen stretches with the phone.
- `tests/shell/settings-screen.test.mjs` covers the screen, its place inside the tabs, and that the CSS uses tokens
  only.

## Questions for the owner

None.
