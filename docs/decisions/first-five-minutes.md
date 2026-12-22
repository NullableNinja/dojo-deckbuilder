# First five minutes (lane L15)

How quickly a brand-new player reaches a won, hand-played bout, and the presentation calls made to shorten it. The
background is the x-factor study's "Gaps the research flags": Orientation and the Dummy bout should get there in a couple
of minutes, one-thumbed, in both themes. In the main log's columns; the lead folds them into docs/owner-decisions.md.

The path, read from the code: a new save opens on Home, whose lead is Orientation Day (`app/home/home-lead.ts`,
`needsOrientation`). "Fight the Dummy" starts the first-match spotlight tour (`content/tours/first-match-second-printing.json`)
on the seeded match against the Crash Test Dummy, after a face-off. That match is the Dummy bout and the first win.

| # | Decision | Detail and reason | Who | Status |
|---|---|---|---|---|
| F5-D1 | On Orientation Day's mat the tour speaks through a coach strip, not the guide's paper note | The note was 135 to 278px tall at 390x844 and covered the hand on 9 of 13 steps and the dock's buttons on 4. The strip is one row of portrait, "Step n of m", More, Pause and Skip tour (all 44px), then the action in one bold line and the lesson in quieter ink, cut to three lines. It stands on the dock's buttons (`placeCoach`, `app/learn/tour/spotlight-geometry.ts`), so it covers only the dock's own prompt line, and moves to the top edge when it would cover a lit control. The Forge's how-to keeps the note. | Claude (L15), lead-approved scope (Dec 22) | Done |
| F5-D2 | Explain steps fold into the next do step: the player does the thing instead of pressing Next | `TourRunner` with `fold` (the mat only). An explain step followed by a do step is that step's lead-in: the do step's control is lit at once, the lesson shows as the strip's second line, and doing the thing passes both. Nothing is removed from the tour file and no step id changed. A lead-in whose do step is not on offer still shows alone, with Next, so it is never skipped unread. Folded lead-ins take no slot: "Step n of 10" instead of 13. | Claude (L15), lead-approved scope | Done |
| F5-D3 | Where each folded lesson now lives | `welcome` (HP and the goal, in the guide's own words): the lesson line of `initiate`, Step 1, with both HP bars still ringed. `damage` (Card + ATK − DEF = damage): the lesson line of `wild-swing`, Step 4, with the clash result still ringed, until the player picks Wild Swing up. `belt` (XP and Belts): the lesson line of `finish-turn`, Step 8, with the Belt tab still ringed. Each is also in More, in the lit control's description and in the step's live announcement. | Claude (L15) | Done |
| F5-D4 | Four do steps get a brief: `initiate`, `to-ascend`, `buy`, `finish-turn`, in both printings' files | The strip's action line is a step's brief. These four had none, so the strip would have shown their whole text in bold. Each brief keeps the step's concept: "Your turn starts in Initiate: press Start attacking.", "Fighting done: press Done · Upgrade to go shopping.", "Buy Margin Cutter: it joins your discard pile." (Certified Palm Stamp on the First Printing), "Press End turn: Hide draws you a fresh seven." Their full text is unchanged. `tests/learn/first-match-tour.test.mjs` requires a brief of at most 60 characters on every do step. | Claude (L15) | Done |
| F5-D5 | The tour's measuring and its two note styles move out of `spotlight-overlay.tsx` | `spotlight-measure.ts` finds the lit controls and places the note or the strip; `tour-notes.tsx` draws the guide's note and the coach strip. The overlay's step component went from 165 lines to 80. Behaviour is unchanged for the Forge. | Claude (L15) | Done |
| F5-D6 | Mat CSS stays inside its ratchet | The strip's rules share the note's paper, border and shadow; four selector lists in `spotlight.css` became `:is()` lists with the same specificity. The mat's CSS is 84,161 bytes gzip against its recorded 84,178. | Claude (L15) | Done |

## The lead's calls on the remaining friction (Dec 22)

| # | Decision | Detail and reason | Who | Status |
|---|---|---|---|---|
| F5-D7 | The hit moment keeps its length on Orientation Day | Decision 153 (the owner's "no flashes" rule) stands; no beat is shortened for the tutorial. | The lead | Decided |
| F5-D8 | Every line Orientation Day shows is at most 20 words; the detail moves behind More | Lines over 20 words were trimmed in both printings' files (the guides' welcomes and counters, damage, Wild Swing, Practice, buy, Belts, defend, Throw it). What they gave up is in a new optional step field, `more`, which the coach strip shows only under More and the screen reader reads with the step (a folded lesson's `more` comes along with it). Every concept stays taught. `tests/learn/orientation-first-five.test.mjs` caps every visible line. | The lead; copy by Claude (L15) | Done |
| F5-D9 | Wild Swing on turn 1: not changed, stopped as asked | It cannot be done in the tour alone. Kept off turn 1 by the tour (its step moved to round 2), the scripted Market buy is no longer affordable: Wild Swing's "Gain 1 Focus" pays for it (the tour's `expect.firstAscendFocus` is 4). The Dummy also survives round 1 at 1 HP. Wild Swing cannot "come later" either: Hide discards it at the end of turn 1, and the match ends on round 2's first attack. Making it work means changing the match block (the deal or the scripted buy), which is a content and economy call. | Claude (L15), reported to the lead | Stopped |
| F5-D10 | Market on turn 2: not changed, stopped as asked | On the golden line the match ends in round 1 (the counter knocks the Dummy out). Off it, the match ends in round 2's Yell, and Ascend comes after Yell, so a turn-2 Market is never reached. It would need a tougher Dummy or another deal (the match block), adding a round to the tutorial. | Claude (L15), reported to the lead | Stopped |
| F5-D13 | Instead of moving Wild Swing or the Market: Orientation's two sheets get a strip line naming what to tap, with only that option lit | The lead's answer to F5-D9 and F5-D10: the deal, the Dummy and the turn order stay as they are. On Wild Swing's bonus sheet the strip says "Pick Gain 1 Focus: it pays for your Market buy." and only that option is lit (focus lands on it). Before, the whole sheet was lit. Each sheet option now carries a spotlight hook (`data-tour="choice-option"`, its engine id as the value); the tour file names the option by value (`"0"`), the way a card is named, so no app code names a card or option. On the Market the strip says "Buy the highlighted card, Margin Cutter." (Certified Palm Stamp on the First Printing), and the scripted card's Buy is the one lit, as before. Outside Orientation the sheets draw the same: the hooks do nothing without a tour. | The lead; built by Claude (L15) | Done |
| F5-D11 | Orientation Day's face-off rings its own bell at 1.9 s: both bubbles pop at 0.2 s and the bell waits 1.6 s after they are shown | `FaceOff` takes `brief` (the mat passes it only for Orientation Day); the beat lives in `app/mat/face-off-bell.ts`. Under reduced motion the bubbles do not pop (they are simply there) and the bell keeps the same readable hold. Fight!, Enter and Escape still skip at once. Every other match keeps the 5.2 s ceremony. Presentation only. (Lead review of #393 set the beat; it first shipped as a flat 1.6 s.) | The lead; built by Claude (L15) | Done |
| F5-D14 | The face-off holds its bell while another modal is open, and the mat behind it is inert | Lead review of #393: the 1.6 s bell fired with the Mat menu open, so step 1 opened inside the menu with nothing it could reach, and Escape paused the tour. Now the mat behind every face-off is inert (the menu cannot open over it). The brief bell is also held while any other modal is open (an open `<dialog>` or `aria-modal` element, found by what it is), and runs its whole beat again once it closes. Escape closes that modal and leaves the face-off alone. Checked in a browser: with a modal open for 3 s there is no bell; it rings 1.9 s after the modal closes. | The lead; built by Claude (L15) | Done |
| F5-D15 | On Wild Swing's bonus sheet the unscripted option reads "Orientation picks +1 Focus", is `aria-disabled`, and its number key does nothing | A target may carry `othersNote` (with `value`): the hook's other choices show the note on a paper tag drawn above the scrim (ink on paper, readable in both themes), get `aria-disabled="true"`, and their `aria-keyshortcuts` keys are swallowed while the step lasts. All of it is generic in the overlay, keyed by the tour file. The strip now says "Pick Gain 1 Focus: it keeps the Dummy standing for your Reversal.", and the lesson line says the other reason once: "The other bonus hits harder now; this Focus pays for your Market buy." | The lead; built by Claude (L15) | Done |
| F5-D12 | The initiative tag ("You go first · Speed 3 vs 1") is lit to read at step 1, and no longer read through the scrim | Under the tour's scrim nothing dimmed can reach 4.5:1: in dark, `--pf-muted` on `--pf-surface-raised` under a 68% scrim composites to about 1.6:1; even `--pf-ink` gets only about 2.3:1. In light it's about 2.9:1. So no token fixes it while it is dimmed. The welcome lesson now rings the tag (a look target, `data-tour="goes-first"`), so it shows at its own contrast at the moment it matters: 5.1:1 in dark and 6.3:1 in light, on its existing tokens. The tag lets taps through (`pointer-events: none`), so the spotlight's reach test now uses its nearest holder that takes taps. | The lead; built by Claude (L15) | Done |

## Not decided here (for the lead)

- **Wild Swing on turn 1 and the turn-1 Market** (F5-D9, F5-D10): both need a change to the match block (the deal, the
  scripted buy or the Dummy's HP); the lead kept the match and lightened both sheets instead (F5-D13).
- **Found, not fixed (pre-existing on main): the landscape phone's "Your hand" step.** At 844x390 the Basic Shin Kick
  card sits under its neighbour in the fanned hand: the tour cannot light it, and a tap at its centre lands on the
  neighbour. The probe and the screenshot harness both stop there, on main as on this branch, so the two sheet states
  were shot at the other five sizes only.

## Measured after the lead's review (Dec 22)

Measured at 390x844 with touch, with the pushed #393 (9e737926) and this change run interleaved on one machine. The
probe taps visible controls with a 300–600 ms pause; reading adds the guide's visible words at 230 a minute.

| | Probe time to the win (reduced / motion on) | Taps | Next taps | Words read | First card |
|---|---|---|---|---|---|
| #393 as pushed, light | 24.8 / 46.1 s | 18 / 17 | 0 | 283 | 6.5 / 9.9 s |
| #393 as pushed, dark | 25.2 / 42.9 s | 18 | 0 | 283 | 6.9 / 7.1 s |
| This change, light | 25.2 / 45.6 s | 18 / 17 | 0 | 283 | 6.9 / 9.8 s |
| This change, dark | 24.8 / 44.6 s | 18 | 0 | 283 | 6.5 / 8.2 s |

The beat change (1.6 s to 1.9 s) is inside the run-to-run noise. With reading time, a new player needs about
**1.7 min (reduced motion) to 2.0 min (motion on)** to the first win. The 17-tap runs are the ones where the face-off rang
its own bell before the probe tapped Fight!.
