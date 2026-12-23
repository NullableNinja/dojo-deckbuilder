# Screens: the match top on tablets (Dec 23, 2026)

Three route-shell items from L15's mat audit, passed to Screens by the lead on Dec 22.

## SN-157: the match's pull tab takes no height and steps aside under dialogs

In a live match the top bar folds to one pull tab, DESK, hanging from the top edge (`app/shell/shell-top.tsx`).

1. **The tab drew above the mat's dialogs.** It drew above the dimmed Acquisition Desk and the Fight log, covering
   the Fight log's close button on a tablet. The tab sits in the shell's top bar (z-index 50, the page's stacking
   context), while the mat's scrims and dialogs (70 and 80) live inside the mat's own stacking context, so no
   z-index inside the mat can reach over it. Now, while a dialog or sheet is up over the mat, the tab hides and its
   bar goes `inert`. That covers any overlay holding the shell, or any `aria-modal` element, which is the "Your
   decision" sheet's case (`useShellOverlay`). Then it is out of sight and out of the tab order. The Desk the tab
   opens keeps it, lit as before.
2. **A 10px strip sat above the mat on both tablets.** The match bar was 10px of stage colour above the mat. It now
   takes no height. The tab still hangs from the top edge, over the mat's first row, as designed.
3. **The page scrolled on the mat at 1180x820.** The view stage ended at 824 of 820: the 10px strip plus a mat
   sized to the window. Without the strip it ends at 814, and the page does not scroll.

Measured on the built site (veteran save):

| | before | after |
|---|---|---|
| 820x1180: strip above the mat | 10px | 0 |
| 1180x820: strip above the mat | 10px | 0 |
| 1180x820: page scroll | 4px | 0 |
| 820x1180, Fight log open: the tab | visible, over the scrim | hidden and inert; back after Escape |

The audit also saw the tab overlap the new player's "Basic Table" banner text on a tablet. With the strip gone, the
banner's label sits at x 24–103, and the tab at 360–460 (820 wide) and 540–640 (1180 wide): they no longer meet.

Phones are unaffected: the phone mat hides the shell's top altogether (`app/mat/phone-mat.css`).

## Not fixed here: the new player's mat at 1180x820

A new player's mat (the Basic Table) at 1180x820 still scrolls 11px. Its own content is about 831px tall: the mat's
grid outgrows the window, and the hand's cards peek below it. Clipping the frame would hide that content, so this is
the mat's layout to fit. It is for the mat lane.

## First paint

Home's first paint is 242.7 KB against main's 242.6 KB: +59 bytes gzip, the `MatchTop` component in the shell, where
the top bar has to live.

## Checks

`tests/shell/match-top.test.mjs` covers the bar's zero height, the tab still hanging from the edge, and the tab
stepping aside (hidden and inert) under a dialog.

## Questions for the owner

None.
