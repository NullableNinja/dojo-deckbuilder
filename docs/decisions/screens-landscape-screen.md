# Screens: phone screens on their side (Dec 22, 2026)

From the lead on Dec 22. Mobile-2 measured that every phone screen page-scrolled on a phone held sideways (Play
370–530px, Daily 1868px at 844x390), because `PF_SCREEN_QUERY` was upright only. The brief: give the primitive a
landscape layout in one PR, so every PfScreen route inherits it. It should have a compact head, the body scrolling, the
action row always visible, 44px targets kept, both themes, and phone-screens coverage at 844x390 and 915x412.

## SN-155: one decision, made once, upright or sideways

- `PF_SCREEN_QUERY` now also matches a phone on its side:
  `(max-width: 760px) and (min-height: 501px), (max-width: 1099px) and (max-height: 500px) and (orientation: landscape)`.
- **The screen marks itself.** `PfScreen` sets `data-screen` while it is one. `app/ui/pf-screen.css` keys every rule
  on that mark instead of repeating the media query. The routes' own screen rules key on the mark too, or on the
  route's `is-screen` class (set from `usePfScreen`): the Series tab, the Library, the Pack Counter, the Ladder pick,
  the Forge's fighter upgrade, Boss Blitz cases, Play and the Daily Bout. Rules that are really about an upright,
  single-column layout keep a width query: the Pack Counter's one-column hero, and Today's memo fold. The Story board's
  own upright query is not a PfScreen, so it is untouched.
- **Sideways layout.** Gaps tighten to 6px. The head's parts share a line and wrap only when they must. The action
  row stays whole, with 44px targets. The page around a screen gives it room: little top margin, the folder pager's
  "2 of 6" line steps aside (its arrows stay), and the folder panel's top padding tightens.
- **The least body.** A screen falls back to the page flow (the action pinned, still always visible) when its body
  would be under 140px. On its side the floor is 96px: about 300px sits between the bars, and a 96px body still
  scrolls usefully.
- **One phone layout query.** `PHONE_LAYOUT_QUERY` (≤760px, or a phone on its side) is for controls that switch to
  their phone form wherever a screen can be. The Library's filters use it as one query, so a turn never renders the
  wide filter row for one frame and drops the open Filters sheet.
- **Boss Blitz (after the UX desk's review).** Its `compact` covers a phone on its side at any width, and the panel
  carries an `is-compact` mark from that same query; the compact styles key on the mark (`:where`, so they weigh what
  the 860px width query gave them), never on a second width query. That mismatch left 915x412 in the compact layout
  with none of its styles. On its side the briefing is not a screen: there it had no room and fell back to the flow,
  where the screen's markup broke the designed two columns (Boss art beside the case and Start) and Start sat over the
  title. So a phone on its side keeps those two columns at every width (`SIDEWAYS_PHONE_QUERY` in pf-screen.tsx), and
  phone-screens lists `#cases` with `sideways: false`. At 844x390 and 667x375 it is pixel-identical to main; at
  915x412 it changes from the wide layout to the same two columns.
- **Series filters.** Sharing one row, the four filters keep a 44px minimum width (All and Foil were 35 and 38px).
- One Library rule never applied: `.library-screen .sp-head { margin: 0 0 6px }` always lost to the printing page's
  `.sp-page.is-embedded .sp-head`. Keyed on `[data-screen]`, it would have won and moved the upright grid up by 4px,
  so it is removed. The upright shots are pixel-identical again.
- The two page flags the shell sets for screens (app/shell/page-flags.ts) now name the active screen:
  `pf-screen` is `.pf-screen[data-screen]` and `flow-screen` is `.pf-screen[data-screen][data-fit="flow"]`. A
  passed-through PfScreen on a tablet no longer raises them; they used to sit behind the upright query instead.

## SN-156: one tree, so a turn keeps what is open

The review of #511 and #513 found that pages switching between a fragment and `<PfScreen>` remount on a turn, which
closes an open sheet. Now that a phone on its side is a screen too, turning a phone never crosses the line between
screen and page. PfScreen also passes through off a screen, so the Pack Counter and the Ladder pick render it in both
layouts: the counter and the roster stay mounted when a window changes. Settings and the Wardrobe do the same in their
own PRs (#511, #513).

Not converted, with the reason:

- The Series tab and the Library's wide layouts order their parts differently (a series rail and preview; the heading
  before the filters). One tree would change tablet and desktop. A phone's turn no longer crosses the line, so only a
  window resized across 760px would remount them.
- Today/Daily is Mobile-2's, mid-rebuild (#512).

`phone-screens.mjs` opens the Library's Filters sheet upright, turns the phone to its side and back, and checks that
the sheet is still open both times.

## Where it stands sideways (844x390)

- **Fit as screens:** Play, the Card Library, and the Forge's fighter upgrade.
- **Fall back to the flow, the action pinned and visible:** the Collection's Packs and Series tabs, the Ladder pick,
  and the Daily Bout. Their pages put tall heads above the screen: the Collection's score row and six-tab strip, the
  Ladder's variants and record strip, and Today's head and tabs.
  Each needs its own sideways head, one line for the title and tabs. A generic "head beside tabs" rule squeezed the
  tab strip on the Collection, so it is left to each route. These are follow-ups, one per route.
- In the flow fallback a page shows its screen layout and the page scrolls. For the Series tab that is the whole
  binder page instead of the eight-card preview (4842px to 13496px long at 844x390); the Collection, the Ladder and the Daily Bout shrink. Those routes' sideways heads (above) are what turns
  their flow into a fitting screen.

## Checks

- `scripts/check/phone-screens.mjs`: `SCREEN_SIZES` adds 844x390 and 915x412. The stretch check compares upright and
  sideways apart (a phone on its side has its own page margins). The turn-with-a-sheet check is new.
- Tests: `tests/ui/pf-screen.test.mjs` covers the query, the mark, the sideways rules and the floor. Route tests follow
  the moved selectors, and the ladder test reads the live `:has()` rule instead of the dead body attribute.

## Questions for the owner

None.
