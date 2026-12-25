# Story S6: Act V

Act V ships in three PRs under the approved outline (`docs/decisions/story-act-five-outline.md`, AV5-1..7):
1. Lin, Boo-Fu and the Monk;
2. Ink Fist, Doodle and Tia, with the act page;
3. the two side cases.

The rules of Acts II–IV carry over:
- every fighter is introduced on first appearance;
- one perspective line;
- at most one new name per case;
- the reveal comes at the fight, and the narrator resolves nothing;
- canon order for every reference;
- no junior is ever a Carbon;
- Ida's act beat lands in a key case.

## S6-1. Act V opens on its first three key cases

- **What is live.** `actStatus.V` is live, with only Lin's, Boo-Fu's and the Monk's arcs. Ink Fist, Doodle, Tia, Paper Crane and Margo stay coming soon, so the docket still calls Act V coming soon once these three are filed (S5-1's rule).
- **Hand-offs.** The Belt Collector's case now hands off to Lin's first and its side ring after, as Clip's did into Act III. Lin's hands off to Boo-Fu's, and Boo-Fu's to the Monk's. The Monk's names Ink Fist's, which is still coming soon, so it hands off to nothing.
- **The act pages.** Act IV's page now sends the player on into Act V, and that is tested. Act V's page comes with PR 2.
- **Retired chapters.** ch-021, ch-004 and ch-003, chapters 1–4, are archived in `docs/story/archive/act-five/`, and chapters 2–4 are removed with their boards and overlays.

## S6-2. The three cases

| Case | Goal (simulator) | Echo | Boss | Elite | The reveal at the fight | New name |
|---|---|---|---|---|---|---|
| **The Library Is Not a Mausoleum** (Librarian Lin, ch-021-1) | `deliver` (AV5-2): carry the restricted manual from the burn queue to the reading room (51%) | the Belt Collector's crate flag | the Belt Collector, 22 HP | **the Archive, Now Upright** (Act V's act elite) | The destruction order's routing stamp says Room 6. Lin's founding rule: the original outranks the copy. Ida asks whether her diary counts, and Lin answers: "A first-hand record is an original." The Minutes enter it. | none |
| **Death Is Not a Valid Mailing Address** (Boo-Fu, ch-004-1) | `hold`: don't fall below 23 HP before Lin's bout (47%) | Miss Direction's envelope flag | Lin, 20 HP | Miss Direction, 22 HP | The waiver is pressed and dated in his own hand; the notice is a copy of a copy. The Board rules that every original outranks its copy. His origin stays unknown. | none (Boo-Fu is a fighter, introduced here) |
| **The Man Who Missed His Own Hearing** (the Blurred Monk, ch-003-1) | `underRolls`: reach Boo-Fu's bout in 14 rolls (37%) | Boo-Fu's notice flag | Boo-Fu, 18 HP | Mr. Clip, 24 HP | The Grand Reopening photograph, stamped 18:41: a sleeve, a half-filled clipboard and an insurer's badge at the door, an hour before the fight. Duplicate registrations of one person are void, and the Agent's Form B is struck. | the Grand Reopening (the photograph) |

- **Found objects (AV5-5).** The Agent's two enrolment forms are found in the register in the Monk's case, and Form B is struck; there are no numbered record lines.
- **What stays locked.** Lee and 19:52, WX-19's pre-filling, Room 6's inside, the scorched page and Clause 12. A missing restricted manual (Lin's last replay-only event) is a seed only.
- **The rules.** Each case has 18 events (12 first-run, 6 replay-only), and each story stop shows four boxes or fewer. No six-word line repeats across live cases.

## S6-3. Balance

**The Auto floor check** (seeds 1–14, then the 40-seed confirmation): 0 cells under their floor, 0 known. The odds are refit. Act V gets Act IV's floors (`rules.autoFloors.byAct.V`).

**40-seed readings** (80 runs):

| Case | Bout | HP | Auto mean | Worst bout | Hand proxy |
|---|---|---|---|---|---|
| Lin | Boss: the Belt Collector | 22 | 98.1% | 35/40 | n/a |
| Lin | Elite: the Archive | n/a | 100% | 40/40 | n/a (AV5-6) |
| Boo-Fu | Boss: Lin | 20 | 98.5% | 34/40 | n/a |
| Boo-Fu | Elite: Miss Direction | 22 | 80.2% | 21/40 | 77.8% |
| Monk | Boss: Boo-Fu | 18 | 98.9% | 36/40 | n/a |
| Monk | Elite: Mr. Clip | 24 | 82.4% | 28/40 | 77.4% |

- **Lin's boss.** The Belt Collector at 18 HP read 100% on the floor check, so he is at 22.
- **Boo-Fu's case.** Lin at 18 HP read 99.1%, so the boss is at 20. Miss Direction read 98% at 20 HP, 75.7% at 24, 70.3% at 26 and 60.5% at 30, so she is at 22.
- **The Archive** is the known Boss Blitz ceiling miss (AV5-6; S4-1, S5-6). It is re-measured after Bosses V3.

**Pay pin (AV5-7, AT4-6).** It moves from 28 chapters, 635 slots, first play 24,444 (28.8%) and ceiling 411,645 (484.3%) to 31 chapters, 698 slots, first play 27,063 (31.8%) and ceiling 452,834 (532.7%). That is +10.7% and +10.0%, over 5%, so the Economy lane checks this PR. #657's act-budget test passes with these cases. SSP-3 is restated and the pin updated.
