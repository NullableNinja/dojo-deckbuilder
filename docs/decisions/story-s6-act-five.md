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

## S6-4. Act V's key line, part two: Ink Fist, Doodle and Tia

| Case | Goal (simulator) | Echo | Boss | Elite | The reveal at the fight | New name |
|---|---|---|---|---|---|---|
| **In Permanent Ink, Against Orders** (Ink Fist, ch-016-1) | `exact`: land on the signing desk (46%) | the Monk's register flag | the Blurred Monk, 11 HP | Venue Val, 20 HP | He signs one true statement, his own mistakes included. A signature proves presence, not consent; a pressed-through carbon can be told from a deliberate stroke. Sensei's counterpart (Act II) is a real stroke, but its back shows a printed grid and "authorized by": some kind of service form, nobody knows which. | none |
| **Please Do Not Erase Me** (Doodle Bopper, ch-010-1) | `avoid`: one lap without stopping at an eraser cart (53%) | Ink Fist's verdicts flag | Ink Fist, 24 HP | Punchline Pete, 20 HP | In the locked copier's feed path: his first sketch, and the roof agreement's scorched first page. Its recital of WX-19 (Schedule A, in print only) and a margin note give the landlord 15% of recoveries. The front office logged the original as burned, which is why it fears originals. Ducktape reads the note twice. | **Lord Leasehold** (AV5-3), spoken once in Ida's line |
| **No VIP Entrance to a Broken Nose** (Tia Three Gates, ch-038-1) | `deliver`: the toll booth's template to the Board (51%) | Doodle's brand-standard flag | Doodle Bopper, 13 HP | the Rebooter, 16 HP | The template is a floor plan of the Dojo as rented units, captioned "Premises reverting per cl. 12", with a carbon of **Clause 12** stapled behind it. If the license lapses, everything goes to Foldwell, and the Board's rulings lapse with it. Pete's press release makes sense. | **Clause 12** (AV5-3); Plan 2 and the unit name stay in print |

- **AV5-1, in Tia's won scene.** Under the plan is the 999th rejection slip for the Dojo's renewal ("Rejected: creased"). Ida files the renewal herself, by hand: the thousandth filing. That is her Act V beat, with Lin's ruling as its first half.
- **AV5-5.** The Agent's name is on the floor plan's tenant list, "assignable under cl. 12": a found object. Tia hangs the spare side key on the front-desk hook.
- **The act page.** "Act V filed" has four lines, then "Act VI: coming soon". It is tested, and no other Act V key case files it.
- **The docket.** With Act V's key line filed and its side cases staged, Home and the receipt say "Act V side cases and Act VI: coming soon" (S5-1's rule).
- **Hand-offs.** The Monk → Ink Fist → Doodle → Tia. Tia's case points at the side cases (Paper Crane, Margo), which are still coming soon, so it hands off to nothing.
- **Stage cue.** One stale Classic acting cue (`ch-016-1.mid`) is removed from `stage-acting.json`; the new case doesn't stage Lin there.

## S6-5. Balance (PR 2)

