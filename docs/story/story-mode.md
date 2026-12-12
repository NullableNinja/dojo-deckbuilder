# Story Mode

Status: **proposal under temporary creative authority** (round 7). Rounds 1 to 6 answered the canon checker's audits; round 7 answers a cold read by a narrative director (issues CR-01 to CR-19, see `canon-log.md`). Story canon is in `BIBLE.md`; events in `events.json`; per-fighter detail in `campaign-briefs.json`.

## 1. What Story Mode is

Story Mode is one story told through the 41 fighter campaigns: **why everyone at the Dojo is being billed for being themselves, and whose signature allowed it.** The Night Receptionist narrates it. Story Mode is text only (owner decision 205): nobody is voiced, and the paper text on screen is exactly what she says. The player's own avatar, **the Recruit**, is the peg on a printed board. Between story stops the peg lands on encounters and special events, roguelike style, and every one of them is tied to an event in the register, so nothing on the board is filler.

**Two lengths, one story (round 7, CR-01).**

- **The key path: 24 campaigns.** These are the *key testimonies*. Every reveal the plot needs, every Interim Ruling and the finale's evidence are delivered on the key path. A player who plays only these gets the whole story, start to finish.
- **Side testimonies: 17 campaigns.** Each is a complete personal story with its own angle. A side testimony adds Corkboard evidence, a Witness for your corner, Night Book entries and an annex to the Board's full ruling. It **never gates a reveal**. Side testimonies unlock in their act once the key testimony before them is done, and can be played in place (full order) or later from the act's page.
- **Full order** plays all 41 in the order in section 3. Twins that share a theme are never back to back.
- **Board length** is a separate setting: *Standard* (four stretches of 3-5 spaces per page) or *Short* (one stretch of 3 spaces per page). Placed story beats (special events, act openers, key Torn Pages) fire at either length.

**The in-world frame.** Story Mode opens cold at 11:52 p.m. on the narrator's desk, on a casserole dish full of invoices, then flashes back to that morning: the Recruit's certification in The Fundamentals (EVT-15). Through Act I every dispute goes through the Department's ordinary Demonstration Clause process: a Demonstration Notice, a witnessed bout, a decision by post (EVT-05). At the end of Act I the Licensing Board convenes an **Open Hearing** at the Dojo (EVT-16), enters the Act I bouts from her Night Book, appoints her acting recording secretary and appoints the Recruit its field clerk. Each campaign is one fighter's testimony. The clock is the license renewal at the Licensing Tournament: the Tournament renews whichever licenses fall due that year, and the Dojo's five-year license falls due at this one (CR-18).

**Three threads that run through every act (round 7).**

1. **The Recruit's record (CR-05).** The ledger copies one line onto the Recruit's own registration each act. Each act's Interim Ruling strikes it. The last line, Clause 12's, is struck only at the finale, and it is the record Clipwell contests in the final fight. In each act the Recruit also finds one key object with their own hands (section 6).
2. **The door upstairs (CR-09).** A locked door marked ADMINISTRATOR sits at the top of every act's board map. Each act opens with a Night Book line about it: a light under it, hold music behind it, toner on the stairs, Kwon's refused inspection, Joe's key. From the end of Act II the player knows what is behind it: a maintenance slip carrying a signature nobody remembers. The door opens in Act VI.
3. **The opposition has a voice (CR-06).** The Temporary Auditor stands at the Auditor space in every act, cheerful and apologetic, his lines getting worse as the story goes on (section 5.6). Director Clipwell's words reach the player long before he is seen: every memo from upstairs ends "Dictated but not read. D.C.", and from Act III the memos come with his dictation on a cassette, shown as a printed transcript.

**What it reuses.** Quick Duel and its engine positions for every bout; the Boss Blitz encounter contract (decision 170) for elite and finale bosses; the Corporate Ladder's path map and stop types for the board; the existing campaign scripts, case clues, post-credits stingers and Personnel classified records for unlocks; the 170 authored relationship conversations and ally lines for Witnesses. No new combat rules and no new card ownership (C-13).

## 2. Structure

| Part | Key testimonies | Side testimonies | Board | Act question |
|---|---|---|---|---|
| Cold open + Prologue | The Fundamentals (existing) | | The training floor | "Why is there a casserole dish full of invoices?" |
| **Act I** · The Invoice in the Casserole Dish | 4: Parry, Carl, Steve, Karen | 1: Bento | The strip mall: kitchen, grocery, serving hatch, front desk | Why is help being billed? |
| **Act II** · Property of the Front Office | 4: Davey, C-07, Rebooter, Clip | 5: Bobby, Squirrels, Broski, Knuckleton, Karatesaurus | The equipment cage, the entrance, the lab dock | Who decided we are assets, and who signed for it? |
| **Act III** · Three Shows, One Ceiling | 4: Baron, Pete, Val, Miss Direction | 4: Dan, Wynn, Glitterpunch, Mimen | The hall and stage, the parking lot | Who profits from the chaos? |
| **Act IV** · Rank, Salvage and Luck | 2: Panda, Belt Collector | 4: Kixalot, Nerfhammer, Pollo, Ronin | Lost property, the auction table | Who is selling us? |
| **Act V** · The Original Records | 6: Lin, Boo-Fu, Monk, Ink Fist, Doodle, Tia | 2: Crane, Margo | The archive, the reading room, the side entrance | What do they actually want? |
| **Act VI** · Closing Time | 4: Lee, Joe, Gramma, Ducktape | 1: Kwon | The building after hours, Room 6 | How did it start? |
| Finale | The Renewal Hearing (EVT-28) | | The Department's public mat | Can we win by the rules? |
| Coda | Thursday Dinner; post-credits | | The kitchen | |

