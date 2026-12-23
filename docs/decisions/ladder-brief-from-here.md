# Decisions: reel time on the chain, and Brief or Watch from here (Ladder lane, owner-path pass #6)

The pass found about 8.6 minutes of reels in one climb at the chain's default 2× (a browser estimate, before #411). The
lead's call (Dec 22): no default speed change yet; #411 makes reels about 40% shorter, so re-measure after it lands, and
meanwhile give the player a "Brief from here" button in the chain bar.

Measured with `scripts/measure/ladder-run-reel-time.mjs` (24 seeded whole runs on the default orders, the big moments
off, every other handoff pressed through; each reel timed as the reel times it): 26 bouts a run on average.

| | Before #411 (flat beats) | Now |
| --- | --- | --- |
| A run's reels at 1× | 18.3 min | 9.8 min |
| At 2× (the chain's default) | 9.1 min | 4.9 min (median 5.3, longest 7.1) |
| At 4× | 4.6 min | 2.5 min |
| A bout at 2× | 21.1 s | 11.4 s |

| Decision | Reason | Who | Status |
| --- | --- | --- | --- |
| The chain's default rate stays 2×. | Reels are 46% shorter since #411: a whole run's reels at 2× are now about 4.9 minutes, about 11 seconds a bout, against about 9 before. The lead asked for a re-measure before any default change; this is it, and it does not call for one. | The lead (Dec 22); measured by the Ladder lane | Kept |
| A "Brief from here" button in the chain bar's line (and in the Log drawer where the line is hidden); in Brief it reads "Watch from here". | The player's choice, as the lead asked, without opening the Standing Orders sheet. Its name says what a press does. | The lead (Dec 22) | Built |
| The choice is kept for next time, as the sheet's Watch/Brief is. | One preference, not two: the sheet and the bar show the same view. | Ladder lane | Built |
| A reel on screen when the player picks Brief closes as Skip closes it: its bout files once, as an Auto bout (not watched to its end). | The bout was already played; closing it files it through the one reward door exactly once, and the chain goes on in Brief. A reel left mid-way was never "watched", so it pays as Brief does. | Ladder lane | Built |
| The chain's waiting step restarts when the view changes (`view` joins the loop effect's dependencies). | Without it, the step already scheduled ran in the old view, so the first bout after "Watch from here" played without a reel. | Ladder lane | Built |