**The Auto floor check:** 0 cells under their floor, 0 known, and the odds are refit. One 8-seed miss (Doodle's boss, 75%) cleared on 40 seeds (lowest bout 90%).

| Case | Bout | HP | Auto mean (40 seeds, 80 runs) | Worst bout | Hand proxy |
|---|---|---|---|---|---|
| Ink Fist | Boss: the Monk | 11 | 98.0% | 32/40 | n/a |
| Ink Fist | Elite: Val | 20 | 78.0% | 18/40 | 68.1% |
| Doodle | Boss: Ink Fist | 24 | 97.7% | 35/40 | n/a |
| Doodle | Elite: Pete | 20 | 81.2% | 18/40 | 74.6% |
| Tia | Boss: Doodle | 13 | 98.1% | 35/40 | n/a |
| Tia | Elite: the Rebooter | 16 | 80.8% | 24/40 | 69.8% |

- **The Monk is a strong boss for Ink Fist.** At 20 HP a floor-run bout read 63%, at 16 two bouts were under 75%, and at 13 one sat at exactly 75%. At 11 every floor-run bout passes after confirmation.
- **Doodle is a strong boss for Tia.** At 20 HP a floor-run bout read 63%; it is at 13.
- **Val** read 59.7% at 28 HP and is at 20; **the Rebooter** read 70.8% at 20 and is at 16; **Ink Fist** read 100% as Doodle's boss at 20 and is at 24.

**Pay pin.** It moves from 31 chapters, 698 slots, first play 27,063 (31.8%) and ceiling 452,834 (532.7%) to 34 chapters, 761 slots, first play 29,682 (34.9%) and ceiling 494,022 (581.2%). That is +9.7% and +9.1%, over 5%, so the Economy lane checks it. #657's act-budget test passes. SSP-3 is restated and the pin updated.

## S6-6. Act V's side cases: Paper Crane and Margo

Both open with Lin's case, after Act IV's key line. So they lean only on Acts I–IV's key lines: Clip's flag from Act II, Karen's from Act I and Clause 9 from Act II. Neither leans on an Act V key case, and neither adds a new name. Each follows the side-case rules:
- it adds an annex to the act's rulings and gates no reveal;
- it has 18 events of its own (12 first-run, 6 replay-only);
- it pays 8 Gold Stars on first clear and 6 on the arc (the Classic arcs said 4).

| Case | Goal (simulator, 400 runs) | Echo | Boss | Elite | The reveal |
|---|---|---|---|---|---|
| **The Thousandth Rejection** (Paper Crane, ch-027-1) | `collect`: 3 of the 4 creased forms (53%) | Clip's sealed-paragraph flag | Mr. Clip, 11 HP | the Rebooter, 16 HP | The Board reads all four applications folded. Every box is filled in. Annexed: a document may change shape without becoming invalid, and Crane's application is accepted, creased. Clip mentions as an aside the slip he was told to clip to the Dojo's renewal "for the nine hundred and ninety-ninth time" (AV5-1). |
| **Form A, Form B, Bite Me** (Margo Two-Forms, ch-022-1) | `underRolls`: reach Karen within 14 rolls (38%) | Karen's Bobby flag | Coach Karen, 24 HP | Knuckleton, 18 HP | Each bill cites Clause 9's "any registered party", so two forms count as two parties. Annexed: duplicate enrolments are Clause 9 doubling; one person, one record, any number of forms. Margo's folded sheet, two seals and one signature, goes in Ida's drawer. |

- **Lines in Tia's case (AV5-1).** Two Night Book lines in Tia's won scene, each behind one side case's world flag, and neither gates anything. After Margo's case, Ida files the thousandth renewal "folded the way Margo folds hers". After Crane's, she notes the application "went in creased", which the Board has accepted before.
- **Crane's goal.** On the Classic board, three witness tiles read 21% in the simulator, under the 22–58% band. A fourth tile (t20, the same four as the Act IV collect cases) brings it to 53%. The goal stays three, so the line reads "3 of the 4".
- **Hand-offs.** Tia's case now points at Paper Crane's, and Crane ↔ Margo is the teaser ring. Once both are filed, they point at nothing.
- **The docket.** With Act V whole, Home, the receipt, the act page and the arc-complete sheet say "Act VI: coming soon" (S5-1's rule, in #706's shared words).
- **Retired chapters.** ch-027 and ch-022, chapters 1–4, are archived in `docs/story/archive/act-five/`. Chapters 2–4 are removed with their boards, landmarks, art sources, stage cues and copy overlays.

## S6-7. Balance (PR 3)

**The Auto floor check:** 0 cells under their floor, 0 known, and the odds are refit. Six 8-seed misses all cleared on 40 seeds; the new one is Crane's boss, whose lowest bout is 85%.

| Case | Bout | HP | Auto mean (40 seeds, 80 runs) | Worst bout | Hand proxy |
|---|---|---|---|---|---|
| Paper Crane | Boss: Mr. Clip | 11 | 95.2% | 33/40 | n/a |
| Paper Crane | Elite: the Rebooter | 16 | 78.9% | 12/40 | 71.0% |
| Margo | Boss: Coach Karen | 24 | 96.0% | 31/40 | n/a |
| Margo | Elite: Knuckleton | 18 | 86.8% | 26/40 | 84.5% |

- **Sentry Bobby was Crane's first elite.** He read 40.3% at 18 HP and 64.5% even at 10. The Rebooter replaces him, as in Tia's case.
- **Clip is a strong boss for Crane.** At 18 HP five bouts were under 75%. At 13 the floor runs' confirmation left two bouts under 85% (lowest 80%). At 11 every confirmation bout passes (lowest exactly 85%). At 10 the lowest bout read 82.5%, so the reading is noisy this close to the line.
- **Karen** read 96.0% at 24 HP and 91.0% at 30, with five bouts under 75% at 30. **Knuckleton** read 75.3% at 22 HP.
- **Auto against hand.** Margo's elite is within 2.3 points of the hand proxy. Crane's is 7.9 points above it, a narrower gap than PR 2's elites (10–11 points).

**Pay pin.** It moves from 34 chapters, 761 slots, first play 29,682 (34.9%) and ceiling 494,022 (581.2%) to 36 chapters, 803 slots, first play 31,428 (37.0%) and ceiling 521,481 (613.5%). That is +5.9% and +5.6%, over 5%, so the Economy lane checks it (AT4-6). SSP-3 is restated and the pin updated.

**Act budget (#657).** Act V is whole: 8 live chapters, first play 6,984, 8.22% of the curve against its 8.5% budget. The planned docket stays at 43.1%. tests/career/story-act-budget.test.mjs passes unchanged.
