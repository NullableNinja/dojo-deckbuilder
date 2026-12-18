# Decisions: story/retention (Story lane, overnight mobile push)

The lead asked, through the owner's marketability lens: on Story's chapter-end and act-end screens, is there a clear "next", with a reason to come back? Examples are a next-case teaser, an unlocked fighter, or Merit filed. This file is the audit, what this PR builds (no economy change), and what it only proposes.

## Audit (Act I, a 390×844 phone, light and dark, Dec 18)

| Screen | Clear next? | Reason to come back? | Before |
|---|---|---|---|
| Case result, won (every Act I case is one chapter) | Yes: "Arc complete" | Gold Stars "for the Forge"; Career Merit row; "Next on the docket"; Department Bulletin when the world changed | The button sat below the fold (fixed in #236, FR-1) |
| Case result, lost | Yes: "Try again" | "Your next try starts with N XP and a spare uniform, and a Gold Star shard is filed" | The button sat below the fold (fixed in #236) |
| Arc complete: Parry | Yes: "Meet Master Bento Blitz" | Next lead with portrait, arc title, teaser, "Crossed Paths" stamp; Gold Stars | Good |
| Arc complete: Bento, Carl, Steve | **No.** Only "Back to the Saga" and "Forge" | Gold Stars only; no word of who is next | The arcs had no `next` hand-off |
| Arc complete: Karen (the end of Act I) | **No.** Only "Back to the Saga" and "Forge" | Nothing said that Act II had just opened six arcs | No `next`, and no act-end moment exists |
| Unlocked fighter | — | Story lends fighters ("Story loan") and unlocks none; side cases are designed to pay a Witness (rebuild §6), not built yet | — |

## Built here (content and presentation; no economy change)

| ID | Decision | Why |
|---|---|---|
| RT-1 | Every Act I case now hands off to the next case on the key line. Bento → Carl, Carl → Steve, Steve → Karen, and Karen → Sentry Bobby (the first Act II arc in Saga order). Each uses `arc.next` with the target arc's own tease as the teaser. A hand-off is never offered once its target is complete | The arc-complete screen's "Meet …" with a teaser was already the best "next" in Story, but only Parry's arc had one. Using the arcs' canon teases needs no new copy. Karen → Bobby also sets up Bobby's answer to her choice (S1-22) |
| RT-2 | The arc-complete screen says when the completion opened an act: "Act II is open · 6 new arcs on the Saga." It sits on a brass certification line. The engine's `actsOpened` reads the act gates from the spine, before and after | The end of an act is the biggest "come back" beat in the Saga, and it passed silently |

## Proposed, not built (needs another lane or an economy call)

| ID | Proposal | Needs |
|---|---|---|
| RT-P1 | **Witness reward on side cases.** "Bento will stand in your corner for one bout." Show it on the arc-complete screen and on the Personnel File, as rebuild §6 designs | Rules/economy (a Witness is a bout effect) |
| RT-P2 | **Forge nudge with a number.** Change "+8 Gold Stars for the Forge" to "+8 Gold Stars · Auntie Parry's next upgrade needs 12 (8 of 12)", so the stars have a visible goal. The Forge button then opens Parry's upgrade | Economy lane: the Forge's costs are its data |
| RT-P3 | **Built** (lead go-ahead): when a completion opens a new act, the finale opens on Ida's Night Book page for the act it closed. It has the title, up to four lines from the act's own cases and a brass Filed stamp, then a docked Continue on to the arc complete screen. The words are package data (`saga.actPages`, written in the import's hand plan so `story:import` keeps them), checked by `story:check` | Copy from the Act I cases' own canon; no new art (the stamp is CSS). An act title card can still follow, if canon wants one |
| RT-P4 | **Home's next-session line.** After an act opens, Home's "Next on the docket" says "Act II is open: Sentry Bobby's arc" instead of the first chapter's title | Home lane (the docket line is shared) |
| RT-P5 | **Dock the arc-complete actions on phones,** as FR-1 does for the result. At 390×844, "Meet …" sits at the fold (716–766px), and Forge and "Back to the Saga" sit under the bar | Story, after #236 lands, so the two docks share one rule |