On the key path the first gut-punch (Ducktape's statement) is the 8th campaign of 24, and every act has a set piece the player plays through rather than reads: the casserole dish (I), Ducktape standing up (II), Saturday (III), the Catalogue sliding together (IV), the scorched page and Clause 12 (V), the door opening (VI).

Each act ends with an **Interim Ruling**: the Board's Minutes, one sentence per finding on screen, the full text unlockable. Interim Rulings 1 to 5 are made "for the duration of these proceedings, while the Licensee holds its license" and lapse with it (BIBLE EVT-16). The finale makes them permanent. Side testimonies add their precedents to an **annex** of the act's ruling; the on-screen ruling needs only the key path.

1. *The Board Will Hear It.* Open Hearing granted; the Act I bouts entered from the Night Book. **Struck from your record:** "Instructor credential (black belt), issued in error."
2. *Persons, Not Property.* Registered equipment and unusual bodies are persons; every demonstration has a stop signal. The Wellness Retreat, which offered no stop signal, failed inspection and its booking is cancelled (EVT-19). **Struck:** "Equipment: field clerk, one unit."
3. *No Compelled Testimony; Tampering Noted.* **Struck:** "Compulsory interview: one hour, billable."
4. *The Catalogue Is Frozen.* Owner before finder; gifts are not costs. **Struck:** "Lot 22: one white belt (revocable)."
5. *Originals Outrank Copies.* One name, one person; a witness's own diary is an original; the renewal application is accepted as filed. **Struck:** "Duplicate enrollment: the Recruit (Form A), the Recruit (Form B)."
6. *Renewal.* The finale (section 5.7). **Struck:** "Registered party, assignable under cl. 12."

## 3. The order of the 41 campaigns

Read across: the position in full order; **K** (key testimony, with its key-path number) or **S** (side testimony); the campaign; what it adds; what it unlocks; and the narrator's two Night Book lines. The **tease** is read just before the campaign starts; the **bridge** is read just after it ends. On the key path, a key bridge is followed by the next key campaign's tease; in full order, by the next campaign's tease. Bridges never name the next campaign, and side bridges never carry plot, so either path reads cleanly. Writing budget: section 8.1.

**Cold open** (before The Fundamentals): "Entry. Tuesday. Eleven fifty-two p.m. A casserole dish has been delivered to the front desk. It contains invoices. It does not contain casserole. Noted." Then: "Earlier that day." The Fundamentals plays. Its last line: "One new white belt, certified. Minutes, not opinions."

**Act I opener:** "The door upstairs says ADMINISTRATOR and nothing else. At three a.m. there is a light under it, and nobody works up there at three a.m."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 1 | K1 | **Auntie Parry** · *The Last Clean Casserole Dish* | Parry's version of the Mustard Atrocity; the invoices cite WX-19 §4, and Gramma goes quiet at the number; the Demonstration Clause; the payment terminals arrive this week with FOLDWELL on them, a name only the narrator knows (her pay slip); the fee line "in any amount the Administrator deems instructional", and Sensei's mug; the renewal clock. | Clues: orange-dish @ 001-ch1; record; post-credits | "Mrs. Parry has come to collect her dish." | "Twelve-oh-four a.m. Parry called Gramma; I heard 'W X nineteen', then Gramma changing the subject to yarn. When I read out 'Administrator' tonight, Sensei put his mug down very carefully." |
| 2 | S | **Master Bento Blitz** · *The Lunch Rush of Doom* | *Side angle:* a kitchen is free only if more than one person may cook in it. Both cooks kept the free meal going for years; "There was no twentieth"; a recipe card with "needs nerve" in the margin (Corkboard). | Clues: orange-dish @ 023-ch1, controlled-burn @ 023-ch2; record; post-credits | "Bento has asked for a receipt for a dumpling." | "Somebody wrote 'needs nerve' in the margin of a recipe card. Mrs. Parry will not say whose hand it is." |
| 3 | K2 | **Coupon Carl, Black Belt in Fine Print** · *Buy One, Get Your Soul Back* | The copier copies promises, not ink. **The Recruit finds** a second receipt in Carl's PRICELESS sleeve: one jar of mustard, sold the morning of the Exhibition, navy yarn stuck to it. Parry recognizes the yarn and says nothing. | Clues: orange-dish @ 006-ch3; record; post-credits | "A coupon renewed itself twice while I was writing this sentence." | "Mr. Carl has left one receipt for safekeeping. It has yarn on it. Mrs. Parry looked at the yarn for a long time and said she was 'saving it'." |
| 4 | K3 | **Some guy named Steve** · *Some Guy Saves the Day (Against His Better Judgment)* | **Your record, line 1:** the ledger copies Steve's false black belt onto the Recruit. Steve and the Recruit refuse their credentials together, the first refusals on record. A "Placement Desk Nine" stamp on Steve's voucher (Corkboard prop). | Clues: orange-dish @ 033-ch3, belt-auction @ 033-ch3; record; post-credits | "A man named Steve has been billed for being an expert. So, this morning, has our new recruit." | "Coach Karen asked my name. The bell rang before I could answer, and she took my second-best pen instead. I will not see it again." |
| 5 | K4 | **Coach Karen** · *I Am the Manager Now* | The first non-standard witness (Bobby); every fee cites "the Agreement, cl. 9", and Sensei asks the narrator what that is; the Department's recording secretary signs a hall booking with no date, the bell rings by itself, and the hall is empty; the Board convenes the Open Hearing without her and appoints the narrator, minuted as "TEMP". | Clues: equipment-tag @ 005-ch1, membership-miscalc @ 005-ch3; record; post-credits | "The Department's postal queue is two thousand and eleven items long. Coach Karen says she is going over their heads." | "I am the acting recording secretary. I asked what it pays. The Board said 'acting'. Sensei asked me what 'the Agreement' was. I said I didn't know." |
| | | *Act I ends: Interim Ruling 1* | | | | |

**Act II opener:** "The Minutes say 'Recorded by: TEMP'. Upstairs the light under the door is on again, and the copier hums like it is trying to remember something."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 6 | S | **Sentry Bobby** · *I Am Not the Equipment* | *Side angle:* after twelve years as a target, choosing when to be hit. He says stop, on the record, and stays at the door because he wants to. Clip's attachment power (Corkboard). | Clues: carbon-copy @ 031-ch2, equipment-tag @ 031-ch1, membership-miscalc @ 031-ch1; record; post-credits | "First witness of the week: the sentry at the door. He asks that nobody hang their coat on him." | "Count at the door tonight: three squirrels. The register wants four signatures." |
| 7 | S | **Three Squirrels in One Gi** · *Motion Carried, Bottom Carried Harder* | *Side angle:* a constitution with a veto for every squirrel. The fourth count was the gi (Corkboard; also a board-space joke on the key path). | Clues: night-shift @ 037-ch2, membership-miscalc @ 037-ch1; record; post-credits | "Three squirrels have requested three chairs and one veto each." | "The Board says the gi has no vote. Noted." |
| 8 | K5 | **Wavey Davey** · *The Right to Bounce Back* | **Your record, line 2:** "Equipment: field clerk, one unit." A locked spring would silence Davey, because his thumps are how he talks. The lock order is a hazard rider from Fairly Reasonable Mutual, the firm whose adjuster wrote the Exhibition report. The Board's first finding that registered equipment is a person. | Clues: carbon-copy @ 040-ch2, equipment-tag @ 040-ch2; record; post-credits | "Something in the equipment cage is thumping in four-four time." | "Fairly Reasonable Mutual. I have now written that name three times." |
| | | *Special event: Witness Line* (5.4) | | | | |
| 9 | K6 | **Crash Test Dummy** · *Test Subject Has Left the Vehicle* | C-07's salvage claim was bought from a "Salvage Opportunities Bureau" (the first letterhead pinned to the Corkboard). **The Recruit finds** the order under C-07's chest decal; on it is the Administrator's stamp, three staple holes and no name, and Sensei knows it. | Clues: equipment-tag @ 007-ch2, controlled-burn @ 007-ch1; record; post-credits | "A salvage trolley was seen in the car park." | "Pen courtesy of Mr. Kwon. The stamp has three staple holes and no name, and Sensei looked at it the way you look at a phone number you used to know." |
| | | *Special event: Stop Signal* (5.4) | | | | |
| 10 | S | **Flaming Monk Dude Broski** · *Namaste, Please Stop Burning* | *Side angle:* wanted for his fire, he chooses a small flame. The Retreat's booking forwards to Room 6 (Corkboard). | Clues: controlled-burn @ 012-ch1; record; post-credits | "Broski has a sponsor. Broski is very excited. I am not." | "The sponsor's booking forwards to Room 6. Room 6 is upstairs. I have never been upstairs." |
| 11 | S | **Knuckleton the Brawler** · *Fists Are Not for Hire* | *Side angle:* nobody has ever asked him what his fists are for. "Strong does not mean property." | Clues: controlled-burn @ 019-ch1; record; post-credits | "A promoter has sent Knuckleton a contract in a cheerful font." | "Mr. Knuckleton said one whole sentence to the Board. I have underlined it." |
| 12 | S | **Karatesaurus** · *The Extinction of Boring Uniforms* | *Side angle:* the junior class the Retreat's sponsor listed as "disposable participants" puts on its own costume show on the lot the Retreat had booked. Pretending is not cheating. | Clues: controlled-burn @ 018-ch1; record; post-credits | "A child in a dinosaur costume has been classified as an exotic animal. I have objected on behalf of dinosaurs." | "Twelve chalk footprints on the parking lot, where the Retreat was meant to be. Kwon has decided not to mop them." |
| 13 | K7 | **The Rebooter** · *Your Memories Are Not Temporary Files* | The repair log's oldest ticket, "warning light taped", six years ago; under it, sixty service visits, each "deferred per authorization on file: maintenance slip, Room 6". The terminal and the copier are one system; the update is a reset aimed at witnesses; the transaction log saved, transfers to account -0606. | Clues: carbon-copy @ 036-ch1, equipment-tag @ 036-ch1; record; post-credits | "The terminal pinged at three a.m.: UPDATE AVAILABLE." | "The Rebooter asked me to keep his log in the drawer with the good pens. I have no good pens. Sensei sat at my desk until two with his toolbox on his knees." |
| 14 | K8 | **Mr. Clip** · *Some Assembly Not Required* | Clause 9 in full; the "Roof & Shared Services Agreement"; "not in our possession"; **Ducktape's statement** (EVT-37): he signed it, unread; Schedule A's grounds read aloud ("store-bought goods"); Gramma leaves and forgets her knitting. The second question: whose signature is on the slip upstairs? | Clues: carbon-copy @ 026-ch1, unattached-original @ 026-ch3; record; post-credits | "Mr. Clip has been promoted. He does not look happy." | "Sensei signed it. He said so, standing, in front of everyone. He signed one thing. So whose signature is on the slip upstairs?" |
| | | *Act II ends: Interim Ruling 2* | | | | |

**Act III opener:** "Sensei is reading every invoice himself, all two thousand, then ten years of his own rent statements; he stopped at one line and read it twice. There is toner on the stairs, leading up to the door."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 15 | S | **Disco Dojo Dan** · *The Last Dance, Again* | *Side angle:* grief for the old crew; he plays for everyone. The front office booked the best room for its own "reduced happiness" seminar and billed the Dojo (Corkboard). | Clues: last-dance @ 009-ch1; record; post-credits | "The dance floor has been sold three times. Mr. Dan would like a word with it." | "Mr. Dan played one record for the people who used to dance at the Last Dance. Nobody danced. Everybody stayed." |
| 16 | K9 | **Baron von Backflip** · *The Ceiling Shall Not Have Me* | Three shows sold for one Saturday under the dead club's name; the Last Dance's lot was bought and flattened by the same landlord who owns this strip mall; the Baron's ceiling bond lists the ceiling as "previously damaged (Wellness Exhibition, chair)": the roof has been broken for ten years. **Saturday** happens on this page (5.4). | Clues: last-dance @ 002-ch1; record; post-credits | "Three shows booked for Saturday. One ceiling. The Baron has bought a larger cape." | "The ceiling has been 'previously damaged' for ten years. Saturday is over. The cleaners swept until two, and nobody paid them." |
| 17 | S | **Whirlwind Wynn** · *Wind Advisory for Inflated Egos* | *Side angle:* a policy that makes her the only insured spinner in the building, safe and alone; she learned to spin in a room where everybody danced. The policy's prior-incident line, "WX-19 · incident time 19:52", and the adjuster's initials (Corkboard). | Clues: last-dance @ 041-ch1; record; post-credits | "Ms. Wynn has received a very flattering insurance policy." | "Nineteen fifty-two. I wrote it down because it was printed. Same initials as an old report." |
| 18 | K10 | **Punchline Pete** · *With Great Punch Comes No Responsibility Agreement* | **Your record, line 3:** "Compulsory interview: one hour, billable." The interviews are front-office publicity, and the script gives Pete lines to say *for* his guests. The Board rules that testimony can never be compelled. **The Recruit turns** the script's last page: a press release for renewal day, "Dojo License Lapses; Foldwell Steps In". | Clues: last-dance @ 028-ch2; record; post-credits | "A Mr. Pete has been hired to interview the hearing. The hearing includes our recruit." | "Someone has already written the newspaper for the day we lose." |
| | | *Special event: Do Not Editorialize* (5.4) | | | | |
| 19 | S | **Glitterpunch** · *Sparkle Is a Hazard Classification* | *Side angle:* pay the cleaners first. Her brightest show was one of Saturday's three, and that crew is still unpaid. The sparkle rights' letterhead is in the same typeface as C-07's salvage claim (Corkboard). | Clues: last-dance @ 013-ch3; record; post-credits | "Glitterpunch says the cleaners were never paid. I checked. They weren't." | "Glitter found in the front desk drawer. Same typeface on two letterheads. Probably nothing." |
| 20 | K11 | **Venue Val** · *The Event of the Afterlife* | The Tuesday with no date. The secretary's booking slip had no date either; Val writes one in, the bell rings by itself, and the Department's recording secretary walks out of the hall ("And you are?" "Night desk."). Joe has a schedule nobody wrote, and one key on his ring he won't use: Room 6. The ledger proposes deleting the least profitable occupant. | Clues: last-dance @ 039-ch1, night-shift @ 039-ch2, membership-miscalc @ 039-ch3; record; post-credits | "Ms. Val has three bookings for one room, and a Tuesday with no date." | "The real recording secretary walked out of a Tuesday with no date, read my minutes and said, 'You've been awake for all of it.' Mr. Joe showed me the one key he will not use." |
| 21 | S | **Master Mimen** · *The Quietest Riot in History* | *Side angle:* free to say nothing, he chooses to say something. He mimes Saturday's unpaid crew sweeping up, then asks the audience for the first thing he has ever asked for. | Clues: last-dance @ 024-ch2; record; post-credits | "Master Mimen has been told he must speak. He has declined, at length." | "(Master Mimen held up a card: PAY THEM.) It is the first thing he has ever asked an audience for." |
| 22 | K12 | **Miss Direction** · *Now You See the Evidence* | The job came from Room 6, in an envelope with three staple holes: make Boo-Fu's original waiver vanish. She switches it for a prop instead. Greed has become cover-up; the front office depends on copies. | Clues: last-dance @ 025-ch2; record; post-credits | "Miss Direction has an envelope. It has three staple holes. I know that stamp." | "They tried to make a ghost's waiver disappear. They are not just billing us any more. They are hiding things." |
| | | *Act III ends: Interim Ruling 3* | | | | |

**Act IV opener:** "Three staple holes on the envelope; three on Sensei's page. The phone behind the door upstairs plays hold music all night."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 23 | K13 | **Honorable Trash Panda** · *The Holy Grail Is a Yogurt Cup* | **The Recruit lifts** an orange lid out of a condemned crate: "Wellness Exh., unclaimed". A register page for "Lot 14" remits to account -0606, and the narrator knows the number. **Your record, line 4:** the next lot is "Lot 22: one white belt (revocable)", the Recruit's. A gift is not a cost. | Clues: night-shift @ 015-ch1, belt-auction @ 015-ch2, membership-miscalc @ 015-ch3; record; post-credits | "Lost property is full of belts." | "Item logged: one orange lid, unclaimed. I have a guess. Lot fourteen pays into account zero six zero six." |
| 24 | K14 | **The Belt Collector** · *Mint Condition, Morally Damaged* | Gramma's belt, mustard-stained, with a 20:00 instructor tag. **THE CLAIMS CATALOGUE:** on the Corkboard the four letterheads slide together onto one account number; one seller, Foldwell; Administrator D. Clipwell; proved against the Rebooter's log. He returns the belts, the Recruit's among them: owner before finder. | Clues: belt-auction @ 034-ch1; record; post-credits | "The Collector has been offered every revoked belt in the city. One of them is ours." | "D.C. is a man. I have his name. He has my pay slip." |
| | | *Special event: Recoverable Assets* (5.4) | | | | |
| 25 | S | **Sir Kixalot** · *The Order of the Steel-Toed Foot* | *Side angle:* honor without a certificate. An oath of voluntary service with no renewal clause, which the Board's annex records: voluntary service is not a cost. | Clues: belt-auction @ 032-ch3; record; post-credits | "A knight has been invoiced for kindness." | "Sir Kixalot swore an oath with no renewal clause. The Board did not know where to file it, so I did." |
| 26 | S | **The Nerfhammer** · *Working As Unintended* | *Side angle:* he enjoys the power for five minutes, then finds a beginner on his list. Annex: only the ordinary approval process may alter a record. | Clues: belt-auction @ 035-ch3; record; post-credits | "The Nerfhammer has been given permission to nerf people. He is enjoying it. That will not last." | "New rule: nothing changes a record without approval. I read my own employment contract. Nobody approved that either." |
| 27 | S | **El Pollo Rojo** · *The Chicken Is Not Company Property* | *Side angle:* the face is his; so is the choice of when it comes off. A crate of retired mascot heads are his old colleagues; the independent league. | Clues: belt-auction @ 011-ch3; record; post-credits | "El Pollo Rojo asks whether eggs count as company property. I checked. They do not." | "Seven mascot heads went home tonight, on seven heads. The league has no meal deals." |
| 28 | S | **Ronin Reroll** · *Snake Eyes for the House* | *Side angle:* infinite rerolls, paid for by somebody else; he rolls once and burns the contract. The "house" that issued it is the front office. | Clues: belt-auction @ 029-ch2; record; post-credits | "Mr. Ronin has been offered infinite rerolls, paid for by somebody else." | "One roll. He let it land." |
| | | *Act IV ends: The House (5.4), then Interim Ruling 4* | | | | |

**Act V opener:** "Account zero six zero six is registered at Room 6. Mr. Kwon asked, in writing, to inspect upstairs. It came back stamped 'leased space'."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 29 | K15 | **Librarian Lin** · *The Library Is Not a Mausoleum* | The order to burn the restricted cabinet came from Room 6; the original outranks the copy (the Archive's founding rule); how to tell a carbon from a stroke; a first-hand record is an original; one manual is missing. | Clues: unattached-original @ 021-ch2; record; post-credits | "The order to burn the archive came from upstairs." | "Lin says a first-hand record is an original. I am, apparently, an original." |
| 30 | K16 | **Boo-Fu** · *Death Is Not a Valid Mailing Address* | **The precedent:** the Board accepts a ghost's original over its copy. Every original now outranks its copy, the ruling the front office feared. | Clues: unattached-original @ 004-ch1; record; post-credits | "Boo-Fu has received a final notice and is taking it through the ceiling." | "The Board accepted a ghost's original over its copy. Upstairs, somebody dropped a stapler." |
| 31 | S | **Paper Crane** · *The Thousandth Rejection* | *Side angle:* the right to change shape. A document may change shape and stay valid (annex); Crane's first unordered crease. Clip mentions he has clipped "rejected: creased" to the Dojo's renewal 999 times (Corkboard). | Clues: unattached-original @ 027-ch2; record; post-credits | "Paper Crane has been asked to lie flat." | "Paper Crane made a crease nobody ordered. It looked very pleased about it." |
| 32 | K17 | **Blurred Monk** · *The Man Who Missed His Own Hearing* | **Your record, line 5:** the Recruit is enrolled twice, Form A and Form B, like the Monk's afterimages. One name, one person. **The Recruit notices** the edge of the lobby photograph, timestamped 18:41: a sleeve with an FRM badge, a clipboard, a shadow. The adjuster was writing an hour early. | Clues: unattached-original @ 003-ch2; record; post-credits | "The Blurred Monk has been invited to three meetings at once." | "The man at the door was writing at eighteen forty-one. I would like to know what." |
| 33 | K18 | **Ink Fist** · *In Permanent Ink, Against Orders* | A signature proves presence, not consent. Sensei's counterpart is a real stroke, but its back carries the impression of a service form: a grid and a line ending "...authorized by". | Clues: unattached-original @ 016-ch1; record; post-credits | "Ink Fist's signature is on forty verdicts he never signed." | "A signature proves presence, not consent. Sensei's was signed on top of something with a line that ends 'authorized by'." |
| 34 | S | **Margo Two-Forms** · *Form A, Form B, Bite Me* | *Side angle:* one person, any number of forms; choosing without apologizing. Her unified fold, one sheet with two seals, becomes the shape the narrator uses for the renewal application. | Clues: unattached-original @ 022-ch3, membership-miscalc @ 022-ch2; record; post-credits | "Margo has been charged for both halves of herself." | "One sheet, two seals. Ms. Margo says it would make a very good renewal application, if anyone filed one." |
| 35 | K19 | **Doodle Bopper** · *Please Do Not Erase Me* | Up the old copy chute behind the front desk (taped shut since the office upstairs moved in), Doodle reaches the copier's jammed feed path without setting foot in Room 6, and brings out the Rider's scorched first page: the parties, the WX-19 recital, the landlord's fifteen per cent. The original burned; that is why they fear originals, and why the roof leaks. | Clues: carbon-copy @ 010-ch3, unattached-original @ 010-ch2; record; post-credits | "Foldwell's brand desk would like a tidier Doodle." | "Fifteen per cent of every recovery to the landlord. That is why the roof leaks. Sensei read it twice." |
| | | *Special event: The Thousandth Filing* (5.4) | | | | |
| 36 | K20 | **Tia Three Gates** · *No VIP Entrance to a Broken Nose* | **Your record, line 6:** "Registered party, assignable under cl. 12." **CLAUSE 12:** behind the toll booth's premium clause, Plan 2 stapled to a carbon of Clause 12's page. If the license lapses, the lease and every registration on the Dojo's books go to Foldwell, and the Board's rulings lapse too. The press release makes sense. The spare side key goes on the hook. | Clues: controlled-burn @ 038-ch2, membership-miscalc @ 038-ch3; record; post-credits | "Tia has found a toll booth on the side door." | "If the license lapses, they get the lease and every one of us on their books. Still persons, the Board says. Persons with accounts." |
| | | *Act V ends: Unit 6 (5.4), then Interim Ruling 5* | | | | |

**Act VI opener:** "Renewal in nine days. Mr. Joe still carries a key he will not use, and the light under the door upstairs has not gone off all week."

| # | Path | Fighter · campaign | Adds to the whole story | Unlocks | Tease (before) | Bridge (after) |
|---|---|---|---|---|---|---|
| 37 | S | **Custodian Kwon** · *The Floor Is Not Your Mother* | *Side angle:* telling danger from evidence of life. The grandfathered stain is the Atrocity's; a gravy boat carries an adjuster's tag, "Exhibit 3: outside vendor goods, 18:40" (Corkboard). | Clues: night-shift @ 008-ch1; record; post-credits | "Mr. Kwon has asked to show me a stain." | "Kwon showed me the stain and said, 'Evidence of life.' The tag on the gravy boat says eighteen forty. The food was judged at seven forty-five." |
| 38 | K21 | **Late Bell Lee** · *Better Late Than Eternally Employed* | Lee's week, in order. Monday: the bell rings for whatever is written down (the second time he has seen it; the first was a woman walking out of a Tuesday with no date). Wednesday: the copy says "all hours", the one in the frame says 10:30, and since Boo-Fu's ruling the original wins. Thursday: his old bell log says 19:52, "rang before I touched it", so 19:52 was on paper before the fight. The Board orders the insurer's original. His campaign ends at 10:25 that night, with the frame in his hands. | Clues: night-shift @ 020-ch2; record; post-credits | "Lee's bell rang twice tonight for one written time." | "If Lee is right, someone wrote down the time of the fight before there was a fight. At ten twenty-five he took the closing notice off the lobby wall." |
| 39 | K22 | **Janitor Joe** · *Clock Out or Die Trying* | The cause of the endless shift: a duplicated closing notice, "Premises to be attended at all hours". Thursday's last bus: Lee holds the original up to the bell and the building closes for the first time in a year. **The Opening of Room 6:** the closure order, Joe's own key, the taped copier, the Warranty Void, and **the Recruit picks up** the slip with the ghost signature. *Entry. My fourth night* (5.4) plays as the door opens. | Clues: night-shift @ 017-ch2; record; post-credits | "Mr. Joe's time sheet says his shift ends at infinity." | "This morning the front office took the Night Book from my desk. Agency property, they said. They took the one with the coffee ring. You are listening to the other one." |
| 40 | K23 | **Gramma Uppercut** · *The Scarf of Unreasonable Length* | Why she did it (so Parry would win) and ten years of guilt. **The Mustard Testimony:** Bob's certificate; the insurer's original WX-19, received at 18:40, its incident time printed in advance and its exclusions a menu of twenty, four ticked afterwards. The teaspoon cost nothing. | Clues: orange-dish @ 014-ch1, controlled-burn @ 014-ch2; record; post-credits | "Mrs. Parry has signed Mr. Carl's receipt out of the drawer. Gramma has received a retirement notice in a casserole dish." | "Gramma told the Board everything. Parry left the room, then came back with two plates. I gave Gramma her knitting back." |
| 41 | K24 | **Sensei Ducktape** · *The Fix That Stuck Too Long* | **The match:** his counterpart laid over the slip; one unread signature let Foldwell in and put off the copier's service until it broke; the "premises service charge" was Clause 9. He reads it aloud. | Clues: carbon-copy @ 030-ch1, equipment-tag @ 030-ch2; record; post-credits | "The signature on the slip is still unexplained. Sensei has asked to see it." | "He signed it at my desk ten years ago, on top of the slip, after the roof, after the mustard. Tomorrow is the Renewal." |
| | Finale | **The Renewal Hearing** (EVT-28; 5.7) | Five claims, five exhibits presented by the player; Clipwell contests the Recruit's own record and loses; the license is renewed; Karen returns the pen; Ida Holloway signs. | Interim Ruling 6; the Board's full ruling; the Night Book complete | | "My name is Ida Holloway. I was there. Every night." |
| | Coda | **Thursday Dinner** and post-credits | On screen, four images: roofers on the roof; the tarp folded; Ida in the empty chair; mustard on the side. Everything else is in the Night Book and the post-credits (5.7). | Sequel hooks EVT-30 to EVT-35 | | |

## 4. Why this order

- **The cold open hooks before the tutorial.** The best image in the material, a casserole dish full of invoices at 11:52 p.m., comes first; The Fundamentals is "earlier that day", so the tutorial is already part of the mystery (CR-17).
- **Act I is everyday people** (a cook, a coupon clipper, a man who wanted coffee, a safety coach) because the first feeling should be "that's not fair", before anything supernatural. It runs on the Department's slow, ordinary process, so the player understands why Karen drags the Board on site.
- **Act II is the equipment and consent act.** It explains the mechanism, and its consent rulings become rules of every later bout. It ends with Ducktape standing up and with the second question, whose signature is on the slip upstairs, so the second half has an object to chase (CR-09).
- **Act III widens to performers, venues and insurers**, around one night the player actually plays through: Saturday (CR-16). It ends with Miss Direction, the turn from greed to cover-up.
- **Act IV is short and sharp.** Two key testimonies; four letterheads slide into one account; the narrator chooses a side.
- **Act V is the legal act, with real stakes.** Originals outrank copies; a signature proves presence, not consent; a diary is an original. The scorched page explains the leaking roof; Tia ends the act with the motive.
- **Act VI is the root, in chronological order** (CR-11). Lee works out the closing notice; Joe's campaign shows it work and opens the door; Gramma and Ducktape, the two elders, each learn that the thing they blamed themselves for was turned into a business by someone else.
- **Twins are apart.** Pete and Mimen, Kixalot and Pollo, the Monk and Margo, Crane and Margo are never back to back, and each pair now has two different angles (CR-04).

## 5. The board

### 5.1 Shape

Each campaign is one printed **page** of the act's board, styled after that fighter's paperwork: Parry's recipe card, the Baron's playbill, C-07's test log, Lin's catalogue card, Joe's time sheet. The act's map shows the pages as a path through the building, with the locked ADMINISTRATOR door drawn at the top of every map; in Act VI the door is drawn open.

- **Standard board:** `Tease → Opening scene → 3-5 spaces → Chapter 1 → 3-5 spaces → Chapter 2 → 3-5 spaces → Chapter 3 → 3-5 spaces → Ending → Post-credits (optional) → Bridge`
- **Short board:** `Tease → Opening scene → Chapter 1 → 3 spaces → Chapter 2 → Chapter 3 → Ending → Bridge`

Movement: a spinner (1-3), with forks between a short risky route (more encounters, more Torn Pages) and a long safe route (more rest). Chapter arenas are fixed stops. Special events are fixed stops at both lengths. A chapter reveal longer than the budget (8.1) is split: its later boxes are placed on the next spaces as a Torn Page or a Thursday Dinner line (on the Short board they move to the ending scene), so nothing is lost.

### 5.2 Space types (all tied to the story)

| Space | What it is in-world | Effect (uses existing systems) | Tied to |
|---|---|---|---|
| **Chapter arena** | A sanctioned demonstration bout under the Demonstration Clause. Act I: filed by Demonstration Notice, logged in the Night Book. Acts II-VI: minuted live at the Open Hearing. | The authored campaign chapter (Quick Duel; edition from the edition policy, section 7) | the campaign |
| **Encounter** | Someone or something from the act's events turns up | A bout from the act's Encounter Deck (5.3) | EVT per card |
| **Elite** | An existing boss crosses the Dojo's path | Boss Blitz encounter (5.5); drops a Locker item | EVT per boss |
| **Torn Page** | A scrap of one of the five documents (WX-19, the Roof Rider, the maintenance slip, the Night Book, the transaction log), or the overflow of a long reveal. It only ever shows what the player has already learned. | Read by the narrator; pinned to the Corkboard | EVT-08 to EVT-11, EVT-14 |
| **Witness** | A fighter whose campaign you finished steps in | Join your corner for this page (one assist) | relationship pairs |
| **Thursday Dinner** | Parry's weekly dinner | Rest and heal; a Parry and Gramma mustard exchange that changes every act (5.6) | EVT-08 |
| **Lost & Found** | Panda's cabinet | Take one loaner card from the run's edition | EVT-22 |
| **Snack-Fu 5000** | The lobby vending machine | Trade HP for a card, as on the Ladder | EVT-07 |
| **The Auditor** | The Temporary Auditor with his terminal, the same man every act (5.6) | Pay a "fee" (HP) or contest it: a bout against a Carbon, never against him | EVT-13, EVT-17 |
| **The Dummy** | The training Dummy, getting stranger every act (5.6) | Free practice bout; small heal | EVT-15 |
| **Special event** | A scripted story moment (5.4) | Narrated choice or scene | per event |

### 5.3 Encounter decks (one per act; drawn at random, each card names its event)

Encounter opponents are always one of:

- **Carbons:** carbon-grey paper duplicates the ledger raises from duplicate registrations to "collect" (BIBLE glossary). They use the copied fighter's own character card with a carbon-grey treatment; they carry a printed invoice slip and their only words are that invoice read aloud ("AMOUNT DUE: ONE REMATCH"); they burst into paper when beaten. Rules: **never juniors** (no Karatesaurus Carbon); never the current campaign's own fighter, **except** in the one scripted Act V card *Duplicate You* (so every card that names a specific Carbon carries an `excludedOnPage` field, shown in the table as "not on X's page"); a Carbon of Master Mimen or of the squirrels holds up its invoice slip in silence and never speaks; a Carbon of Wavey Davey has its slip taped to its stem and shown on its caption device, and never holds anything or speaks; a Carbon of Sentry Bobby has its tag pinned to its chest and its clipboard leaning against its base, and never holds anything; gone after the Renewal. Carbons are not the Blurred Monk's afterimages, which are his own and harmless; the narrator says so the first time one appears in Act V. Carbons of side-testimony fighters can appear on the key path; they show only the invoice, never that fighter's story.
- **Friendly spars** with fighters whose campaigns are complete, using their authored relationship lines.

| Act | Card | Event | What happens |
|---|---|---|---|
| I | Rescue Invoice | EVT-17 | A Carbon arrives to bill you for being helped up last chapter. Win: a Torn Page quoting the invoice's citation, 'WX-19 §4'. |
| I | Twelve-Minute Renewal | EVT-13 | A coupon renews in your pocket; a Carbon of Carl collects. Win: the narrator quotes the renewal clause. (Not on Carl's page, #3.) |
| I | Free Lunch | EVT-17 | Bento's queue; heal; Bento says a meal is not a purchase. |
| I | The Bell Rings Early | EVT-09 | Lee's bell rings before you land; move one space on. Narrator: "Somebody check the time on that." (Foreshadow.) |
| I | Not Store-Bought | EVT-08 | A circuit judge's old scorecard blows past; the narrator quotes the line "tastes store-bought". |
| II | Inventory Tag | EVT-18 | A tag tries to attach to you; a Carbon of Bobby, tag pinned to its chest, its clipboard leaning on its base, recites the inventory number. Win: Board precedent card. (Not on Bobby's page, #6.) |
| II | Stop Card | EVT-19 | Mid-bout, you may give the stop signal for a reward. Teaches the rule the Board makes standard. |
| II | Salvage Trolley Sighting | EVT-18 | Madam Misdemeanor's trolley rattles past; hide (skip) or follow (a Carbon bout). Foreshadows Act IV. |
| II | Sponsor Envelope | EVT-19 | A fireproof envelope offers "disposable" glory; decline (heal) or open (bout vs a Carbon of Broski). (Not on Broski's page, #10.) |
| II | Factory Reset | EVT-21 | The terminal pings UPDATE AVAILABLE; refuse it and fight off a Carbon of the Rebooter. (Not on the Rebooter's page, #13.) |
| II | Membership by Uniform | EVT-24 | The register says four members. Count them yourself. The narrator writes down your count, not hers. (On the key path this card carries the squirrels' gi joke.) |
| III | Three Playbills | EVT-20 | Choose one show; the other two refund. Each choice gives a different Torn Page. (Drawn only before Saturday.) |
| III | The Adjuster's Clipboard | EVT-09 | An exclusion form for something you did last week; contest it (Carbon bout). |
| III | Compulsory Interview | EVT-21 | A microphone on a stand; decline (Mimen's thank-you card) or speak (no penalty; the narrator notes it). |
| III | Exclusive Booking | EVT-20 | A Carbon claims your space was sold to it. |
| III | Deposit Withheld | EVT-20 | The narrator finds the refunds routed upstairs. |
| III | Cleanup Not Included | EVT-20 | Help the unpaid crew (rest) and the credits gain a name. |
| IV | Another Lot | EVT-14 | A register page lists another fighter's registration as a lot: a random eligible fighter, never a junior and never the page's own fighter. A Carbon of that fighter collects; the narrator quotes the lot line. Win: a register Torn Page. (Drawn only after Panda's chapter 2.) |
| IV | Finders Keepers? | EVT-22 | Return a named belt (Witness gratitude) or keep it (nothing happens; the narrator notices). |
| IV | One Roll | EVT-22 | Ronin's die: accept the result, and you get it. |
| IV | Revoked! | EVT-22 | A Carbon of the Nerfhammer marks you overtuned. (Not on the Nerfhammer's page, #26.) |
| IV | Chivalry License | EVT-14 | A fee for defending someone. Contest it. |
| IV | Mascot Head Crate | EVT-14 | Return them; the narrator logs it. |
| V | Destruction Order | EVT-21 | Rescue a card from the burn bin (a loaner card from the run's edition). |
| V | Carbon Offset | EVT-23 | Ink Fist's lesson: tell the copy from the original (a choice puzzle; correct = Torn Page). |
| V | Duplicate You | EVT-23 | **Scripted exception:** a Carbon of your own fighter claims to be the original. One name, one person. (Never drawn in Karatesaurus's campaign.) |
| V | Reading Room | EVT-23 | Lin lends a technique for this page (a loaner). |
| V | Toll Booth | EVT-13 | The side door charges; take Tia's third gate (detour) or pay HP. |
| V | Margin Doodle | EVT-12 | A crayon doodle in the Night Book's margin waves at you. (Narrator: "I don't know how that got there.") |
| VI | Lights Out | EVT-25 | The building is dark; a phantom mess calls up a Carbon of Custodian Kwon, citation book open, to cite you for it. (Not on Kwon's page, #37.) |
| VI | Endless Shift | EVT-25 | The clock prints infinity; ring Lee's bell to skip ahead. (Not drawn after Joe's chapter 2.) |
| VI | Wet Floor | EVT-25 | Chief Inspector Buffer's sign; slip (lose HP) or walk the long way. |
| VI | Plumbing Issue | EVT-12 | Toner on the stairs; follow it toward Room 6 (Torn Page: the slip; drawn only after Joe's chapter 3). |
| VI | The Lid | EVT-08 | An orange lid on the key hook. The narrator: "I have a guess whose this is. I am frequently wrong about lids." |

The round 6 Act I card *The Auditor's Terminal* is retired: the Auditor is now his own space with his own lines (5.6).

**Torn Pages the deck awards** (each the paper itself, never more than the player has learned): *Twelve-Minute Renewal*, the coupon's back, "One lifetime of karate, four cents. This lifetime renews every twelve minutes." (Carl's opening), and "Each copy carries a renewal clause the one before it did not." (Carl ch1); *Three Playbills*, three posters for one hall, each "THE LAST DANCE. Saturday, the hall. EXCLUSIVE." with the Baron promising "the finest finale of your life", "a finale with variations" or "Please do not touch the cape" (his opening and ch1); *Another Lot*, "Lot: one registration, holder named overleaf. Remit to: account -0606." (Panda ch2's register); *Carbon Offset*, the method as entered, "date, pressure, offset" (Lin ch2); *Plumbing Issue*, the toner ending at Room 6's door and the slip from its in-tray, "a signature nobody remembers" (Joe ch3). The playbills are also dealt by Act III's Torn Page spaces, so every act now has at least two.

**Office Incidents** (round 8). Besides the choice and puzzle cards above, each act's "?" spaces deal short incidents written as data (`incidents[]`). Every act now has at least three. Each stays inside what its act has revealed by the chapter named.

| Act | Incident | Event | From | What happens (choices) |
|---|---|---|---|---|
| I | Help, Itemized | EVT-17 | Parry ch2 | The Recruit helps a student up; an invoice arrives first, "Assistance, instructional, per WX-19 section 4." File a Demonstration Notice (Carbon bout) or help the next one up anyway (HP; the page's fighter remembers it). |
| I | The Second Witness | EVT-05 | Parry ch2 | A Demonstration Notice's bout needs two witnesses and has one. Stand as the second (max HP; a witness attends and signs nothing: the finale keeps the first signature made on purpose) or go on to the mat (move on). |
| I | A Benefit in Kind | EVT-13 | Parry ch2 | Parry's leftovers on the front desk; the terminal lists them as a benefit in kind, and Parry covers it with a tea towel. Eat now (heal) or keep the tub (the leftovers-tub Desk Item). |
| V | The Original in the Bin | EVT-21 | Lin ch1 | An original attendance slip in the burn bin; "The original outranks the copy. Somebody upstairs would rather it didn't." Carry it to Lin (max HP) or leave it. |
| V | Two Fees, One Student | EVT-23 | Monk ch2 | A register bills one student twice, Form A and Form B. "One name, one person." Strike the duplicate (Carbon bout) or pay both for now (HP). |
| V | Sign Here | EVT-23 | Ink Fist ch3 | A sign-in sheet whose small print runs on to a second page. "A signature proves you were there. It does not prove what you agreed to." Read both pages (max HP, one space back) or sign unread (a gamble). |
| VI | The Tarp | EVT-10 | any page | Rain, the sagging tarp, a full bucket. "Ten years of buckets. Every one a cost recovered, and fifteen per cent of it to the landlord." Empty the bucket (heal) or hold Sensei's ladder (max HP). |
| VI | Nobody on the Line | EVT-13 | any page | The front-desk phone at three a.m., nobody there; she answers anyway, "It is in my job description, and it is polite." Answer the next (heal) or let it ring (move on). |
| VI | Written Down | EVT-25 | Lee ch1 | Lee's bell rings with nobody at the rope. "Somewhere in this building, somebody has written down now." Find the paper (a gamble) or keep walking (move on). |

### 5.4 Special events (scripted; placed, not drawn)

Every special event is on the key path. Each is one short scene: at most four text boxes (8.1).

| Event | Act | Placement | What happens | Tied to |
|---|---|---|---|---|
| **Cold Open** | Prologue | Before The Fundamentals | The casserole entry; "Earlier that day." | EVT-13, EVT-15 |
| **A Memo From Upstairs** | I | After Steve | A memo with an ordinary FRONT OFFICE rubber stamp (not the triplicate stamp, which goes only on countersignatures and execution endorsements) tells her to accept every invoice. It ends "Dictated but not read. D.C." She notes, flatly: "D.C. Probably a department code." (She later moves the original into her private Night Book; finale evidence.) | EVT-11, EVT-28 |
| **The First Minutes** | I | End of Act I | The Board appoints her acting recording secretary and enters her Night Book for Act I as the first Minutes, headed "Recorded by: TEMP". Interim Ruling 1. | EVT-16 |
| **Witness Line** | II | After Davey | She is told to sign, as witness, the front office's execution of a salvage order brought by an outside claim holder. She refuses. Her pens are confiscated as "Foldwell property". From now on her bridges credit borrowed pens. | EVT-18, EVT-28 |
| **Stop Signal** | II | After C-07 | The Board asks the Recruit to demonstrate stopping a bout on request, and adopts the stop signal for every demonstration. (Knuckleton's sentence, "Strong does not mean property", is added to the standard's annex later, in his side chapter 3.) | EVT-19 |
| **Ducktape's Statement** | II | End of Act II (Clip ch3) | "Not in our possession." Ducktape stands, confesses and opens his toolbox. The narrator reads Schedule A's grounds into the Minutes. Gramma leaves and forgets her knitting. Interim Ruling 2. | EVT-37, EVT-09 |
| **Saturday** | III | Baron's page, before chapter 3 | All three Last Dance shows arrive at once. Captain Cone jams the parking lot (the Act III elite). The Baron's duet (his chapter 3) is the one show that goes on; Val keeps the exits open; any Witness the player already has may step in (by Saturday only Dan's side testimony can be finished: he holds the floor). Glitterpunch's crew and Wynn's landing square belong to their own campaigns' memories of Saturday. At 2 a.m. the crew sweeps up. Nobody pays them. | EVT-20 |
| **Do Not Editorialize** | III | After Pete | A memo tells her to stop "editorializing". A cassette is clipped to it, and for the first time the player reads Director Clipwell's own words, as a printed cassette transcript: warm, brisk, apologetic, dictating to nobody ("Cassette transcript: ...and thank the night desk for her enthusiasm, full stop. Dictated but not read."). That night she starts writing the whole Night Book out again, by hand, in her own notebook, and moves the original memos into it. | EVT-11, EVT-21 |
| **The Envelope** | III | End of Act III | Miss Direction lays the stamped envelope on the front desk. Interim Ruling 3. | EVT-21 |
| **Recoverable Assets** | IV | After the Belt Collector | The register is read into the Minutes, lot by lot, against the Rebooter's log, and the Board takes the log into its custody. They give her a receipt ("Nobody has ever given me a receipt."). She rings the number on the letterhead: hold music, then a recorded message in the cassette's dictating style, shown as a transcript: "Your call is important to the Administrator." | EVT-14, EVT-28 |
| **The House** | IV | End of Act IV | The front office hands her a renewal of her agency contract with a "retention bonus" and a confidentiality clause. A choice is shown and she makes it: she declines, and declares the Night Book, both copies, evidence. If Ronin's testimony is done: "One roll. He let it land. So will I." Interim Ruling 4. | EVT-14, EVT-21 |
| **The Thousandth Filing** | V | After Doodle | The renewal application comes back from upstairs stamped "Rejected: creased", for the 999th time, by the office whose job is to file it. She stops waiting for a thousandth. She takes it to the Board herself, creases and all (folded one sheet, two seals, if Margo's testimony is done). The Board accepts it as filed and sets the renewal date on screen. | EVT-21, EVT-16 |
| **Unit 6** | V | End of Act V (Tia ch3) | Plan 2 and the carbon of Clause 12, pinned inside the toll booth: the plan the courier promised Sensei "to follow by post". Interim Ruling 5. | EVT-10, EVT-12 |
| **The Closure Order** | VI | Before Joe ch3 | The Board closes the building, leased space included. The narrator minutes the order and hands it to Joe. He takes the Room 6 key off his own ring. | EVT-26 |
| **Entry. My Fourth Night** | VI | Joe ch3, as the door opens | The one flashback in Story Mode, from the Night Book's first week (CR-07): "Entry. My fourth night. Eleven forty p.m. A noise upstairs like a printer clearing its throat. Then paper came down the stairs, more paper than there was upstairs, and toner seeped through the ceiling tiles. Every phone rang at once with nobody on any of them. Mr. Joe stood at the bottom of the stairs with his keys in his hand and did not go up. In the morning the office upstairs said: plumbing. I wrote down: plumbing. Quiet night." | EVT-12, EVT-26 |
| **Agency Property** | VI | After Joe | The morning after Room 6 opens, the front office takes the official Night Book from her desk. It takes the copy with the coffee ring (Joe's bridge). | EVT-21, EVT-28 |
| **Bob's Certificate** | VI | Before Gramma ch3 | Bob, the Fundamentals examiner, brings the folding chair's certificate: "Awarded to Folding Chair, 7:55 p.m.", signed by the event judge. | EVT-08, EVT-09, EVT-27 |
| **Five Exhibits** | VI | After Ducktape | The Corkboard becomes the evidence folder for the Renewal: the five exhibits are pinned in a row, ready to present. | EVT-28 |

### 5.5 Elite encounters (existing bosses, used where the story puts them)

| Act | Boss (existing) | Why here |
|---|---|---|
| I | Snack-Fu 5000 (DDB-BPR-CORE-009) | The lobby's cursed vending machine has swallowed the lunch-line's change; refunds are now "instruction fees". |
| II | Sister Cinder (DDB-BPR-CORE-008) | Counsel for the Flaming Monks, objecting to the Wellness Retreat marketing monastic fire without consent (EVT-02, EVT-19). She is not a villain, just on fire. |
| III | Captain Cone (DDB-BPR-CORE-002) | Saturday: three sold-out shows have jammed the parking lot, and he has closed the only route out (EVT-20). Fought inside the Saturday event. |
| IV | Madam Misdemeanor (DDB-BPR-CORE-007) | Her trolley carries off catalogue lots at checkout. Her reason is her own: every salvage order comes with a temporary trolley permit, and she wants the permanent license her trolley never had (EVT-18). She is a customer, not Foldwell. |
| V | Archive of Practical Fighting Wisdom, Now Upright (DDB-BPR-CORE-001) | The destruction order has panicked the cabinet; it refuses to release records it believes will be burned (EVT-21). Win by proving the reading room is safe. |
| VI | Chief Inspector Buffer (DDB-BPR-CORE-004) | Patrols the phantom messes after hours (EVT-25). |
| VI | The Warranty Void (DDB-BPR-CORE-010) | The copier's never-finished "assembly required" service robot, finally arriving in Room 6 for its first visit; it fights the clean-up because it expects to be scrapped with the copier for a defect it did not choose (EVT-26). |
| Finale | Director Clipwell and the Three Staplers of Doom (DDB-BPR-CORE-005) | The Administrator contests the Recruit's record under the Demonstration Clause (5.7). Phases use the existing concepts: *Enrollment*, *Late Fees*, *Termination Notice*. A contextual appearance; the Takeover brings him back in a new role (canon-log D-03). |
| Post-credits | Chairman Foldwell (DDB-BPR-CORE-003), Lord Leasehold (DDB-BPR-CORE-006) | Cameos only; their fights belong to The Corporate Takeover. |

### 5.6 Running gags that carry the story

**Thursday Dinner, the mustard thread** (one exchange per act; Parry and Gramma; existing voices). Each exchange stays inside what that act has revealed:

| When | Exchange |
|---|---|
| I (any page) | Parry: "Mustard on the side. As a warning." / Gramma: "Mustard on the side. As a hope." |
| II (pages before Ducktape's statement) | Parry: "Carl's receipt had yarn on it." / Gramma: "Lots of people knit, dear." / Parry: "Navy." / Gramma: "Pass the beans." |
| III (the first Act III page you play) | Gramma: "You've gone quiet about the mustard, dear." / Parry: "I'm saving it." |
| III (later pages) | Parry: "The Baron's ceiling is 'previously damaged'. Since the Exhibition. Funny." / Gramma passes the potatoes without a word. |
| IV (after the Belt Collector's chapter 1) | Gramma: "That belt the Collector wears..." / Parry: "I saw." / Neither has dessert. |
| V (any page) | Parry sets an extra chair. / Gramma: "Who's that for?" / Parry: "Whoever has something to explain." |
| VI (Ducktape's page, the only Act VI page after Gramma's testimony) | Parry: "Pass the mustard." / Gramma: "...Really?" / Parry: "On the side. I'm not an animal." |
| Coda | The Night Receptionist sits in the empty chair. There is mustard on the side. The roof does not drip into it. Nobody mentions either. |

Act VI pages before Gramma's carry no mustard exchange: the narrator notes that Parry and Gramma sat at opposite ends. Clip's page has no exchange after its chapter 3, because the statement ends the page.

**The Temporary Auditor** (CR-06; supporting-cast `NPC-TEMP-AUDITOR`, never a boss). The same cheerful, apologetic man at the Auditor space every act, terminal first. His lines get worse as the player learns more, and he never notices:

| Act | Line |
|---|---|
| I | "Just reconciling! It's a fee, not a judgement. Is the complimentary biscuit a benefit in kind?" |
| II | "Have you been inventoried? It's very quick. You won't feel depreciated." |
| III | "The press would love a quote from you. That one's billable, sorry." |
| IV | (`availableAfter: 015-chapter-2`, when the Recruit's record gains line 4) "Your belt's in Lot twenty-two. I could get you a good price on it. On you, I mean." Before that, on Panda's page: "Stocktaking week! Everything gets a little number. Nothing personal." |
| V | "Please don't take it personally. You're an asset class." |
| VI | (after Room 6 opens; the terminal is switched off) "I only ever reconciled. Do you think I'll need a reference?" |
| Finale | He sits in the public gallery with his terminal in his lap, switched off, and claps when the Dummy falls over. |

**Director Clipwell, read before he is seen** (CR-06). Every memo from upstairs ends "Dictated but not read. D.C.", the mirror of the signature Ducktape never read. From Act III the memos come with his dictation on a cassette (Do Not Editorialize); in Act IV his recorded message answers the phone (Recoverable Assets); both are shown as printed transcripts; in Act V a dictation is clipped to the 999th rejection ("Creases are a quality issue, full stop."). When he appears at the Renewal Hearing, the player already knows how he talks. The Three Staplers of Doom close on the Board's copy of the ruling and leave three holes in a row: the triplicate stamp was never a stamp. It was his staplers.

**The Dummy** (the Fundamentals training Dummy, never C-07), stranger every act: I, it has been issued a rescue invoice for being helped off the floor; II, it is inventoried as both student and equipment and seems fine with it; III, it has somehow sold out three shows; IV, it is register "Lot 0: priceless (unsellable)"; V, Lin files its attendance certificate as one of the building's oldest originals; VI, the Board appoints it a non-voting member ("It has never once interrupted"); finale, it falls over in what Alice insists is applause. The lines at the Dummy space (round 8):

| Act | Line |
|---|---|
| I | "Entry. The training Dummy has been issued a rescue invoice for being helped off the floor. It has filed no notice to contest it. It seems to be thinking about it." |
| II | "The equipment register lists the training Dummy twice: once as a student, once as equipment. It seems fine with both." |
| III | "The training Dummy has somehow sold out three shows. It has not left its corner of the hall. The reviews are very good." |
| IV | (from Panda ch2, when the register's lots are known; no line before it) "Register page, last line: 'Lot 0: one training Dummy. Priceless (unsellable).' The only line on the page I agree with." |
| V | (from Lin ch1, when the Archive and its originals are known; no line before it) "Librarian Lin has filed the training Dummy's attendance certificate with the building's oldest originals. It has never missed a class." |
| VI | (Minutes) "The Board appoints the training Dummy a non-voting member. Reason, as minuted: 'It has never once interrupted.'" |
| Finale | "The training Dummy falls over in what Alice insists is applause." (The Fundamentals' own line.) |

**The pens** (from Act II): bridges and callbacks credit a borrowed pen and its lender ("Pen courtesy of Mr. Kwon."). At the finale Coach Karen returns the second-best pen she took in Act I, and the narrator signs with it.

**Her name** (CR-15). Karen asks it in Act I and the bell rings first (Steve's bridge). The Minutes say "Recorded by: TEMP" from Act II. In Act III the real recording secretary asks "And you are?" and she says "Night desk." The finale answers it.

### 5.7 The Renewal Hearing (finale; CR-10)

The hearing is played, not read. The Board sits; Director Clipwell, in person for the first time, makes five claims. After each, the player opens the Corkboard and **presents** one exhibit. A wrong exhibit costs nothing but a dry line from the narrator ("That is a lid." for the orange lid; for anything else, "That is a very good exhibit. For something else.") and a second try. A right one gets a one-sentence ruling on screen.

| Clipwell's claim | Present | Ruling on screen |
|---|---|---|
| "The Licensee authorized every deferral. It's signed." | The maintenance slip (exhibit 3) | "A carbon proves presence, not consent." |
| "Clause 9 is in a signed agreement." | What survives of the Roof Rider (exhibit 2) | "A clause written on a bad-faith report binds nobody." |
| "Every claim we sold was a valid claim." | The Rebooter's transaction log (exhibit 5) | "Copies of claims are void, and so is every sale of them." |
| "The witness's diary is a copy." | The private Night Book (exhibit 4). Lin answers: "A copier copies. A witness remembers." | "A witness's own hand is an original." |
| "The roof was the tenant's own fault. The insurer said so." | The insurer's original WX-19 (exhibit 1) | "Bad faith goes back to where it started. The insurer reopens the claims." |

Then Clipwell says, pleasantly, "Every invoice was technically authorized," and invokes the Demonstration Clause to contest the newest record on the Dojo's books: **the Recruit's** ("Registered party, assignable under cl. 12"). The Recruit and a chosen corner fight **Director Clipwell and the Three Staplers of Doom**. Victory: the last line on the Recruit's record is struck; the ledger is closed; Clauses 9 and 12 are struck; the license is renewed; the interim rulings become permanent; the copier's retirement is confirmed (it went to the Scrap Pile in Ducktape ch3). Coach Karen returns the second-best pen. **Ida Holloway** signs the Minutes, in full; the Department's recording secretary signs beneath her as witness and hands them back: "Yours. You were awake for all of it."

**The Board's full ruling** (an unlockable document, never read out in full) holds the six findings exactly as BIBLE EVT-28 sets them out, including the money: the cleanup crews' back wages, the bookers' refunds, the insurer's ten years of interest, the void policies and the service-charge refund. Side testimonies add their annex precedents to it.

**The coda on screen** is four images with one narrator line each: roofers on the roof ("Roofers on the roof, paid by the people who should have paid ten years ago. The bucket in the hall has retired."); Ducktape folding the tarp ("Sensei took the tarp down and folded it into a square. He kept the tape."); Ida in the empty chair ("Mrs. Parry keeps a chair for anyone who hasn't yet found their way home. I sat in it. Nobody asked me to move."); mustard on the side ("Mustard on the side. Not as a warning, this time. As a hope."). The rest goes to the Night Book's last pages and the post-credits: the insurer's cheque with the adjuster's initials; Gramma's yarn; Kwon delivering the crews' envelopes; the Baron's "royal dividend" spent on Dan's drink tickets, in lemonade; the lid tried on the orange dish (it fits neither); Chairman Foldwell reading the Minutes; Leasehold's "The lease is still mine."; the copier's last hum; a recall notice; a league poster; a missing manual.

## 6. What carries between campaigns

| Carries across the whole of Story Mode | Resets each campaign run |
|---|---|
| **The Corkboard:** case-file evidence (existing caseClues), Torn Pages, Interim Rulings, the trading-name letterheads (props: they slide together in Act IV), and the five exhibits for the finale | Deck, HP, loaner cards, Locker items |
| **Your record (CR-05):** the Recruit's registration card, always one tap away. One copied line per act, struck at the act's Interim Ruling; the last struck at the finale | Spare Uniform (one per run) |
| **Your corner (Witnesses):** each completed campaign's fighter, and every fighter you beat in it, can be called in later for one assist per page, with their authored ally line. The assist is a one-shot from existing systems (e.g. +1 starting Focus, as Job Board relationship synergy already does, or one loaner card); no permanent power | Route choices on the page |
| **The Night Book:** flags the narrator calls back to (a 1-HP win, the third retry, a returned belt, a declined interview, a Witness helped, a borrowed pen, a side testimony played) | |
| **Claims Cleared:** a ledger counter that starts at 2,113 and drops with every chapter; zero at the finale (cosmetic) | |

**What the Recruit finds** (one key object per act, picked up by the player's own hand on a board space right after the chapter whose victory finds it, as in BIBLE EVT-15 and the campaign scripts): I, the mustard receipt in Carl's sleeve (Carl ch3); II, the Administrator's stamp under C-07's decal (C-07 ch2); III, the press release on the last page of Pete's script (Pete ch3); IV, the orange lid in Panda's crate (Panda ch1); V, the adjuster's sleeve at the edge of the lobby photograph (Monk ch3); VI, the maintenance slip in Room 6's tray (Joe ch3, after *Entry. My fourth night*).

**Losing.** A chapter you have won stays won; it is a checkpoint. A knockout with the Spare Uniform spent ends the run and returns you to the last checkpoint with a fresh run. Story is never taken away. Each defeat scene you have seen is kept in the Night Book as an **Outtake**, so losing is content too.

**Unlocks.**

- Completing a campaign opens its **confidential Personnel record** (existing rule) and its **post-credits** stinger.
- **Highly classified** records still need mastery (existing rule). Story Mode shows four objects those records mention (Ducktape's toolbox contract, Kwon's stain, Gramma's belt, Glitterpunch's invoice) but never voices the records' private reasons (BIBLE 6.6; owner decision needed, canon-log O-29). Kwon's and Glitterpunch's are side testimonies, so on the key path those two objects appear only as Corkboard props.
- **Case files** open as their evidence nodes are completed (existing rule). On the key path some case files stay partial (for example, membership-miscalc and controlled-burn draw clues from side testimonies); they complete when those side testimonies are played. No reveal depends on a case file.
- Job Board **client trust** still opens confidential records as an alternative route (decision 163); Story Mode does not replace it.

## 7. First and Second Printing

- **Edition comes from the edition policy.** Story Mode never names a printing and has no picker of its own. Every bout it starts (chapter, encounter, elite, finale) asks `app/play/edition-policy.ts` through `app/result/match-edition.ts` (owner decision 183). The proposed rule for Story Mode is **player's printing**, the same rule campaign chapters already use. Where the player has unlocked both printings, the existing setting decides; while `secondPrintingPlayable` is off, every bout deals the First Printing. All 41 characters and all 10 boss profiles exist in both printings (`app/data/cards.json` v20-boss-profile-*; `content/editions/second-printing/cards.json` PF-BP001 to PF-BP010).
- **Story never depends on a mechanic.** No beat, reveal, Present choice or record line needs a Second Printing rule. Torn Pages, rulings and scripts read the same in both editions.
- **Loaner cards** (Lost & Found, Reading Room, Destruction Order) come from the bout's edition and never enter the Collection (as on the Job Board).
- **Optional Second Printing flourishes.** One extra narrator line when the engine actually reports the event. If a mechanic is not yet runnable, the flourish never fires (C-09):

| Mechanic | Where it lands | Sample narrator flourish |
|---|---|---|
| Equipment breaking / Durability | Ducktape, C-07, the Rebooter | "Item broken. Sensei reached for the tape. Somebody stopped him." |
| Scrap Pile | Panda, Kwon, the copier's fate | "To the Scrap Pile. Panda has already checked it for spoons." |
| Guard Break | Tia, Bobby, Knuckleton | "One gate down. There are always three." |
| Stagger | Lee, the Blurred Monk | "Late again. Right on time." |
| Momentum | Wynn, the Baron, Dan | "On the beat. Dan nodded." |
| Learned Combos / Combo Market | Lin, Doodle, Margo, the Nerfhammer | "A new technique. Approved, through the ordinary process." |
| Status effects (approved Scorched only) | Broski, Sister Cinder | "Warm. Not on fire. Progress." |
| HI-YAH | Mimen, Pete | Mimen: "(holds up a card: HI-YAH)". Pete: the narrator lets the silence stand. |

## 8. The narrator between stops

- **Tease and bridge:** the two lines in the section 3 table, one before and one after each campaign.
- **Act openers:** one Night Book line per act, always ending at the door upstairs (section 3).
- **Board narration:** one short line per space type, varied by act; Torn Pages shown as the torn paper itself.
- **Captions during chapters:** the Minutes (in Act I, Night Book entries that become Minutes at Karen's chapter 3). The existing `narrator_caption` and `stage_direction` beats are rewritten in her written register.
- **Callbacks:** a shared bank of reactive lines chosen from Night Book flags, at most one a page and each flag once a run: the third retry ("Third attempt. I have stopped writing the time."); a win at 1 HP ("Won on the last of everything. I wrote the result down slowly, in case it fell over."); a returned belt ("A belt went back to the name sewn under it. The register had it as a lot. I have it as a belt."); a declined interview ("The Recruit declined an interview. I minuted the silence in full. It was the best thing said all week."); a Witness helped ("Somebody stepped into the Recruit's corner today. No invoice followed. I waited up for one."); a borrowed pen ("The tally of borrowed pens grows. I give every one back. Nobody has given me back mine."); a side testimony played ("One more testimony on the record. Nobody had to give it. I wrote it down neatly, for that reason."); an Outtake ("The Recruit went down tonight and got up again. I kept the page. I keep all of them.").
- **Interim Rulings:** read in the Minutes register at each act's end, one sentence per finding.
- **Others who address the player:** the Temporary Auditor and Clipwell's dictations (5.6) are the only others who speak to the player directly; the dictations appear as printed transcripts ("Cassette transcript:"). She never speaks for Mimen, Davey or the squirrels (BIBLE section 2).
- **Text only:** nobody is voiced (owner decision 205); the paper text is the whole of what she says.
- **Accessibility:** narration boxes can be auto-advanced or skipped; every scene can be replayed from the Night Book; reduced motion removes the peg's hop, the spinner spin and the Corkboard's sliding letterheads (they fade instead) (AGENTS.md).

### 8.1 Writing budget (CR-12)

Story Mode is told in short scenes on a phone. Every line on screen follows these limits:

| Unit | Limit |
|---|---|
| Text box | At most 240 characters (about three lines on a phone) |
| Chapter reveal | At most four boxes. Anything longer is split onto the following board spaces (Torn Page, Thursday Dinner line) or the ending scene |
| Tease | One sentence or two very short ones; at most 120 characters |
| Bridge | One box: at most 240 characters |
| Act opener | One box |
| Interim Ruling on screen | One sentence per finding; full text unlockable |
| Special event | At most four boxes (the Night Book flashback is the one exception: seven short lines) |

In `campaign-briefs.json`, `whatTheChapterReveals` is the writers' fact sheet for the chapter, not screen text. Where a chapter's facts run long, the brief gives `onScreen`: the budgeted boxes, in order. The rules behind the bell, the Tuesday with no date and the filing order stay in the bible as backstage canon (BIBLE 6.1); on screen the player only ever hears "the bell rings for whatever is written down" (CR-02).

## 9. Outside Story Mode

The 41 campaigns stay playable on their own from Personnel (or a future campaign home) in any order. Each brief's `standaloneLine` keeps the connective line readable as texture. Endings never depend on another campaign being finished (roster continuity rule kept). Story Mode adds only the order, the key and side paths, the board, the narrator's lines, the Recruit's record, the Interim Rulings and the finale.

## 10. Implementation notes (for the engineer, not canon)

- Data only: an ordered list of campaign IDs per act, each with `path: "key" | "side"` (from `campaign-briefs.json` `storyMode.path`); a board-length setting (`standard` | `short`); board page layouts per campaign; encounter decks per act (each card with `eventId` and, where needed, an `availableAfter` node and an `excludedOnPage` campaign ID: every card that names a specific Carbon is excluded on that fighter's own page, e.g. Twelve-Minute Renewal `excludedOnPage: DDB-CHR-CORE-006`, Lights Out `excludedOnPage: DDB-CHR-CORE-008`; a card that copies a random fighter, such as Another Lot, draws from eligible non-junior fighters other than the page's own); special events with fixed placements; teases, bridges and act openers; rulings and annex lines; Recruit record lines per act; Present beats for the finale (claim, correct exhibit ID, ruling line); Auditor lines per act (a line may carry the same `availableAfter` node as an encounter card: Act IV's Lot line waits for 015-chapter-2 and uses a neutral line before it); Thursday Dinner and Dummy lines. Follow the one-engine rule: no branching on a fighter ID in code; conditional lines (a side testimony done) read a completion flag by data.
- Bouts: Quick Duel engine positions (as the Ladder and Job Board do); elites and the finale use the Boss Blitz encounter contract (decision 170); every bout asks the edition policy (decision 183).
- Carbons: the copied fighter's existing character card with a presentation-only treatment; no new card.
- Persist: completed chapters (existing), Corkboard, the Recruit's record, Witness roster, Night Book flags, Claims Cleared, Outtakes.
