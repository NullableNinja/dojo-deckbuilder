# Story S5: Act IV

Act IV ships in two PRs under the approved outline (`docs/decisions/story-act-four-outline.md`, AT4-1..6): the key line first (Panda, then the Belt Collector), then the four side cases. Act III's rules carry over:
- every fighter is introduced on first appearance;
- one perspective line;
- at most one new name per case;
- the reveal comes at the fight;
- the narrator resolves nothing;
- canon order for every reference;
- no junior is ever a Carbon.

## S5-1. Act IV opens on its key line

- `actStatus.IV` is live. Only Panda's and the Belt Collector's arcs are; the four side cases stay coming soon. Act IV is therefore still the act the docket calls coming soon once the key line is filed (the engine's rule, as in Acts II and III).
- **Hand-offs.** Miss Direction's case now hands off to Panda's, and Panda's to the Belt Collector's. The Belt Collector's case closes the key line and hands off to nothing. In the Saga order, Act IV's key line sits right after Act III's, ahead of the unplayed side cases.
- **What the docket says once the key line is filed (UX review).** With every live case filed and only Act IV's side cases still staged, Home's line and the receipt's "Next on the docket" say "Act IV side cases and Act V: coming soon.", while the act page keeps "Act V: coming soon". Once the side cases ship it reads "Act V: coming soon". The rule is generic, from the data (`engine/story/availability.mjs` `comingSoonPending`: an act already live whose waiting arcs are all `path: "side"`), and one helper words it for both screens (`app/story/story-docket-words.ts` `comingSoonWords`). Tested on a fixture.
- **The act page.** "Act IV filed" has four of Ida's lines from these two cases, then "Act V: coming soon". Act III's page now sends the player on into Act IV. Both are tested.
- **Retired chapters.** ch-015-2..4 and ch-034-2..4 are archived in `docs/story/archive/act-four/`, along with the Classic ch-015-1 and ch-034-1 they replace. Their boards, landmarks, board designs, stage cues and copy overlays are removed. One Act IV deck event required `ch-015-2` won; the importer drops that requirement now that the chapter is gone.

## S5-2. Panda's case, "The Holy Grail Is a Yogurt Cup" (ch-015-1)

**The story.**
- **The opener.** The front office pins a salvage register to the lost-property door, and everything on it says abandoned. Panda is introduced reading it. Coach Karen's whistle is on page one, and she blew it an hour ago. The fear is in Panda's own words: everything says unattended, and every bit of Panda reads that as finders keepers.
- **The mid stop.** It carries one Act I echo: Carl's flag from his case (`world.carl-kept-the-regulars` or `world.carl-found-the-lapsed`) gets one line, about umbrellas he is told he can buy back. Then Ida rings the register's letterhead number and gets hold music and a recording, shown as a transcript: "Your call is important to the Administrator." Clipwell stays off screen.
- **The set piece: Panda gives something back.** Panda empties both cheek pouches and returns each item against the register.
- **The reveal comes after Miss Direction's bout.** The last page of the register has a letterhead "in a typeface Ida has seen before". No trading name is said. "Lot 14: sold. Remit to account -0606." Ida knows the number from the Rebooter's log (Act II, key). The next page lists Lot 22, the Agent's white belt, with one line for each of Steve's flags. Then Carl gives Panda the cracked mug (AT4-3): "No receipt, no terms." The Minutes enter it: a thing freely given is not a cost.
- **No new name.** -0606 was shown in Act II, and lot numbers are labels.

**The goal.** `deliver`: carry Coach Karen's whistle from the salvage crate (t03) to her coat hook (t23). A lost fight drops it. On the simulator it is done 49% of the time (200 runs), the upper middle of 22–58%.

**The elite (AT4-4, revised).** It is Wavey Davey at 20 HP, a plain fighter elite from Act II's key line. The approved elite, Backlog (DDB-BPR-CORE-012), can't play in Story: its profile is written for Boss rules revision 2 and Story's bouts run revision 1, as do the other new profiles 011–014. Madam Misdemeanor's final-boss encounter read 100% on 40 seeds as Panda's elite, over the 95% ceiling. The lead chose to ship a fighter elite now. **Someday:** swap in a Boss Blitz elite once Story can play rev-2/3 boss profiles (Bosses lane). Misdemeanor stays Act IV's act elite in `content/story/story-mode.json`, placed on El Pollo Rojo's unconverted chapter (011-chapter-3, the mascot auction) until the side-case PR. That keeps the act-elite checks as they are.

## S5-3. The Belt Collector's case, "Mint Condition, Morally Damaged" (ch-034-1)

**The story.**
- **The opener.** A crate of revoked belts comes up the back stairs for the Belt Collector, marked first shipment. Some still have knots in. He is introduced unpacking it: each belt has a lot number on a tag and a name sewn under it.
- **The mid stop.** Panda answers the choice from Panda's own case (`world.panda-register-copied` or `world.panda-register-taken`). The mustard-stained belt in his armour stays a set-up: "a name under it I won't read out". Gramma's name and the 20:00 tag wait for Act VI.
- **The set piece: four letterheads on the Corkboard.** They come from earlier cases: four typefaces, four names nobody has said aloud.
- **The reveal comes after Panda's bout.** The sale register slides over the four letterheads: four names, one account (-0606), registered at Room 6. "Seller of record: Foldwell Shared Services. Administrator: D. Clipwell." Ida reads it against the Rebooter's log line by line, every sale matches, and she writes "I work for these people." The Board takes the log into its own custody, and Lot 22 is withdrawn: owner before finder. He returns the belts and keeps his own.
- **Ida's choice (AT4-1).** By morning, upstairs offers her a renewed agency contract with a retention bonus and a confidentiality clause. She declines it and declares both copies of the Night Book evidence. The realization comes once, at the fight, and the end of the act is her choice.
- **One new name: D. Clipwell** (AT4-2). The register is "the sale register" on screen. Room 6 is named but not entered; Joe stays out.

**The goal.** `collect`: 3 belts with a name sewn under the lot number, from four spaces. On the simulator it is done 48% of the time (200 runs).

**The elite.** Coach Karen at 24 HP. The boss is Panda (the brief's chapter 1 fight).

## S5-4. Balance

Act IV gets Act III's floors (`rules.autoFloors.byAct.IV`): no fight or boss bout under 85%.

**The Auto floor check** (seeds 1–14, 8 CI odds seeds, then a 40-seed confirmation of any miss, #629):
- **Panda:** boss 98% (lowest 88%), elite 95%, fights 92–97%, Carbons 95–96%, 14 of 14 won. One fight cell (Carl, lowest bout 75% on the 8 seeds) was re-read on 40 seeds: lowest bout 95%, cleared.
- **Belt Collector:** boss 100%, elite 92%, fights 99–100%, Carbons 100%, 14 of 14 won.
- **The whole check:** 0 cells under their floor, 0 known. The odds are refit.

**40-seed readings** (80 runs; each first-attempt bout on the 8 CI seeds plus 32):

| Case | Bout | HP | Auto mean | Worst bout | Hand proxy (blind agent) |
|---|---|---|---|---|---|
| Panda | Boss: Miss Direction | 22 | 98.7% | 35/40 | n/a |
| Panda | Elite: Wavey Davey | 20 | 80.0% | 23/40 | 74.3% |
| Belt Collector | Boss: Panda | 18 | 98.0% | 36/40 | n/a |
| Belt Collector | Elite: Coach Karen | 24 | 83.6% | 23/40 | 77.3% |

- **Bosses:** both meet the S4-11 rule (mean at least 85%, no bout under 75%) and stay under the 99% ceiling. Miss Direction at 18 read 99.4% and at 20 read exactly 99.0%, so she is at 22.
- **Elites:** both meet the S4-12 rule (Auto mean at least 75%) and stay under 95% by the hand proxy.

**Pay pin (AT4-6).** The Story content bound moves from 22 chapters, 503 slots, first play 19,206 (22.6% of Level 30) and ceiling 325,506 (382.9%) to 24 chapters, 547 slots, first play 20,952 (24.6%) and ceiling 354,219 (416.7%). That is +9.1% for first play and +8.8% for the ceiling. SSP-3 is restated, and the pin is in `tests/career/owner-path-audit.test.mjs`.

## S5-5. Act IV's side cases go live

All four open with Panda's case, once Act III's key line is filed. So they lean only on Acts I–III's key lines: none of them names the register, -0606's owner, Clipwell or "owner before finder". Each speaks its one echo behind an earlier key case's world flags, so a player who chose the other way still sees a line.
- **Pay.** As Act III's side cases: 8 Gold Stars on first clear and 6 on completing the arc (the Classic arc files said 4).
- **Teaser ring** (data only, S4-10's pattern): Kixalot → Nerfhammer → Pollo → Ronin. The Belt Collector's case now points at the first side case still unplayed, as Clip's did into Act III's side cases.
- **The docket.** With the side cases live, Home's line and the receipt say "Act V: coming soon" again (S5-1's rule, which needs no change).
- **Retired chapters.** ch-011, ch-029, ch-032 and ch-035, chapters 1–4, are archived in `docs/story/archive/act-four/`, and chapters 2–4 are removed with their boards and overlays.
- **The rules.** Each case adds no new name; Madam Misdemeanor, Pollo's elite, doesn't count (AT3-1). Each story stop shows four boxes or fewer. Each case has 18 events of its own (12 first-run, 6 replay-only). No six-word line repeats across live cases.

| Case | Goal (simulator, 200–1,000 runs) | Echo | Boss | Elite | The reveal |
|---|---|---|---|---|---|
| **The Order of the Steel-Toed Foot** (Sir Kixalot, ch-032-1) | `hold`: don't fall below 23 HP before the Baron's bout (47%) | The Baron's flag from his case | The Baron, 20 HP | Punchline Pete, 16 HP | The royal invoice cites a copied clause that bills every registered party for protection given. Kixalot swears an oath of voluntary service with no renewal clause, and the Board files it: voluntary service is not a registered party's cost. |
| **Working As Unintended** (the Nerfhammer, ch-035-1) | `collect`: three approval signatures (48%) | Karen's Bobby flag | Coach Karen, 34 HP | Venue Val, 28 HP | The "overtuned" rule was copied from a draft before anyone approved it, blank line and all. Six ranks are restored, and the Board files the rule that only the ordinary approval process may alter a record. Where the cut ranks went stays unsaid. |
| **The Chicken Is Not Company Property** (El Pollo Rojo, ch-011-1) | `avoid`: one lap without stopping on an auction lot tag (52%) | C-07's flag from its case | C-07, 12 HP | **Madam Misdemeanor** (Boss Blitz, final-boss encounter) | The claim on his mask was copied from his old licensing record and lists his face as a fixture. The league's oath is filed. The face under the mask is not evidence and stays sealed. |
| **Snake Eyes for the House** (Ronin Reroll, ch-029-1) | `exact`: land on the chalk circle (50%) | Steve's belt flag | Some guy named Steve, 17 HP | The Rebooter, 20 HP | One line survives the burned contract: rejected outcomes are billed to registered parties as costs of "the house", which stays unnamed. Ida's aside: "One roll. He let it land." |

## S5-6. Madam Misdemeanor comes back as Pollo's elite

Act IV's act elite in `story-mode.json` is now placed on Pollo's case (011-chapter-3, the mascot auction), where her trolley and her temporary permit belong. She reads 100% on 40 seeds at both certified and master difficulty. That is the known ceiling miss every Boss Blitz elite in Story shares (Captain Cone, Sister Cinder: S4-1): neither `opponentHp` nor `difficultySteps` reaches a Blitz encounter. It is re-measured after Bosses V3, with the Boss Blitz elite on Panda's case (AT4-4's someday note).

## S5-7. Balance

**The Auto floor check** (seeds 1–14, 8 CI seeds, then 40-seed confirmation): 0 cells under their floor, 0 known, and the odds are refit. One 8-seed miss in Kixalot's case (a Steve fight at 63%) was re-read on 40 seeds: lowest bout 95%, cleared.

**40-seed readings** (80 runs):

| Case | Bout | HP | Auto mean | Worst bout | Hand proxy |
|---|---|---|---|---|---|
| Kixalot | Boss: the Baron | 20 | 98.5% | 32/40 | n/a |
| Kixalot | Elite: Pete | 16 | 81.7% | 22/40 | 80.0% |
| Nerfhammer | Boss: Karen | 34 | 98.8% | 35/40 | n/a |
| Nerfhammer | Elite: Val | 28 | 88.8% | 26/40 | 89.4% |
| Pollo | Boss: C-07 | 12 | 96.4% | 33/40 | n/a |
| Pollo | Elite: Misdemeanor | n/a | 100% | 40/40 | n/a (S5-6) |
| Ronin | Boss: Steve | 17 | 99.3% | 33/40 | n/a |
| Ronin | Elite: the Rebooter | 20 | 79.6% | 21/40 | 75.9% |

- **Ronin's boss and the ceiling.** Act IV holds every boss bout to 85% on the floor runs. At 20 HP one floor-run bout read 83% on 40 seeds; lighter fights (9 HP) didn't lift it, and at 17 HP every floor-run bout is at 90% or better (mean 98.8%). Over 80 runs it reads 99.3%, just past the 99% ceiling. That follows Act III's decision (S4-1): the per-bout floor wins, and the ceiling is read on the floor runs.
- **The other tunes.** The Baron at 24 left two bouts under 75% (worst 27/40), so he is at 20. Karen at 22 and Val at 20 read 100% on the floor check, so they are at 34 and 28. C-07 at 14 left a bout at exactly 75%, so it is at 12. Pete at 20 had a floor-run bout at 13%, so he is at 16.

**Pay pin (AT4-6).** It moves from 24 chapters, 547 slots, first play 20,952 (24.6%) and ceiling 354,219 (416.7%) to 28 chapters, 635 slots, first play 24,444 (28.8%) and ceiling 411,645 (484.3%). That is +16.7% and +16.2%, over the 5% line, so the Economy lane checks this PR too. SSP-3 is restated and the pin updated.
