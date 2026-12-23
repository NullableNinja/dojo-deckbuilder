# Story S4: Act III, case by case

Act III ships one case per PR under the approved outline (`docs/decisions/story-act-three-outline.md`, AT3-1..8): the key line first (Baron, Pete, Val, Miss Direction), then the side cases. Act II's rules carry over:
- every fighter is introduced on first appearance;
- one perspective line;
- at most one new name per case;
- the reveal comes at the fight;
- the narrator resolves nothing;
- canon order for every reference;
- no junior is ever a Carbon.

## S4-1. The Baron's case, "The Ceiling Shall Not Have Me" (ch-002-1)

**Act III goes live case by case.** `actStatus.III` is live and only the Baron's arc is: the rest of the act stays coming soon, so Act III is still the act the docket calls coming soon once his case is filed. Clip's case hands off to the Baron's first and Bobby's side case second (the lead's call). In the Saga order, Act III's key line sits ahead of Act II's unplayed side cases (as S3-7 did at the Act I to Act II seam), so after Clip, Home says "Act III is open: The Ceiling Shall Not Have Me" and the picker opens on the Baron. The side cases stay open. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays and board designs are removed.

**The story.**
- **The opener follows Act II's page.** Ida starts at the locked door at the top of the stairs, where three Saturday booking slips stamped EXCLUSIVE wait. Ducktape, after his statement in Clip's case, reads every invoice himself: "All two thousand. I owe them that." (BIBLE:305). The Baron is introduced off his poster.
- **The one new name is the Last Dance** (AT3-1). Captain Cone is the elite (the Classic chapter 3's Boss Blitz profile) and is introduced in the mid stop, closing the car park.
- **The set piece is Saturday**: three crowds, one hall, the Baron's duet with Dan on the slow record, and nothing falls.
- **The reveal comes after Dan's bout.** The Baron's pink coat-check ticket, 412, contradicts the exclusive booking for 150 guests. On its back, the events desk keeps the deposits and pays the crew "on completion", and at 2 a.m. the crew is still unpaid. Ida writes down the crew's names and resolves nothing.

**Choices and echoes.**
- The opener's choice is what the Baron tells the door. It sets `world.baron-told-the-truth` or `world.baron-slips-on-file` for later cases, and the won scene answers it.
- One Act I echo (AT3-5): Carl's choice in his case (`world.carl-found-the-lapsed` or `world.carl-kept-the-regulars`, flags no case had read yet) gets one line from the Baron in the mid stop, behind its flag. Carl fights here.
- The set piece's Minutes line follows the opener's choice.

**The goal.** `deliver`: carry the coat-check ticket from the coat check (t03, near the start) to the box office window (t23, at the lap's end). A lost fight drops it.
- On the simulator it is filed 54% of the time (1,000 runs), the upper middle of 22–58%.
- A pickup in the car-park wing read 36%, because the elite stands just before it and the pickup must be landed on exactly.

**The fights, on the real engine (AT3-4, the lead's reading).** "At least 85%" means the bouts Auto really plays, measured as the odds sheet measures them: the match engine, from the fixed seed set, at the moment the run meets the bout.
- The first cut (Bobby and Carl, default HP) measured boss 69%, routine fights 38–83% and Carbons 38–100%. Bobby is a bad match for the Baron (21% fresh), and his losses wore the run down before Dan.
- The tune is content only. The fights and Carbons are Carl and Steve (Bobby is out), at an opponent HP of 11 (`bouts.fights.opponentHp`). Dan is at 24.
- **Act III's floors** (`rules.autoFloors.byAct.III`) are stricter: no fight or boss bout under 85%. On the Auto floor check (seeds 1–14), the first tune (14 HP, Dan scaled) had one Steve bout and one Dan bout at 63%. At 11 and 24: boss 99% (worst bout 88%), elite 100%, fights 97–99% (worst bout 88%), Carbons 94–100%, 14 of 14 won. There is no new cell on the known list, and the goal is 54% on the simulator.
- Measured over 14 Auto runs on the real engine, at each bout as met:
  - Dan: 95% (n=16, with retries);
  - Captain Cone: 100%;
  - Carl: fight 98%, Carbon 98%;
  - Steve: fight 94%, Carbon 90%.
  - Every run was won.
- The boss preview at a fresh lap 1 (Tier 1, full HP) reads 75%. The odds sheet a new Tier shows that early number; by the gate the run is stronger.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. The most-used voice is cast, at 5 of 18. Every template beat is reworded for this case, and the reuse and repeat-intro tests hold it.
- First-run events can be dealt before Saturday, even before the opener, so they stay before Saturday. The deposit count, the last stick of chalk and the night before replace three after-show beats, one of which stated the reveal word for word.
- The new test `story-reveal-not-spoiled` fails any first-run event that shares a four-word run (at least two content words) with its case's reveal.
- Dan's chalk cross replaces a "land here" note, which is Wynn's motif.
- The office is "the events desk", in lower case. The Last Dance stays the one new name.

**Pay.** As Act II: 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 15 chapters and 356 slots: first play 6,885 (16.5%), ceiling 120,747.
- **Act III's floor and the boss ceiling conflict.** S3-28b caps a boss at 97%, but Act III's floor also holds every boss bout to 85% or better.
  - The floor check plays each bout on 8 seeds, so a bout reads 100%, 87.5%, 75% and so on.
  - Raising Dan's HP turns some bouts into 75% (against the floor) before the average drops under 98%: 26 HP gave 98% with one bout at 75%; 30 HP gave 96% with one at 63%.
  - So Dan is at 24, 99%, which meets the floors. **Decided (lead):** in Act III the per-bout floor wins and the boss ceiling is relaxed to 99% (S3-28b).
- **Captain Cone, a Boss Blitz elite, reads 100%.** Neither `opponentHp` nor `difficultySteps` reaches a Blitz encounter (also seen on C-07's Sister Cinder), so the elite ceiling needs an engine lever. **Decided (lead):** a known ceiling miss until Bosses V3 lands; re-measure then, and build a generic lever only if it is still over 95%.

## S4-2. Pete's case, "With Great Punch Comes No Responsibility Agreement" (ch-028-1)

**Live after the Baron's.** The Baron's case hands off to Pete's, and Pete's names Val's, which is still coming soon, so it hands off to nothing. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays and board designs are removed.

**The story (no new name).**
- **The opener.** A booking for the Agent comes down the stairs: "Compulsory interview: field clerk, one hour, billable." That is the Recruit's record line for Act III (BIBLE CR-05).
  - Punchline Pete is introduced as a caped comic who has spent his life announcing other people, now hired by the office to host.
  - Page one of his script: "ANSWERS: provided."
- **The mid stop.** Page three gives the Baron a scripted answer: "Saturday was a triumph. Every booking was honoured." It carries two echoes, each behind its flag:
  - the Baron answers from his own case's choice (`world.baron-told-the-truth` or `world.baron-slips-on-file`);
  - Pete reads the Agent's page, which calls the Agent "our newest black belt", answering Steve's case (`world.agent-kept-the-white-belt` or `world.agent-carried-the-black-belt`, AT3-5).
- **The set piece.** Pete puts the microphone down and lets the Baron answer for himself.
- **The bout.** The Baron, as the guest: "Agent, you're in Pete's place tonight: the host's chair."
- **The reveal at the fight.** The Agent turns the script's last page: a press release dated the renewal day, "DOJO LICENSE LAPSES; FOLDWELL STEPS IN TO SAVE BELOVED COMMUNITY SPACE." It is the act's key object, found by the player's own hand (BIBLE:287).
  - Pete: "Someone has already written the newspaper for the day we lose."
  - The Minutes record the Board's finding that testimony can never be compelled.
- **Ida's turn (AT3-2).** The won scene ends at the night desk.
  - A memo from upstairs tells her to stop "editorializing". The cassette clipped to it is shown as a transcript ending "Dictated but not read. D.C."
  - She files D.C. as "probably a department code" and starts the second copy that night.
  - Clipwell stays unnamed until Act IV.
- **Ida resolves nothing.** She records the memo and the night's work. The finding is the Board's.

**The goal: `avoid`.** Finish a lap without stopping at a compulsory interview desk.
- Nine desks sit on spaces that are neither events nor bouts. On event or bout spaces, Auto routes around them and the board starves.
- The goal is done 51% of the time on the simulator (1,000 runs).

**The fights (Act III's floors and the ceilings, S3-28b).**
- The fights and Carbons are Carl and Steve (Act I), at `opponentHp` 11.
- The elite is Disco Dojo Dan, at 36 HP so he sits under the 95% elite ceiling.
- The boss, the Baron, keeps the package's scaling.
- On the Auto floor check: boss 97% (worst bout 88%), elite 93%, fights 98–100%, Carbons 100%, 14 of 14 won. No new cell joins the known list.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. Cast is the most-used voice, at 5 of 18.
- No first-run event says the press release: the reveal test holds.
- The Auditor's beat and the pen tally (Ida borrows pens since Act II) are written for this case.

**Pay.** As the other key cases: 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 16 chapters and 377 slots: first play 7,344 (17.6%), ceiling 127,974.

## S4-3. Venue Val's case, "The Event of the Afterlife" (ch-039-1)

**Live after Pete's.** Pete's case hands off to Val's, and Val's names Miss Direction's, which is still coming soon, so it hands off to nothing. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays and board designs are removed.

**The story. The one new name is a phrase: the Tuesday with no date (AT3-1's table).** C-07's replay-only dent and Karen's "Which Tuesday" event set it up.
- **The opener.** Ida: every booking in the building goes into one ledger at the front desk, and tonight its keeper asks for the Agent and the docket.
  - Venue Val is introduced as the ledger's keeper.
  - The ledger holds three copies of one Saturday (the Baron's case) and one Tuesday too many.
  - The choice: Val marks the Saturdays VOID, or keeps them for the Board unmarked. Each sets a world flag.
- **The mid stop.** The Tuesday page's booking reads "Hall. Tuesday, 7:00 p.m. First sitting. Timekeeper: premises bell", with a signature and no date. The hall bell rings itself every Tuesday at seven, to an empty hall.
  - One line, behind its flag, answers the Agent's choice in Pete's case (`world.pete-script-read-aloud` or `world.pete-script-for-board`).
- **The set piece: Val writes in the date.** The Agent opens the docket and finds the Board's counterfoil of the same slip.
  - Val's line is the BIBLE's own explanation: "Her slip says Tuesday, seven. No date. The only Tuesday in this ledger with no date is the one the copier made. So I'm giving her one."
  - She dates the counterfoil and strikes the extra Tuesday at ten to seven.
- **The bout.** Pete, now an ally, takes the other corner: "Agent, you're in Val's place tonight."
- **The reveal at the fight.** At seven the bell rings with no hand on it, and the Department's recording secretary walks out of the hall, her notebook reading "7 p.m. Hall empty" on every page.
  - "And you are?" "Night desk."
  - She reads the Minutes, draws her chair up beside the night desk's rather than into it, and says "You've been awake for all of it."
  - Ida resolves nothing: she says two words and records the rest.
- **Lee stays out.** In the BIBLE, Lee (Act VI) brings the slip and the counterfoil. Here the Agent, as the hearing's field clerk, carries the docket with the counterfoil, so no later-order character appears.
- **The rule that a booking summons its signer** stays backstage (BIBLE §6.1, CR-02).
- **The hand-off.** "Someone has booked the hall for a magician", paid in an unnamed envelope. Miss Direction is not named.

**The goal: `collect` 3.** Gather three copies of Saturday's booking for Val's desk. Four spaces hold a copy, so a run can finish without the wing. The goal is done 55% of the time on the simulator.

**The fights (Act III's floors and the ceilings, S3-28b).**
- The fights and Carbons are Carl and Steve at `opponentHp` 11.
- The elite is the Baron, at 48 HP: he is met late, in the wing, by a stronger run.
- The boss, Pete, is at 22.
- On the Auto floor check: boss 98% (worst bout 88%), elite 92% (3 bouts), fights and Carbons 100%, 14 of 14 won. No new cell joins the known list.
- **On a bigger sample** (the floor check's own measure over 80 runs, at the lead's request), the elite reads **79%** (30 bouts, worst 50%), inside 70–95%. The boss reads **97%** (80 bouts). Its worst single bout is 75%: six wins in the eight seeded plays the floor reads per bout. Lowering his HP to 20 did not lift it (63%), so he stays at 22. *Corrected in S4-6:* the run did not arrive hurt. A pre-boss heal to full HP (an engine experiment, parked on `story/s4-boss-breather`) left it at 75%, with a mean of 98%. Seed 39 reaches Pete at 41 of 42 HP and still reads six of eight. All 80 runs were won.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. No first-run event says the reveal. Val lends Ida a pencil for her tally.

**Pay.** 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 17 chapters and 398 slots: first play 7,803 (18.7%), ceiling 135,201.

**Art.** The recording secretary (`STORY-RECORDING-SECRETARY`) has no portrait yet, so the fallback shows (for ChatGPT).

## S4-4. Miss Direction's case, "Now You See the Evidence" (ch-025-1): the end of Act III's key line

**Live after Val's.** Val's case hands off to Miss Direction's, which closes Act III's key line and hands off to nothing. Filing it opens Act IV, which is coming soon.
- The **Act III filed** page has four of Ida's lines, each from the act's own cases and none naming an act, then "Act IV: coming soon". It is tested as Act I's and Act II's pages are.
- The Classic chapters 2–4 are archived, and their overlays, board designs and boards are removed.

**The story. No new name, and Boo-Fu is never named (AT3-3).**
- **The opener.** An envelope too thick for its sleeve comes for Miss Direction, a stage magician who makes things vanish for a living. Its job sheet reads "one original to disappear before the hearing. Copies permitted. Fee enclosed."
  - The choice: keep the envelope on the stage in plain sight, or seal it in the docket. Each sets a world flag.
- **The mid stop.** The sheet names no original, only "the oldest in the building", and everyone looks at the damp cabinet. That is a pointer, not a name.
  - One line from Val, behind its flag, answers her own case's choice (`world.val-voided-saturdays` or `world.val-saturdays-on-file`).
- **The set piece.** The copy vanishes, and the original stays in the light.
- **The bout.** Val, now an ally: "Agent, you're in Miss Direction's place tonight. Watch the paper, not me."
- **The reveal at the fight.** The envelope's flap has three staple holes and a countersignature: "Engagement commissioned by the front office. Countersigned: the Administrator."
  - Ida lays it beside Davey's clamp order and C-07's sale page, which have the same three holes. She resolves nothing.
  - The Board receives the fee and the engagement as evidence of tampering.
  - The motive stays locked for Act V. The case shows tampering, not why.

**The goal: `hold`.** Keep your eyes on the original: don't fall below 22 HP before Val's bout. The goal is done 56% on the simulator (20 HP gave 71%, 23 gave 43%).

**The fights (Act III's floors and the ceilings, S3-28b).**
- The fights and Carbons are Carl and Steve at `opponentHp` 11.
- The elite is Disco Dojo Dan at 30 HP.
- The boss, Val, is at 18 HP.
- On the floor check (14 runs): boss 98% (worst bout 88%), elite 94%, fights 99–100%, Carbons 100%, 14 of 14 won. No new cell joins the known list.
- On a full sample (80 runs, at the lead's request for elites): elite 76% over 29 bouts (inside 70–95%); boss 98% over 79 bouts, worst bout 75% from a badly hurt arrival; 79 of 80 runs won.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. No first-run event says the reveal. Miss Direction's vanished pen goes on Ida's tally.

**Pay.** 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 18 chapters and 419 slots: first play 8,262 (19.8%), ceiling 142,428.

## S4-5. The tests' Classic fixture moves to an Act VI arc

**Why.** Nine Story test files used Glitterpunch's arc (arc-013) as their example of a locked four-chapter Classic arc: chapter-by-chapter pay, consolation shards, retries, the scene shelf, the closed-run notice, the v1 migration. Glitterpunch's arc is an Act III side case, so writing that case would have rewritten those tests in the same PR. This PR moves them first and changes no content.

**What.** The fixture is one constant, `CLASSIC` in `tests/helpers/story-fixtures.mjs` (arc, number, fighter, four chapter IDs). It points at arc-030, an Act VI arc. Cases replace Classic arcs act by act and Act VI goes last, so this arc stays Classic longest. Every test that needs a Classic arc reads `CLASSIC`, and the expected values are built from it: grant keys, shard keys, the protagonist credit. The arc's completion bundle is read from the package: arc-030 pays 6 Gold Stars where arc-013 paid 4.

**Guard.** `tests/story/story-classic-fixture.test.mjs` checks that the fixture is still a coming-soon, four-chapter, non-case arc for its own fighter. When arc-030 becomes a case, that test fails first, and the fix is one line in the helper.

**Not touched.** Engine and card tests that use fighter 013's cards (Boss V3, combos, repeat strikes) are about the fighter, not the Story arc, and stay as they are.

## S4-6. Disco Dojo Dan's case, "The Last Dance, Again" (ch-009-1): Act III's first side case

**Live with the key line.** The four side cases open together with the Baron's, once Act II's key line is filed. Clip's case now opens Act III on two live arcs (the Baron's and Dan's). Dan's case hands off to nothing. Its RT2-6 teaser comes with the other side cases' teasers, last. In the Saga order it follows Act II's side cases. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays, board designs and boards are removed.

**Canon order.** The case leans on Act I and Act II's key line only. It may be played before the Baron's case, so it never cites his booking: the third slip is "the stage booking" on the floor plan.
- **Dan was met in Davey's case** and is not introduced again.
- **The one new name is the Last Dance**, introduced here as Dan's old club. It is the same name the Baron's case introduces (AT3-1). Whichever case a player opens first introduces it, and neither depends on the other.
- **Bento** (Act I) is introduced by what he does ("the Dojo's cook"), never by "I'm".

**The story.**
- **The opener.** Ida, in the hall, traces the Saturday floor plan. A stage covers the front of the floor and banquet tables cover the back, and one square in front of the DJ booth is left blank. Dan: "That's where I'm dancing Saturday."
  - The choice: chalk the square on the real floor, or copy the plan for the Board. Each sets a world flag (`world.dan-square-chalked`, `world.dan-plan-on-file`), which a later case can echo.
- **The mid stop.** Bento wheels a banquet trolley to the edge of the floor, with a booking slip for the hall from seven.
  - One Act I echo, behind `world.carl-found-the-lapsed` (AT3-5): Carl's lapsed pupils come back for Saturday.
- **The set piece.** Two bookings, one square: Bento's tables stop at its edge, and Dan's needle waits on the slow side.
- **The bout.** Bento: "Agent, you're in Dan's place tonight."
- **The reveal at the fight**, in the reference library. The two slips go side by side, then the stage booking, and all three carry one deposit number: "Sale of the hall floor, Saturday: to Exclusive Engagement, to Banquet Service, to the Last Dance Crew. One deposit book."
  - Ida writes down the book's number and resolves nothing.
  - The Board receives the slips for the act's annex. Nothing is decided.
  - No trading name appears.

**The goal: `exact` 1.** Land exactly on the open square in front of the DJ booth (a5, the wing's last space). The goal is done 45% of the time on the simulator (1,000 runs). Other spaces were tried: t20 read 40%, t22 28%, t17 17% and t08 1%.

**The fights (Act III's floors and the ceilings).** The cast is unchanged: Carl and Steve, Davey and Bento. Only the numbers moved.
- **The fights and Carbons** are Carl and Steve at `opponentHp` 8. At 11 and 10, Steve's worst fight bout read 63% and then 75%, under Act III's 85% per-bout floor. (*Corrected in S4-9:* this first said Carl's. The cell was CORE-033, which is Steve.)
- **The elite, Davey,** is at 16. At 30 he read 58%, and at 20 he read 60% over 80 runs.
- **The boss, Bento,** is at 21. At 18 and 20 he read 100%, over the 99% ceiling. At 24 his worst bout fell to 75%.
- **On the Auto floor check:** boss 99% (worst bout 88%), fights 100%, Carbons 99–100%, 14 of 14 won. No new cell joins the known list.
- **On 80 runs:** the elite reads **79%** (29 bouts, worst 38%), inside 70–95%. The boss reads **98%**, and 79 of 80 runs were won.
  - **Named miss:** 2 of the 80 boss bouts are under 85% (50% and 38%, seeds 15 and 31, both outside the check's 14 seeds). Those runs reach Bento with 11–12 HP to spare. As with Pete in S4-3, HP does not close the gap without breaking the ceiling.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. No first-run event says the reveal. The cast voice is under 40%: two of Dan's stories are told in Ida's Night Book.

**Pay.** 8 Gold Stars on first clear and 6 on the arc (the side arcs' rule). The Story content pin moves to 19 chapters and 440 slots: first play 8,721 (20.9%), ceiling 149,655.

**Art.** None new: Dan, Bento and Davey have portraits, and the board keeps its landmarks (the show posters, the chandelier and the crew's record sleeve).

## S4-7. Whirlwind Wynn's case, "Wind Advisory for Inflated Egos" (ch-041-1)

**Live with the key line,** as S4-6 set out for the side cases. Clip's case now opens Act III on three live arcs. Wynn's case hands off to nothing. It follows Dan's in the Saga order. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays, board designs and boards are removed.

**Canon order.** The case leans on Act I and Act II's key line only. The Classic chapter's Baron scenes are gone (his case may be unplayed), and so is the Last Dance (Dan's case may be unplayed).
- **Wynn's first appearance:** she is introduced by what she does ("who teaches the Dojo's spinning kicks").
- **Karen** was met in her own case (Act I) and is not introduced again. Her line from Act II's side case is not reused.
- **The one new name is the insurer, Fairly Reasonable Mutual** (BIBLE glossary). The Wellness Exhibition was already cited in Parry's case.

**The story.**
- **The opener.** A ribboned envelope: "Fairly Reasonable Mutual. Exclusive Performer Policy. Insured: Whirlwind Wynn, sole rotational performer on the premises. Sign by Friday." Wynn: "They want to insure my spin and ban everyone else's."
  - The choice: leave it unsigned, or read the exclusions aloud. Each sets a world flag (`world.wynn-policy-unsigned`, `world.wynn-exclusions-read`).
- **The mid stop.** Karen brings eleven complaints, one for every spinner the policy would put off the floor.
  - One Act I echo, behind `world.carl-kept-the-regulars` (AT3-5).
- **The set piece.** Friday's exhibition, scored on landings. If the policy is right, Wynn is the only one who can land.
- **The bout.** Karen: "Agent, you're in Wynn's place tonight."
- **The reveal at the fight.** Under the ribbon, the line the premium is priced on: "Rating basis: previous damage (Wellness Exhibition). Incident time: 19:52."
  - Ida writes 19:52 in her margin and leaves it there. Karen: "Not one of them has a time on it."
  - Nobody explains the time. It is a side-case aside, and the key path meets it in Lee's case (Act VI).
  - The Board takes the unsigned policy for the act's annex.

**The goal: `underRolls` 15.** "Sign nothing by Friday: reach Karen's bout in 15 rolls or fewer." The goal is done 56% of the time on the simulator (1,000 runs); 14 rolls gave 37%, 16 gave 73%.

**The fights (Act III's floors and the ceilings).** The cast is unchanged: Carl and Steve, the Rebooter (Act II key) and Karen. Only the numbers moved.
- **The fights and Carbons** are Carl and Steve at 8 HP. At 10, Steve's worst fight bout read 75%. (*Corrected in S4-9:* this first said Carl's.)
- **The elite, the Rebooter,** is at 20 HP.
- **The boss, Karen,** is at 15 HP. At 20 and 18 her worst bout read 75%; at 12 she read 99%.
- **On the Auto floor check:** boss 97% (worst bout 88%), elite 81%, fights and Carbons 100%, 14 of 14 won. No new cell joins the known list.
- **On 80 runs:** the elite reads **77%** (29 bouts), inside 70–95%. The boss reads **98%**, and all 80 runs were won.
  - **Named miss:** 1 of the 80 boss bouts is under 85% (63%, seed 31, with 18 HP to spare). It is the same dice tail as S4-3 and S4-6.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. No first-run event says the reveal.

**Tests.** The seeded play-through of every live case now runs one seed per live case, rather than a fixed 19.

**Pay.** 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 20 chapters and 461 slots: first play 9,180 (22%), ceiling 156,882.

**Art.** None new: Wynn, Karen and the Rebooter have portraits. The board keeps its landmarks (the Friday lighting rig, the ribboned policy envelope and the retaped landing square).

## S4-8. Glitterpunch's case, "Sparkle Is a Hazard Classification" (ch-013-1)

**Live with the key line,** as S4-6 set out. Clip's case now opens Act III on four live arcs, and Glitterpunch's case hands off to nothing. It follows Wynn's in the Saga order. The tests stopped using this arc as their Classic fixture in S4-5. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays, board designs and boards are removed.

**Canon order.** The case leans on Act I and Act II's key line only.
- **Doodle Bopper (Act V) is cut** from the Classic chapter.
- **Glitterpunch's first appearance:** she is introduced by what she does ("who puts on the loudest, brightest shows in the building").
- **Parry** was met in her own case and is not introduced again.
- **No new proper noun.**
- **The trading name is never spoken** (BIBLE:281). Ida's one allowed aside is the typeface, set against C-07's salvage order, which Act II's key line pinned up "on a stranger's letterhead".
- **Story Mode shows the invoice and what it proves**, never Glitterpunch's private reason for keeping it (§6.6). Nobody says the sponsors never paid.

**The story.**
- **The opener.** Glitter in the front desk drawer and on Ida's stamp, from a sample case for Glitterpunch. Each jar refills as its lid comes off: "SPARKLE. Single use. Licensed to the sponsor." Glitterpunch: "So who's paying the people who sweep it up?"
  - The choice: seal every jar for the Board, or let her keep one open. Each sets a world flag (`world.glitter-jars-sealed`, `world.glitter-jar-open`).
- **The mid stop.** Saturday's crew are still sweeping a stage for a show the office cancelled. Each has a time sheet and no pay slip. Parry brings sandwiches.
  - One Act I echo, behind Parry's `world.parry-asked-steve-first` (AT3-5): "I asked the crew before I fed them."
- **The set piece.** A crew sweeping a stage nobody used, and a heap of glitter that slowly grows.
- **The bout.** Parry: "Agent, you're in Glitterpunch's place tonight. Fall well. Get up sparkling."
- **The reveal at the fight.** The sponsor's booking invoice has a line for Saturday's cleanup, paid in full to the events desk. The crew's sheets show the hours and no pay. "The cleanup was paid for. The cleaners weren't."
  - Ida: the letterhead is in "the same typeface as C-07's salvage order, under a different name. I noted the typeface and nothing else."
  - The Board takes the invoice and the sheets for the act's annex.

**The goal: `collect` 3.** "Collect 3 of the Saturday crew's time sheets for the Board." Four spaces hold one (t03, t14, t20 and a3), so a run can finish without the wing. The goal is done 53% of the time on the simulator (1,000 runs).

**The fights (Act III's floors and the ceilings).** The cast follows the outline: Carl and Steve, C-07 (Act II key) and Parry. Only the numbers were tuned.
- **The fights and Carbons** are Carl and Steve at 8 HP.
- **The elite, C-07,** is at 16 HP.
- **The boss, Parry,** is at 13 HP. At 16 her worst bout read 75%; at 11 nothing changed.
- **On the Auto floor check:** boss 96% (worst bout 88%), elite 88%, fights 100%, Carbons 98–100%, 14 of 14 won. No new cell joins the known list.
- **On 80 runs:** the elite reads **85%** (30 bouts), inside 70–95%. The boss reads **96%**, and all 80 runs were won.
  - **Named miss:** 4 of the 80 boss bouts read 75% (six wins in eight, seeds 24, 39, 51 and 68). Each of those runs reaches Parry with 19–33 HP to spare. It is the same dice tail as S4-3, S4-6 and S4-7.

**Events.** 18 of the case's own: 12 first-run and 6 replay-only. No first-run event says the reveal.

**Tests.** The "nothing points into a coming-soon case" walk now runs one step per live case, rather than a fixed 20. The Night Shift's 13 December pin is re-recorded because the live rota grew.

**Pay.** 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 21 chapters and 482 slots: first play 9,639 (23.1%), ceiling 164,109.

**Art.** None new: Glitterpunch, Parry and C-07 have portraits. The board keeps its landmarks (the craft table, the refilling sample jars and the rejected poster sketches).

## S4-9. Master Mimen's case, "The Quietest Riot in History" (ch-024-1): Act III ships in full

**Act III is complete.** All eight Act III cases are live (the key line and four side cases). The act coming soon is now **Act IV**: Home's docket says "Act IV: coming soon" once every live case is filed, and the availability tests now expect IV. Clip's case opens Act III on five live arcs, and Mimen's case hands off to nothing. The Classic chapters 2–4 are archived in `docs/story/archive/act-three/`, and their copy overlays, board designs and boards are removed.

**Canon order.** The case leans on Act I and Act II's key line only.
- **No interview host is named**, since Pete's case (Act III's key line) may be unplayed.
- **Mimen never speaks** (BIBLE:491). Every line of his is a card, "(Holds up a card: …)", and the generator fails if one is not. Ida quotes his cards and never speaks for him.
- **Mimen's first appearance:** he is introduced by what he does ("who teaches the Dojo's silent forms").
- **Steve** (Act I) is the pupil, never a junior. He was met in his own case and is not introduced again.
- **No new proper noun.**

**The story.**
- **The opener.** A notice of one compulsory interview before the hearing, spoken answers only: "Consent: given (see box)." Mimen: "(Holds up a card: I'LL ANSWER IF THEY LEAVE ME ROOM.)"
  - The choice: move the microphones off his path, or bring him blank cards. Each sets a world flag (`world.mimen-mics-moved`, `world.mimen-cards-given`).
- **The mid stop.** Microphones stand outside every door, each with a sign: SPEAK HERE. Steve walks into one.
  - One Act I echo, behind `world.agent-kept-the-white-belt` from Steve's case (AT3-5).
- **The set piece.** "(Holds up a card: MY ANSWER IS A FORM. IT NEEDS A PARTNER.)" Steve partners him.
- **The bout.** Steve: "Agent, you're in Master Mimen's place tonight. No talking."
- **The reveal at the fight.** The interview's consent box is already ticked, printed in the same ink as the box. "Witness signature: not required." Ida records the tick, and that it was printed. Steve: "That isn't consent. That's a printer."
  - The Board takes the form for the act's annex.

**The goal: `avoid`.** "Get round one lap without stopping at an interview microphone." Nine microphones, none on an event or bout space (S3's rule). The goal is done 51% of the time on the simulator (1,000 runs). The label shares no six-word run with Pete's desks.

**The fights (Act III's floors and the ceilings).** Steve is the boss, so the fights and Carbons are Carl and Bento. The elite is Clip (Act II key).
- **The fights and Carbons** are at 11 HP.
- **The elite, Clip,** is at 30 HP. At 18 he read 100%, over the elite ceiling.
- **The boss, Steve,** is at 24 HP. At 14 and 22 he read 100%, over the ceiling. At 26 and 28 his worst bout fell to 75%, and at 32 and 42 lower still.
- **On the Auto floor check:** boss 98% (worst bout 88%), elite 93%, fights 99–100%, Carbons 100%, 14 of 14 won. No new cell joins the known list.
- **On 80 runs:** the elite reads **82%** (41 bouts). The boss's worst bout is **88%**, so there is no per-bout miss this time. Its mean rounds to 100% on 80 runs (79 bouts); the ceiling is read on the check's 14 seeds, where it is 98%. 79 of 80 runs were won.

**Corrections.** S4-6 and S4-7 said "Carl's worst fight bout". The cell was CORE-033, which is Steve (CORE-006 is Coupon Carl). Both notes are corrected in place.

**Tests.** The availability, docket and coming-soon walk expect Act IV as the act coming soon. The Night Shift's 13 December pin is re-recorded because the live rota grew.

**Pay.** 8 Gold Stars on first clear and 6 on the arc. The Story content pin moves to 22 chapters and 503 slots: first play 10,098 (24.2%), ceiling 171,336.

**Art.** None new: Mimen, Steve, Clip, Carl and Bento have portraits. The board keeps its landmarks (the interview guest stools, the microphone stand and the portable payment terminal).

## S4-10. Side-case teasers (RT2-6, AT3-6)

**What.** Each side case of Acts II and III now hands off to the next side case of its own act that the player hasn't filed. The cases point round in a ring in Saga order, so every side case has a "Next lead" on its arc-complete screen until the act's side cases are all filed.
- **Act II:** Bobby → the squirrels → Broski → Knuckleton → Karatesaurus → Bobby (arc-031 → arc-037 → arc-012 → arc-019 → arc-018 → arc-031).
- **Act III:** Dan → Wynn → Glitterpunch → Mimen → Dan (arc-009 → arc-041 → arc-013 → arc-024 → arc-009).

**Data plus one generic rule.** Each arc's `next` lists the other side cases of its act in ring order. `arcHandoff` takes the first that is live and open and, new here, **not already complete: a next lead is never a case already filed** (engine/story/saga.mjs). So a filed case is skipped, and the last one points at nothing. The rule replaces a `when: { not: { arcComplete } }` on every entry. No UI change: the arc-complete screen already shows a hand-off as "Next lead".

**The teaser line is the target case's own tease.** No `next.tease` is written, so the hand-off falls back to the arc's tease (`arcHandoff`). That keeps one line per case: nothing new can spoil a reveal, break canon order (each tease names only its own case) or repeat a line from another case. The teasers stay behind flags as AT3-6 asks, because the "flag" is the target case being unfiled.

**One answer to "what's next"** (the UX desk's block on batch #618). After Glitterpunch's or Wynn's case, the receipt's "Next on the docket", the arc-complete screen's "Next lead" and the case the map opened on named different cases, because each read its own rule. Now one engine function, `nextOnDocket`, decides:
- the hand-off of the arc completed last (the Saga keeps `lastComplete`), when it has one open;
- otherwise, the first open chapter in the Saga's order.

The receipt and Home read it, the map opens on it (when no run is under way), and the arc-complete screen's Next lead is that same hand-off. A test walks both rings from every side case and checks that the three agree. The act pages now say "Four key cases closed": each closes its act's key line, while the side cases may still be open.

**Key line untouched.** Clip still hands off to the Baron first and Bobby second. Act III's key line still runs Baron → Pete → Val → Miss Direction → nothing.

**Home's first paint.** The hand-off lists pushed Home's first-paint JavaScript over its 250 KB budget (250.1 KB): Home's Story gate (`app/story/story-live.ts`) bundled every arc file in full. It now reads a generated `arc-index.json` per package (id, fighter, act and status only), written by `npm run story:import` and kept current by the package test. The arc files stay in Story's own chunks, and Home's first paint is 245.2 KB.

**Tests.** A new arc-one test walks both rings: each side case points at the next one, uses that case's own tease, skips a filed one, and points at nothing once its act's side cases are all filed. The Act II chain test now expects Bobby to point at the next side case instead of nothing.

## S4-11. The boss tail on 40 seeds, and the UX desk's Act III follow-ups

**The boss tail, read over 40 odds seeds** (the lead's decision: the 8 shared odds seeds read only in 12.5% steps). The 80 runs are the floor check's own loop. Each first-attempt boss bout is read over the 8 shared seeds plus 32 more. The rule is the lead's: the boss's mean is at least 85% and no bout is under 75%. A bout at exactly 75% is a named miss, and below that needs a content tune.

| Case | Boss | Mean | Worst bout | Under 85% | Under 75% |
|---|---|---|---|---|---|
| The Baron (ch-002-1) | Dan | 96.5% | 24/40 (run 28) | 4 | 1 |
| Pete (ch-028-1) | the Baron | 95.8% | 28/40 (run 15) | 3 | 1 |
| Val (ch-039-1) | Pete | 97.2% | **34/40** (run 15) | 0 | 0 |
| Miss Direction (ch-025-1) | Val | 97.6% | 27/40 (run 31) | 1 | 1 |
| Dan (ch-009-1) | Bento | 97.0% | 20/40 (run 31) | 2 | 2 |
| Wynn (ch-041-1) | Karen | 97.9% | 27/40 (run 31) | 2 | 1 |
| Glitterpunch (ch-013-1) | Parry | 96.2% | 32/40 (run 62) | 1 | 0 |
| Mimen (ch-024-1) | Steve | 98.3% | 34/40 (run 53) | 0 | 0 |

- **Pete in Val's case passes on 40 seeds** (worst 34/40, 85%). The S4-3 named miss was the 8-seed step.
- **Glitterpunch and Mimen pass the rule.**
- **Five cases have one or two bouts under 75%**, three of them on the key line already on main. Run 31 is the weak one in three cases. It reaches the boss at 33 of 50 HP with the same six perks, including Opening Move.
- **HP does not close the gap.** Davey at 12 instead of 16 left Dan's run 31 at 20/40 and pushed the elite over its ceiling. Bento at 20 reads 100% on the check, over the 99% ceiling. So the tail is a run-shape effect across cases, not one boss's number, and it goes to the lead (below) rather than being tuned case by case. The numbers stand as measured.

**The UX desk's follow-ups (#601 review).**
1. **The Act III filed page at 360x800.** It scrolled 124px, and a first completion's "First completion…" foil note sat under the pinned Continue.
   - The foil note now goes inside the arc-complete paper (`SagaFinale`'s `extra`), never on the act's page.
   - On phones the page's type is tighter (15px body, 28px heading, a smaller stamp). The paper ends at 433px, 190px above the dock, and nothing is hidden.
   - A 20px scroll remains at 360 and 390, which did not change with the section's own margin. Nothing sits under the dock.
2. **The receipt's copy.** With every Act III case live, the last case's "Next on the docket" reads "Act IV: coming soon. Replay a filed case while it is written.", which agrees with the page's "Act IV: coming soon."
3. **The board ticker over Here / Ahead.** While any sheet is up (a choice, the Tier pick, a branch, a bout, a scene, a space or the menu), the ticker steps out of sight. Its words still go to a polite live line, so a screen reader hears them once.

**Home's first paint.** See S4-10: the arc index keeps it at 245.2 KB.

## S4-12. Auto heals before a boss and values card choices (the boss tail at its source)

**The cause.** S4-11's boss tail was one run shape across cases, not one boss: run 31 reached the boss low on HP (33 of 50) with Opening Move. Every "choose a card" option scored the same to Auto, so it took the first one. With Opening Move that copied Bad Habit (DDB-STA-CORE-001, a junk starter) into its opening hand. Cause tag: low HP at boss, Opening Move run shape, seed 31. Without that card, Dan's run 31 goes from 20/40 to 38/40.

**The fix, generic (engine/story/sim.mjs, the lead's decision (b)).**
- **Card choices read the card's worth.** `storyCatalog` (engine/story/catalog.mjs) gives each starter and market card its worth from the bots' own `cardScore`. Auto adds or copies a card by its worth, never a junk card, and removes the worst card first.
- **HP before an open boss gate.** When the boss gate is open, or opens as this lap ends, and HP is under 75%, a rest space ranks with a story space. A shop ranks just under it when Auto can pay for a meal. An event's heal counts in full under 85% HP.
- **Why Pete's case went down first.** With cards alone Pete read 28/40, and with rests alone 32/40. Combined, it fell to 25/40: the gate opens at the end of the first lap, and run 15 reached the boss at 71% HP with 26 receipts unspent, because the gate was not yet open when it passed the shop. The look-ahead (the gate opens when this lap ends) fixed it. Reading card worth in hundredths instead of thirds left the Baron's run 28 at 27/40, so it stays in thirds.
- **Outside Story.** The Ladder and Field Test already choose cards by `styleCardScore` → `cardScore`, so nothing moved there: the Ladder tests and every non-Story equivalence digest are unchanged. Only the `story-chapter` runner's six cases were re-recorded, because Auto now plays the board differently.

**The boss tail, 40 seeds, before (S4-11) and after.** The 80 runs are the floor check's own loop; each first-attempt boss bout is read over the 8 shared odds seeds plus 32 more.

| Case | Boss | Mean before → after | Worst bout before → after | Under 75% after |
|---|---|---|---|---|
| The Baron (ch-002-1) | Dan | 96.5% → 97.4% | 24/40 → 34/40 | 0 |
| Pete (ch-028-1) | the Baron | 95.8% → 97.0% | 28/40 → 35/40 | 0 |
| Val (ch-039-1) | Pete | 97.2% → 98.1% | 34/40 → 34/40 | 0 |
| Miss Direction (ch-025-1) | Val | 97.6% → 98.4% | 27/40 → 33/40 | 0 |
| Dan (ch-009-1) | Bento | 97.0% → 98.6% | 20/40 → 36/40 | 0 |
| Wynn (ch-041-1) | Karen | 97.9% → 98.6% | 27/40 → 36/40 | 0 |
| Glitterpunch (ch-013-1) | Parry | 96.2% → 97.1% | 32/40 → 33/40 | 0 |
| Mimen (ch-024-1) | Steve | 98.3% → 98.4% | 34/40 → 36/40 | 0 |

No case's worst bout got worse. **The named-miss list is now empty:** no boss bout is under 75%, and S4-3, S4-6, S4-7, S4-8 and S4-11's named misses no longer occur.

**Act II elites (the lead's decision (a): the smallest fixed `opponentHp` that puts the elite's 40-seed Auto average at 75% or more).** Before, both scaled with level; the before column is the new Auto policy on the old data.

| Case | Elite | Before | Tried | Chosen | Auto after (worst bout) | Blind agent after |
|---|---|---|---|---|---|---|
| ch-037-1 | Coupon Carl | 70.3% (scaled, 24–29 HP by level) | 28 64.8%, 26 69.3%, 24 73.2%, 20 83.3% | **22** | 78.6% (24/40) | 75.1% |
| ch-026-1 | Davey | 61.5% (scaled) | 24 64.3%, 22 66.6%, 20 70.2%, 18 73.8%, 14 81.1% | **16** | 77.1% (22/40) | 79.1% |

The hand-play check (the fight must stay under 95%): Story's watcher is already Master, the top level (content/auto-styles.json `watchers.story`), so a Master "hand bot" is the Auto reading itself. The blind agent (the styles' base level, no peek) stands in for a player by hand. Both are under 95%.

**The Steve fight in ch-026-1 (no data change, the lead's decision).** Under the new policy the floor check flags one fight against Steve at 63% (5 of 8 CI seeds). It is a single bout (floor run 11: Clip at 25 of 25 HP, Steve at 14, lap 2), the same setup the 40-seed reading plays. Over seeds 1–600 it wins 579 (96.5%); the 8 CI seeds simply hold three of its rare close losses (Steve left on 4, 5 and 1 HP). That is about a 0.3% draw for one bout, which turns up somewhere among the check's ~1,250 bouts. Cutting Steve's HP would only dodge that seed luck, so the data stays. The floor check's confirmation step (a cell that misses on the 8 CI seeds is re-read on 40 and fails only if it still misses) belongs to the Test integrity lane and lands first; this cell passes once it does.
