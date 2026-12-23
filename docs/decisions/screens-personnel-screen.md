# Screens: the Personnel Files list as a phone screen (Dec 22, 2026)

App feel (A), from the lead on Dec 22: give the Personnel Files list (#personnel, the fighter roster) the same
treatment as the Collection. That means a short head with the title and the roster count, the roster scrolling in the
body, Back from a dossier returning to the same place, and an action row only if there is a natural action.

## SN-147: the Files tab is the screen; the hero steps aside while it is up

The page has a hero (eyebrow, title, intro with "How it works", and a tally of stories, fighters and seals), three
folder tabs (Your files, Seals, Archive), and the tab's panel. On a phone the drawer was one sideways strip of 41
folders, and you swiped through it.

On an upright phone (`usePfScreen()`, 760px or narrower and taller than 500px), the Files tab is
`app/career/personnel-files-tab.tsx`:

- **Head.** One count line: "41 files · 3 played · 2/41 stories done". While you search, it reads "3 of 41 files".
  Under it is the "Find a fighter" search. The finder's own count stays as the status screen readers hear, so it is
  not shown twice.
- **Body.** The way to the nearest seal, then the drawer as a two-column grid of folders that scrolls in the body.
- **No action row.** A folder is the action. Nothing else on the list is one primary thing to do, so there is no
  button row, as on Home.

While the screen is up, the page hero is visually hidden. The shell's top bar already says "Personnel Files", and the
screen's head carries the tally. The hero's title stays in the page for the landmark and for screen readers, the same
way the Ladder hides its hero during a run. The intro and "How it works" are still on the Seals and Archive tabs and
on wider screens. The folder tabs stay above the screen.

Landscape phones, tablets and desktops are unchanged: the hero, the sideways strip below 700px, and the grid from
700px.

## SN-148: Back from a dossier

A dossier opens over the screen as a dialog (`#personnel/<id>`), so the screen stays mounted under it and its body
keeps its scroll. Measured at 360, 390 and 412: scroll the drawer, open a folder, press Back, and the body is at the
same scroll position as when the folder was tapped.

## The move

The Files tab (the finder, the seal link and the drawer, with its order: played files first, most recent first) moves
out of `personnel-page.tsx` into `personnel-files-tab.tsx`, with no change in behaviour. That brings the page from 505
lines to 492.

## Checks

- `scripts/check/phone-screens.mjs` (in `npm run shell:check`) covers `#personnel`. A screen with no action row is
  checked for its scroll alone: the page does not scroll, and the body scrolls to its end. This is the same code as in
  #446, which adds Home.
- `tests/career/personnel-screen.test.mjs` covers the structure, the head, the hero, the grid and that the CSS uses
  tokens only.
- The page stays lazy. Home's first paint is unchanged at 249.1 KB.

## Questions for the owner

None.
