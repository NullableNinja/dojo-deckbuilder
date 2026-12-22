# Decisions: "Your call" stops in Standing Orders, Ask me on boons (lane L15, x-factor proposal 8)

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

No rules, reward or pay change. Boons already deal a pick of three (`offers: 3` in content/field-test.json, dealt by
`dealFinds` in engine/ladder/run.mjs). A pick made at the new stop is the same take a person's tap has always made
(`takeOffer`, filed as the player's choice by `directLadderChoice`), so it pays and counts exactly as a hand pick at a
boon does today.

| ID | Decision | Why |
| --- | --- | --- |
| — | The switch is one row of data, `ask-boon` in `autoContinue.stops` (content/field-test.json), next to `rare-find`, labelled "Ask me on boons", with `askAt: "boon"`. Its title and text are in `STOP_WORDS` beside the rare find's. | A sibling of the rare-find stop on the orders' generic path: `decide` reads the row's `askAt` stop kind, never a boon, card or fighter ID. `validateAutoContinue` refuses an `askAt` that is not a free offer stop (a boon, the Supply Closet or a vending machine). |
| — | **Default: off.** | Every optional stop that shapes the run (before a boss, before an elite, a rare find, a grudge match, a fork) defaults to off; only the two safety stops (HP below the line, a Spare Uniform used) default to on. Off also keeps pure-Auto players, and every run and digest recorded today, exactly as they are. |
| — | Switched on, the chain halts at **every** boon, even one the player pressed Auto-continue on, as the incident order "ask" does. The stop card has no Auto-continue button: the player picks, or takes it from here. It is checked before the rare-find stop, so one boon never hands back twice. | Pressing Auto-continue acknowledges the stop it is on, and the chain picks up again after an answer by acknowledging the next stop. With an acknowledged stop passing the switch, a boon straight after a boon (two in a row happen: stops 102 and 103 of the seed-7 walk) would go to the orders. Making it the player's call every time keeps "every boon" true without touching app/mat/use-auto-continue.ts. To let the orders pick, switch it off. |
| — | After the pick the chain picks up again by itself (`RESUMES_AFTER_ANSWER`, derived from the rows with `askAt`). | The rare find's and the fork's behaviour. |
| — | Handed back, the offers are the stop card's choice (StopCard `children`, as the fork's route cards are), placed **right under its heading**, before the card's words; the stage below shows the stop without them. On a phone (the Ladder's compact layout: up to 860px wide, or a landscape phone) they fan up as cards and a tap takes one at once; wider screens keep their row of three, which already takes on a tap. When the card opens it scrolls to the top of the screen (clear of the shell's bar), its heading focused. On a phone held sideways the fan drops its decorative art. | Lead review: the pick must be in thumb reach the moment the stop opens, with no scroll. Measured: all three cards fully on screen and uncovered at 360x780, 360x800, 390x844, 412x915 and 844x390 in both themes. A tap is the pick, so select-then-confirm (the phone's pinned Take button) is one tap too many. Reroll and Leave it stay under the fan. |
| — | The fan is one shared component, `CardFan` (app/mat/card-fan.tsx, card-fan.css), on `fanSlots` from app/mat/hand-layouts.ts: each card's tilt and drop from the mat's classic fan, side by side, never overlapping. `OfferButton` is split out of `OfferCard` (app/ladder/run-offers.tsx) so a fan slot can hold an offer. | No duplication. The Quarterly Review's coaching fan (#370, still open) draws the same arc with its own `.qr-fan` rules; whichever of the two lands second should move the other onto `CardFan`. |
| — | Keyboard and screen reader: the fan is a labelled list ("Pick one reward: choose one") of plain buttons, each named by its offer. The stop card's heading takes focus when the chain hands back, as every stop card's does. Each card is at least 44px. | Buttons, not a radiogroup: a pick acts at once. |
| — | Reduced motion (the system setting or the in-app one): no fan-up animation; the cards are simply there, still tilted. | AGENTS.md. |
| — | The sheet shows the row as a switch: the checkbox takes `role="switch"`, and a pill track at the row's end (drawn as Play's switch, app/play/play-setup.css) slides its knob over and fills ember when on. The words On or Off are for screen readers; the other stops stay checkboxes. | The brief: "Ask me on boons: on / off"; lead review: it should look like a switch. |
| — | `FieldOffers` moves from app/ladder/ladder-stop-panel.tsx to app/ladder/field-offers.tsx; `takeByHand` (the hand take) joins app/ladder/ladder-run.ts. | One module per job, and one take for the list, the fan and the measure. |

## How we measure (no new tracking)

`node --experimental-strip-types --no-warnings scripts/measure/ladder-ask-on-boons.mjs`:

- **Seeded simulation (default).** Whole runs on default Standing Orders with real engine bouts, the switch off and on.
  With it on, the player picks what the orders would have taken. Prints completion both ways, the share of runs with at
  least one hand pick, and whether every run is identical both ways (it exits 1 if not).
- **A device's own records (`--save FILE`, a JSON map of localStorage keys to values).** Completion from the Ladder
  record's `best.runsWon / best.runsFinished` and the career's `field-run:` receipts (`result: "win"`; a run that cleared
  no floor files no receipt). Hand picks from the saved run's `directedStops`, which `fileDirectedChoice` writes for each
  stop chosen by hand. The Ladder keeps only its latest run, so a device can show the hand-pick share for that run alone;
  a share over many runs needs either many devices' records or a per-run count kept going forward, which would be new
  tracking and is not added here.

## Not decided here

- A reload while the stop is open: the stop reason lives in the page's state (as the rare find's and the fork's do), so
  after a reload the boon shows in the stage without the fan and the chain is off; the player's pick works as before and
  Auto-continue starts again from the bout after. One extra tap; left as it is (lead review).

- Other "Your call" stops (the Supply Closet, a vending machine): one more row each with its own `askAt`, if the owner
  wants them.
- Whether an answered stop should stop acknowledging the next one (app/mat/use-auto-continue.ts `begin`): it affects the
  fork and the incident "ask" too, so it is the Ladder lane's call.
