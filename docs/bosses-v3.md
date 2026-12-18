# Bosses V3: one boss system, three modes

Status: **design** (December 18, 2026). Nothing in this document is built yet. It replaces Boss rules revision 2
(`docs/boss-encounter-v2.md`) and supersedes PR #66 (V2 on by default). Build PRs follow this one, in the order in
"Build plan".

The owner's brief: *"Don't ship Boss rules V2 as is. Rethink bosses from scratch (identity, mechanics, phases,
counterplay, rewards), then build them. Also design new cards for Boss Blitz and spell each one out fully (name, cost,
effect, rarity, flavor text, art description)."*

## For the owner, in plain English

Every boss now asks you **one clear question per turn, a turn ahead**: "I'm swinging Low next turn", "I've put a Guard
on High", "the filing deadline is in two turns", "my plating takes 2 off every hit". Each question has an **answer**
you can already do with your normal cards: Block that zone, hit into the Guard, deal enough damage before the deadline,
break the plating.

Each answer knocks a pip off the boss's **Composure**. Empty it and the boss is **Flustered**: it loses its next turn
and drops its Guard. That's the whole new rule. It turns boss fights from "a big pile of HP that hits hard" into "read
the memo, answer it, punish the opening".

- **Nine bosses** in Boss Blitz (three per stage), each with its own signature moves, its own question and its own art.
  Five older Boss Profiles leave the rotation because their rules can't be shown on a phone a turn ahead.
- **Case Files** become four hand-built Boss Blitz ladders with a story and a twist (the Cases tab, as today).
- **The Quarterly Review** becomes a real weekly raid: this week's fighter, promoted to Regional Manager, runs a
  five-part agenda drawn by the week's seed. Score is still damage, the weekly milestones are unchanged.
- **Rewards** stay inside the one reward door. Merit is unchanged. The first time you beat each boss, it hands over its
  **trophy card** (one of 12 new Boss Blitz cards) for your collection. The first time you beat it on **Master** (Boss
  Blitz's hard setting), that trophy turns **foil**.
- **Auto** reads the memo like you do, so it answers questions too, and pays the same as playing by hand.
- The mode is called **Boss Blitz** everywhere. Old Case Files links quietly open the Cases tab.

The owner decided the three open questions on December 18 (section 14): trophies with a foil upgrade, the two
retired fan favourites stay out for now, and raid boards get a short proposal (section 17).

---

## 1. What's wrong today

### Boss rules V1 (shipped default)

1. **No identity.** All fourteen Bosses draw from one shared 32-card Arsenal. Captain Cone throws the *Ceiling-Fan
   Incident*; so does the vending machine. A boss is a name, two stats and one small rider.
2. **The riders are invisible.** "The first time a Boss Attack is Blocked each round, the next Boss Attack before Honor
   gets +1 Power on its first strike." Correct, careful, and impossible to see happening on a phone. Six of the fourteen
   Profile rules are of this shape. Two more (Lord Leasehold, Madam Misdemeanor) punish deck-building choices made long
   before the fight.
3. **Random reveals.** The Boss turn reveals Arsenal cards until it finds an Attack, with Techniques resolving on the
   way. The player can't plan against a coin flip.
4. **HP sponges with Enrage.** The Stage card is HP (30 / 45 / 60 solo) plus an ATK bonus; the Final Boss doubles its
   Attacks at half HP. Difficulty comes from length, not from decisions.
5. **Three systems that don't know about each other.** Boss Blitz (a ladder), Case Files (a ladder store of its own)
   and the Quarterly Review (a 250 HP *fighter* in a Quick Duel) each have their own rules, progress and copy.

### Boss rules V2 (merged, opt-in, `bossRevision: 2`)

V2 fixed the biggest V1 problem: **one stored plan**, announced a turn ahead, so what the memo shows is exactly what
happens. Its five verbs, the fairness check and the seeded tuning harness are good, and V3 keeps them. But:

1. **Two rule layers per boss.** The V1 Profile rider still runs underneath the V2 encounter. A player must read both.
2. **Still the shared Arsenal.** The memo names a random shared card, so Captain Cone still throws the ceiling fan.
3. **Escalation is a number.** Phases mostly add `attackBonus` (+2 to +6), Guards, and a second strike. Rivals hit for
   two strikes of Power ~10 into 25 HP fighters, and have 40 to 62 HP. The V2 doc itself notes the tuning curves are
   steep (a few HP move a Boss 10 to 25 points) and that one strike a turn didn't threaten a team. That's the sign of
   a fight with no decisions in it: only HP and ATK can move the result.
4. **Every answer is "Block the zone".** Deadline and armor are the exceptions, on three bosses.
5. **No reward for counterplay.** Blocking well just means you lose less HP. There's nothing to *win* by reading the
   memo, so an attacking deck that ignores it does about as well.
6. **Auto ignores the mechanics.** The V2 sim shows Auto never breaks plating. Auto clears and hand clears measure
   different things.
7. **The four new Profiles (011 to 014)** are V1-style riders again; they never left the preview tab.

The V2 baseline, from `scripts/measure/boss-v2-sim.mjs` (seeds 1..20, solo, three-fighter team; full table in
Appendix A), says the same thing in numbers:

- **V1 is a formality.** Every V1 fight, Rival to Final, clears 95 to 100% by hand and on Auto, with about zero
  fighters K.O.'d.
- **V2 is a wall for hand play and a coin flip for Auto.** The engine's default play (the hand proxy) clears V2 Rivals
  10 to 50%, Mini-Bosses 0 to 15% and Final Bosses 0 to 20%; the three-stage pilot ladder 0%. Certified Auto clears the
  same fights 40 to 75%, and the ladder 15%.
- **Hand and Auto disagree by 25 to 60 points** on every V2 fight. The tuning reached Auto's band, so the hand player is
  the one left out.
- **Auto never breaks a part** (0/20 on the Warranty Void and the Acting Lock); the hand proxy, which does, still
  loses. Breaking armor wasn't worth it, which is a design failure, not a tuning one.

V3's checks (section 8) are built to catch each of these.

---

## 2. Directions considered

| | A. Polish V2 | **B. Questions and Composure** (picked) | C. Raid boards |
|---|---|---|---|
| Idea | Keep V2, retune HP and bonuses, write better memo copy. | Each boss turn is a question with an answer. Answers crack Composure; empty Composure = Flustered (lose a turn). Each boss owns its signature cards. | Bosses are multi-part boards (limbs, minions, lanes) with their own HP and turns. |
| Identity | Unchanged (shared Arsenal). | Strong: own moves, own question. | Strongest. |
| Phone readability | Same memo, still two rule layers. | One memo line + one answer line + pips. | Poor: several targets and timers at 360 px. |
| Counterplay | Block the zone. | Six answers, all with cards you already hold, and a payoff (a lost Boss turn). | Rich but slow. |
| Engine cost | Low. | Medium: one meter, one verb option, a memo-reading Auto habit, signature arsenals. Verbs, plan and fairness are reused. | High: new seat model, new targeting UI, new Auto. |
| Tuning | Steep curves stay. | Flatter: Flustered gives a second lever besides HP and ATK. | Unknown. |

**Why B.** It's the smallest change that gives every fight a decision and a reward for making it. It reuses V2's best
parts (stored plan, verbs, fairness check, sim) and deletes its worst (shared Arsenal, Profile riders, number-only
phases). It reads on a phone. Direction C is fun but needs a second boss engine and a second UI; it's noted as a
future idea for the Quarterly Review only.

---

## 3. One system, three modes

There is **one encounter format** (data in `content/bosses/v3/`) and one host (the shared Boss seat with rules revision
3). The three modes are three ways to pick encounters and score them:

| Mode | Where | Encounters | Win / score | Progress |
|---|---|---|---|---|
| **Boss Blitz: Ladder** | Play → Boss Blitz → Ladder | Rival → Mini-Boss → Final Boss, seeded random from the tier, or chosen ("Your ladder"). | Beat all three. | None beyond the match. |
| **Boss Blitz: Cases** (Case Files) | Play → Boss Blitz → Cases (`#cases` lands here) | Four authored ladders with a briefing and a table twist. | Beat all three; the case closes. | The existing case store (`app/play/case-files.ts`). |
| **Quarterly Review** | Today → Quarterly Review | One raid boss: this week's fighter as Regional Manager, 250 HP, a five-part agenda from the week's seed. Auto with coaching calls, Take over allowed. | Damage dealt before your team goes down. | The existing weekly store; milestones unchanged. |

The Quarterly Review keeps its name: it's a Today desk, not a Boss Blitz tab. It runs on the same boss rules.

Story Mode's act elites and finale stay on the V1 encounter contract (`docs/boss-encounter-contract.md`) because Story is
another lane's. The V3 host accepts only V3 encounters; Story can move to V3 encounters whenever its lane wants.
V2 (`boss-v2-*`, `content/bosses/encounters.json`, the Preview tab) is deleted once V3 lands. Saves can break.

---

## 4. The rules

### 4.1 The memo (kept from V2)

At stage start and after each Boss turn the boss builds **one stored plan** for its next turn with the game's seeded
RNG. The memo on the mat and the Boss turn both read that plan: same cards, zones, targets and order. Reading the plan
never touches the RNG. A boss turn has **one or two steps** (three only in a Final Boss's last phase).

### 4.2 Composure and Flustered (new)

- Every boss has **Composure** pips: Rival 2, Mini-Boss 3, Final Boss 3, Regional Manager 4.
- Each step on the memo names its **answer**. Doing it removes one pip (a `boss-composure` event, with the answer).
- At 0 pips the boss is **Flustered**: its next planned turn is torn up (it takes no Boss turn), its face-up Guard is
  discarded, and a pending wind-up is cancelled. The memo shows "Flustered: no turn".
- When the Flustered turn has passed, Composure refills to full. The boss always acts on the turn after a Flustered
  one, so it can never be locked out (answers in that turn still count toward the next Flustered).
- Entering a new phase refills Composure too.
- *As built (step 3):* while Flustered the Boss's DEF is also **2 lower**, until its lost turn has passed. Tuning showed
  that losing one turn alone was worth less than the answers cost; the open window makes Flustered a real prize.
- Composure is never damaged by plain HP loss. Only answers count.

### 4.3 Verbs

The five V2 verbs stay (`engine/bosses/boss-v2-verbs.mjs` moves to `engine/bosses/v3/verbs.mjs`). Each gets a default
answer; a step may override it with `answer`. One verb option is new: `strike.notice` (a wind-up).

| Verb | Memo (phone) | Default answer | What the answer does |
|---|---|---|---|
| `strike` | "Low swing · 6 Power" | **Block it** (a Defense card play that leaves zero actual HP loss for the whole strike). | −1 Composure. |
| `strike` with `notice: 2, interrupt: N` (wind-up) | "Winding up · Mid · 8 · in 2 turns" | **Interrupt it**: deal N actual damage to the boss before it lands. Or Block it when it lands. | Interrupt: −1 Composure and the wind-up is cancelled. Block: −1 Composure. |
| `guardUp` | "Guard up · High · −3" | **Break it**: an Attack into the Guard's zone (the Guard is consumed by it). | −1 Composure. The damage through is still reduced. |
| `status` | "Wet Floor on you" | None by default: it's pressure. A step may name `answer: "block"` when it rides a strike. | — |
| `deadline` | "Deadline · 2 turns · deal 6 to delay" | **Delay it**: deal its `postpone.damage` before it runs out. | −1 Composure and +1 turn (V2's postpone, `times` limited). |
| `armorPart` | "Plating 10 HP · −2 to the core" | **Break it**: aim Attacks at the part until its HP is 0. | −1 Composure, `partBroken` latches. |

An answer counts once per step. A step that's answered is crossed out on the memo.

### 4.4 Phases

Kept from V2: `phases[0]` starts the stage; later phases trigger on `hpFractionAtMost`, `partBroken`, `deadlineFired`
or `round`, only at an announcement boundary, forward only. New in V3: `{ anyOf: [2–3 of those] }` starts the phase on
whichever comes first ("the deadline fires or 50% HP"). Rules for V3 phases:

- A phase **changes the question**, not just the numbers. Each phase must add or swap at least one verb or answer.
- `attackBonus` is limited to −1..+2 per phase (V2 allowed ±3 and used up to +6 through stacking).
- ~~Two strikes a turn only in a Final Boss's last phase.~~ *As built (step 3):* two posted strikes a turn on every tier.
  One strike a turn never threatened a three-fighter team at any Power the fairness check allows (V2 found the same).
  A wind-up lands beside at most one other strike.
- The phase card on the mat shows the phase name and its new question in one line.

### 4.5 What's removed

- The shared Arsenal and the reveal loop. A V3 boss's Arsenal is **its signature cards** (2 or 3). The memo names them.
- Boss Techniques (the six DDB-BTQ cards are not dealt by V3).
- The V1 Profile riders. A V3 Profile's printed text **is** its encounter summary (section 16.4), run by one descriptive
  host procedure, `bossV3Encounter`.
- Enrage, Stage-card HP and ATK bonuses. HP and Composure come from the encounter.

### 4.6 Fairness (kept, tightened)

`fairnessProblems` runs on V3 data: no Boss turn may K.O. a full-HP fighter in the unblocked worst case. A turn whose
worst case reaches 40% of that HP is high pressure and needs an answer announced at least one full round ahead that a
starter Defense can deliver (or an `interrupt` of at most 8). New: every phase must have at least one answerable step,
so Composure can always be cracked.

### 4.7 Settings: Standard and Master

Boss Blitz difficulty used to steer only computer seats, and a V3 Boss is scripted, so V3 has a setting of its own.
**Master** is one generic change applied to any encounter at setup (`bossTier: "master"`, recorded in the setup):
**Composure +1 and HP × 1.25** (rounded), everything else unchanged. Harder to Fluster, longer to beat, and still
readable (no new rules to learn). Master is offered on the Ladder and every Case once the player has beaten any V3 Final
Boss at Standard. The Quarterly Review has no Master; its hardest setting is its top milestone (120 damage).

---

## 5. The roster

Nine bosses, three per stage, one stage each (a boss no longer changes shape between stages). Stats are the Profile's
printed ATK / DEF / Speed. HP is solo / co-op starting points; the sims set the final numbers (section 8).

| Stage | Composure | Solo HP / co-op (start) | Phases | Strikes a turn |
|---|---|---|---|---|
| Rival | 2 | 36 / 50 | 2 | 1 |
| Mini-Boss | 3 | 54 / 75 | 2 | 1 (+ a wind-up) |
| Final Boss | 3 | 75 / 105 | 3 | 1, then 2 in phase 3 |
| Regional Manager | 4 | 250 / 250 | 5 (agenda) | 1, 2 in Restructuring |

*Superseded (stack review P5/P7):* the "Strikes a turn" column is the step 1 plan. As built, every Boss posts two
strikes a turn, or one beside a landing wind-up, and a new phase calls off a wind-up that has not landed (it shows as
called off on the memo). `content/bosses/v3/encounters.json` and the roster summaries are the current numbers.

Leaving the rotation: **Lord Leasehold (006), Madam Misdemeanor (007), The Backlog Registrar (012), Deputy Return Address
(013), The Cabinet's Acting Lock (014).** Their rules depend on hidden or long-past choices (Equipment counts, Focus
spent, repeated zones) that can't be posted a turn ahead. Their cards stay in the catalog; V3 never deals them. The
Acting Lock's three-state lock art is reused as the Archive's lock part. The Backlog Registrar's queue deadline idea
moves into Director Clipwell.

*Superseded (stack review P5/P7):* the per-Boss tables below are the step 1 design. Their strike counts, HP and Guard
cadence have moved since (every Boss now posts two strikes a turn, the Wet Floor Sign has 10 HP, Foldwell's Guard
skips its wind-up turn). The numbers in play are `content/bosses/v3/encounters.json`. The text players read is each
roster entry's `summary` in `content/bosses/v3/roster.json`, which a test checks phase by phase against the
encounter.

### Rivals: one question each

**Captain Cone, Prophet of the Double-Parked Path** (DDB-BPR-CORE-002) · ATK 2 · DEF 2 · Speed 5
*A traffic cone who founded a religion of lanes.* Teaches: **Block the posted lane.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Mandatory Reroute | start | One strike, lanes alternate Mid → Low (Lane Closure Lariat, Detour Sweep). | Block the posted lane. |
| Double-Parked | 50% HP | Strike, then a Guard on the lane it just struck. | Block the lane; Attack the parked lane to tow the Guard. |

**Snack-Fu 5000: Vending Machine of Refund Denial** (DDB-BPR-CORE-009) · ATK 3 · DEF 2 · Speed 2
*A vending machine that dispenses judgement.* Teaches: **deal damage in a window.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Out of Order | start | Exact Change Jab each turn. Deadline "Dispensing": 2 turns, due +2 Power; postponed by 5 damage (once). | Rock the machine: deal 5 before it dispenses. Block the jab. |
| Jumbo Size | 50% HP | Jab, and a wind-up Jumbo Can Toss (notice 2, interrupt 5). | Interrupt the can, or Block it. |

**The Stamp Custodian** (DDB-BPR-CORE-011) · ATK 2 · DEF 3 · Speed 4
*Keeper of the Department's stamps. Every stamp has its place.* Teaches: **read the Guard.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Pending Approval | start | A Guard in a rotating zone, then Pending-Approval Palm. | Break the Guard (Attack its zone). Block the palm. |
| Approved in Triplicate | 50% HP | Rubber-Stamp Uppercut with Ink Blot; Guard every other turn. | Block the uppercut; break the Guard. |

### Mini-Bosses: two questions, then a twist

**Director Clipwell and the Three Staplers of Doom** (DDB-BPR-CORE-005) · ATK 2 · DEF 3 · Speed 3
*Form 11-B, in triplicate, due yesterday.* Teaches: **race a clock while defending.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Form 11-B | start | Three-Stapler Salute each turn. Deadline "Filing Deadline": 3 turns, due +2 Power; postponed by 6 damage, twice. | Delay the deadline; Block the salute. |
| Triplicate | deadline fired or 50% HP | Late-Filing Penalty and Salute alternate; the deadline repeats every 2 turns, postponed by 6 (once each). | Same, faster. |

**Sister Cinder, Court-Appointed Counsel for the Flaming Monks** (DDB-BPR-CORE-008) · ATK 3 · DEF 3 · Speed 3
*Her injunction is fireproof. Yours isn't.* Teaches: **Block the dangerous one.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Objection | start | Searing Objection (Scorch on Hit) alternating with a Guard. | Block the objection (no Scorch); break the Guard. |
| Closing Argument | 50% HP | Searing Objection every turn and a wind-up Closing Argument (notice 2, interrupt 6). | Interrupt or Block the argument. |

**Chief Inspector Buffer, Keeper of the Wet Floor** (DDB-BPR-CORE-004) · ATK 3 · DEF 3 · Speed 3
*Flowing movement has been classified as an unauthorized liquid.* Teaches: **break the part.**

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Caution Sign | start | Armor part "Wet Floor Sign", 8 HP, guards Low (core strikes in Low lose 2). Slip Hazard Sweep each turn. | Break the sign; Block the sweep. |
| Buffing Cycle | sign broken or 50% HP | Sweep, and a wind-up Full Polish (notice 2, interrupt 6). | Interrupt or Block the polish. |

### Final Bosses: three phases, three questions

**The Warranty Void: Combat Robot Sold Some Assembly Required** (DDB-BPR-CORE-010) · ATK 4 · DEF 2 · Speed 2
*It has learned from its mistake. The replacement part is your problem.*

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Out of the Box | start | Armor part "Warranty Plating", 10 HP (core strikes lose 2). Allen-Key Jab and Some-Assembly Haymaker. | Break the plating; Block. |
| Self-Repair | plating broken | Deadline "Recall Notice": 3 turns, due +3 Power; postponed by 6 (twice). Haymaker every turn. | Delay the recall; Block. |
| Warranty Expired | 35% HP | Two strikes a turn and a wind-up Total Recall (notice 2, interrupt 7). | Interrupt the recall; Block. |

**Chairman Foldwell, Supreme Director of Seating** (DDB-BPR-CORE-003) · ATK 3 · DEF 4 · Speed 1
*A change in seating is always followed by an impact assessment.*

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Seating Chart | start | A Guard in a rotating zone every turn, then Reserved-Seat Shove. | Break each Guard; Block. |
| Reassignment | 60% HP | Guard every other turn; wind-up Musical Chairs (notice 2, interrupt 7). | Interrupt or Block; break Guards. |
| Head of the Table | 30% HP | No more Guards. Folding-Chair Verdict and Shove, two strikes a turn. | Block both. |

**The Archive of Practical Fighting Wisdom, Now Upright** (DDB-BPR-CORE-001) · ATK 3 · DEF 4 · Speed 1
*The filing cabinet that started Paper-Fu. It insists it isn't a monster.* The Case Files finale.

| Phase | Trigger | Turn plan | Question → answer |
|---|---|---|---|
| Locked Drawers | start | Armor part "Acting Lock", 8 HP, guards Mid (core strikes in Mid lose 3). Drawer Slam each turn. | Break the lock; Block. |
| Cross-Reference | lock broken | Deadline "Overdue Notice": 2 turns, repeats, due +2 Power; postponed by 6 (once each). Cross-Reference Kick. | Delay the notice; Block. |
| The Sequel | 30% HP | Two strikes a turn and a wind-up Final Index (notice 2, interrupt 8). | Interrupt; Block. |

### The Regional Manager (Quarterly Review)

This week's fighter (the seeded pick, as today), promoted. Its sprite and name are the fighter's; its numbers are the
Regional Manager Profile's (DDB-BPR-BBZ-001: ATK 3, DEF 3, Speed 2), so every week's score is measured against the same
Boss. It carries this week's Equipment (as today). Its Arsenal is the three Regional Manager signature cards. HP
250, Composure 4. The agenda has five items: **Performance Review** always opens; the week's seed draws four more, in
order, from the other six. A new item starts at 80%, 60%, 40% and 20% HP.

| Agenda item | Turn plan | Answer |
|---|---|---|
| Performance Review (opener) | Quarterly Haymaker; a Guard every other turn. | Block; break the Guard. |
| Budget Cuts | Deadline "Cost Review": 2 turns, repeats, due +2; postponed by 8 (once each). | Delay it. |
| Synergy Session | Wind-up All-Hands Slam (notice 2, interrupt 8). | Interrupt or Block. |
| Open-Plan Office | Armor part "Cubicle Wall", 15 HP (core strikes lose 2). | Break the wall. |
| Mandatory Fun | Crumpled 1 on the team, then one strike; then two strikes. | Block the strike that follows the Crumpled. |
| Restructuring | The announcement: one strike that no answer counts against (a Block still stops damage, but cracks no Composure). Then the usual two strikes. | Block to stop the damage; save your answers for the pair. |
| Hostile Takeover | Guard every turn, alternating zones. | Break the Guards. |

*As built (step 5b):* behind the `live` switch, in the Second Printing, `app/today/quarterly-raid.ts` deals the week's
agenda and Equipment to a team of three: your picked fighter leads, the first two fighters you own after it back it up
(the page says so), and the attempt saves that team. Coaching calls at each new agenda item are not built yet (the
calls cap is 4). Co-op tuning is a separate step: two teams clear every V3 stage at any co-op HP the data allows.

The same week gives everyone the same Manager, agenda, Equipment and shuffle. Coaching calls stay (every 2 rounds
from round 3, at most 4), and a call also comes at each new agenda item. The raid WIP on `quarterly/v2-raid` already
built the weekly seeding, the phase calls and an `aimAtParts` habit; V3 reuses those pieces and drops its four
hand-written raid bosses.

### Cases (Case Files, V3)

| # | Case | Rival → Mini-Boss → Final Boss | Twist (kept) |
|---|---|---|---|
| 11-A | The Vending Incident | Snack-Fu 5000 → Sister Cinder → The Warranty Void | Standard table. |
| 11-B | Traffic Court | Captain Cone → Chief Inspector Buffer → The Warranty Void | Night court: no Locations. |
| 11-C | The Seating Chart | The Stamp Custodian → Director Clipwell → Chairman Foldwell | Market Scramble. |
| 00-0 | The Cabinet Walks (finale) | Captain Cone → Director Clipwell → The Archive | Fast Belts. |

Every V3 boss appears at least once. *As built (step 3):* a V3 Case is played with the player's own team (picked
in Boss Blitz), not a handed team; the handed V1 teams cleared 0–13% against the tuned Bosses. Each Case scales its
Bosses' HP (`hpScale` in `content/bosses/v3/cases.json`) as a three-stage gauntlet. 11-B's briefing loses the trolley (Madam Misdemeanor leaves) and gains the robot:
one sentence changes, listed under "For ChatGPT (art/canon)" for a continuity check. Teams are unchanged.

---

## 6. Telegraphs on a phone

Target: everything needed to answer is readable at **360 × 800** without opening anything, in both themes.

```
┌──────────────────────────────────────────┐
│ CAPTAIN CONE        ▓▓▓▓▓▓▓░░░ 24/36     │  name · HP bar · numbers
│ Composure ◆◆   Phase 1/2 ●○               │  pips (brass) · phase pips
├──────────────────────────────────────────┤
│ NEXT TURN                                │
│ [⚔] Low swing · 6 Power → Kara           │  memo line: icon · verb · zone chip · number · target
│     Answer: Block Low                    │  answer line (ink blue), crossed out when answered
└──────────────────────────────────────────┘
```

- **At most two memo lines** visible; a third (Final phase 3) collapses into "+1 more", which opens the full memo.
  Tapping any line opens a sheet with the signature card face and its rules.
- **Word budget:** a memo line ≤ 32 characters, an answer line ≤ 24. Copy is rule first; the joke lives in the sheet.
- **Zone chips** use the existing High / Mid / Low glyphs and words, never colour alone.
- **Colour:** strike and wind-up use the ember action token; Guard uses the existing guard token (green's one allowed
  meaning); Composure pips and the FLUSTERED stamp use brass; answers use ink blue. Both themes get their own token
  values; nothing is hard-coded.
- **Wind-up:** a two-segment countdown chip ("in 2 turns") and the interrupt target as a small damage meter that fills
  as you hit the boss.
- **Deadline:** the existing clock face art, turns left, and the delay meter.
- **Parts:** the existing three-state art (intact, cracked, broken) and HP; the core / part aim switch stays a radio
  group with 44 px targets.
- **Flustered:** a brass stamp on the boss header and "Flustered: no turn" in place of the memo. With reduced motion
  the stamp appears without its press animation; otherwise it presses in once (no shake, no bob).
- **Screen readers:** the memo is a live region that announces the new plan once per boundary ("Next turn: Low swing,
  6 Power, at Kara. Answer: Block Low."), and each Composure change ("Composure 1 of 2").
- **Landscape phone and tablet:** the header sits in the side rail beside the mat; desktop uses the tablet layout.

*As built (step 4):* `app/mat/boss-v3-strip.tsx` draws the header from `app/mat/boss-v3-header.ts` (a pure read of the
engine state) whenever a fight runs on `bossRevision: 3`; older fights keep the old strip. On a portrait phone the mat
already shows the Boss's name and HP in its scoreboard, so the compact header drops them and shows Composure, **one**
memo line with its answer, and a 44 px "+N more" toggle that holds the other lines and every card's rules. Tablet and
desktop show two lines. On a landscape phone the strip sits under the Boss's scoreboard, so it keeps one memo line and
the aim buttons; phase, Composure, the wind-up meter and the part chips move into "+N more" (a Flustered Boss also reads
"Flustered: no turn" in that line), so the hand stays reachable.
Boss art is found by file name in `app/assets/bosses/`; until a file lands, a labelled CSS placeholder stands in. A
live region that stays mounted for the whole fight speaks once per plan (a new Boss Turn, phase, stage, a Fluster, or
the first strike retargeted), never on a step played or a Composure crack.

---

## 7. Counterplay

Every answer is something a starter deck can do. The trophy and Blitz cards (section 16) make answers stronger, never
required.

| Question | Starter answer | Better with |
|---|---|---|
| Posted strike | High / Center / Low Guard, Cover Up | Lane Discipline, Read the Memo, Fire-Retardant Brief |
| Wind-up | Any Attacks totalling N damage before it lands | Interrupting Elbow, Exact Change |
| Guard | An Attack into its zone | Void Stamp |
| Deadline | Damage before the clock runs out | Exact Change, Extension Request |
| Armor part | Attacks aimed at the part | Allen Key |
| Status pressure | Hide, Consumables | Fire-Retardant Brief, Non-Slip Soles |
| Composure directly | — | Cross-Referenced Strike, Lane Discipline |

The memo is public information, so knowing it is never "cheating" for a player, a bot or a co-op partner.

---

## 8. Tuning targets

Measured by a new seeded harness, `scripts/measure/boss-v3-sim.mjs`, which replaces the V2 sim: solo three-fighter
team (the case team where one exists, otherwise a seeded team), seeds 1..100, three seat judgements:

- **Answering hand proxy:** the default action, plus "answer the memo when a legal answer exists".
- **Auto:** the Certified Auto judgement with the new `answerMemo` habit (section 10).
- **Memo-blind:** the default action with answers turned off. This is the counterplay control.

| Fight | Answering clear rate | Avg rounds | Flustered at least once (wins) |
|---|---|---|---|
| Rival | 75–90% | 4–7 | ≥ 60% |
| Mini-Boss | 60–75% | 6–9 | ≥ 60% |
| Final Boss | 40–55% | 8–12 | ≥ 50% |
| Full ladder | 25–40% | — | — |
| Each Case | 25–45% | — | — |
| Regional Manager | median damage 60–90 (Auto, default coaching); 120+ in 20–40% of weeks over 52 seeded weeks | — | — |
| Master (any Boss) | the Standard band minus 20–30 points | +1–3 | — |

Checks that fail the build (in `npm run test:slow`):

1. Every encounter in its band for the answering proxy.
2. **Counterplay matters:** memo-blind clears at least 15 points less than answering, at every tier.
3. **Auto parity:** Auto within 10 points of the answering proxy, at every tier.
4. **Flat curves:** ±3 HP moves the clear rate by at most 12 points (V2: 10 to 25).
5. **Fairness** (section 4.6) on every encounter and every agenda item.
6. **Co-op:** two seats, co-op HP, each tier within 10 points of solo.

*As built (step 3), `tests/engine/boss-v3-balance.test.mjs` (32 fixed seeds, so ±8 points of sampling on each band):*

- **The bands are for Certified Auto**, not the engine's default play. Auto is a far stronger player than the default
  action (75–83% against 33–50% on the same Rival), so "Auto within 10 points of the proxy" could only be met by making
  Auto worse. Auto is the stand-in for a competent player, and the owner wants Auto to feel rewarding. The default
  play's numbers are reported, not tested.
- **Counterplay** compares the same player with and without the memo: Auto with `answerMemo` off. Reading the memo must
  be worth at least **10 points on average over the nine encounters**. Not per tier: Blocking a posted strike is what
  any good player does anyway, so the memo's edge is concentrated where parts, Guards and wind-ups are.
- **Flat curves:** ±3 HP moves no encounter by more than **15** points (paired seeds).
- **Fairness** stays in `tests/engine/boss-v3-content.test.mjs` (every encounter, 52 weeks of agenda).
- **Co-op** is measured and reported in the PR, not yet tested: co-op tables open in step 5.

---

## 9. Rewards

One reward door: `careerStore.fileResult`. No Merit outside it, no new currency, no change to Merit numbers.

- **Merit:** unchanged. A Boss Blitz or Case match is paid as today (`dojo-drama` stage multipliers 1 / 1.25 / 1.5 and
  the effort multiplier, in `content/packs.json`), at the table's reward share. Whatever the Auto lane sets for Auto
  applies here too; bosses add no Auto cut of their own.
- **Quarterly Review:** unchanged (weekly milestones 20 / 40 / 60 / 90 / 120 damage, paid once a week, plus the match).
- **Trophies (new):** the first time a career defeats a boss, in any mode, by hand or on Auto, `fileResult` grants that
  boss's **trophy card** (one plain copy, to the collection). The match receipt carries `boss.defeated: [profileIds]`
  and `boss.tier`; a new earn rule `bossTrophies` in `content/packs.json` maps each Profile to its trophy. Once per
  career per boss.
- **Foil upgrade (new):** the first time a career defeats that boss on **Master** (section 4.7), `fileResult` adds the
  trophy to the existing foil collection (the career's `foils` list, as a Foil Sheet does). Once per career per boss,
  and it also grants the plain copy if that's somehow still missing. The trophy card's dossier shows "Beat at Master
  for the foil" until then. Two trophy moments per boss, no grind loop, no new currency.
- **Regional Manager:** its trophy comes with the first review that reaches 90 damage, and the foil with the first
  review that reaches 120 (the Review's hardest setting, since it has no Master). Its dossier line reads "Reach 120 in a
  review for the foil".
- **Blitz Market cards** (two commons) are dealt into Boss Blitz Markets and join the collection through the normal
  booster series (`content/editions/second-printing/series.json`); they're not trophies.
- **Receipt fields** (presentation only, no pay): `boss.revision: 3`, `stagesCleared`, `answers`, `flustered`,
  `phasesReached`. The result screen shows "Answered 7 · Flustered twice".
- **Not paid:** a match abandoned, a practice table, or any re-file of the same match (the existing once-per-match id).

---

## 10. Auto and bosses

- **`answerMemo` habit** (`engine/bots/`): a game-plan habit any policy can carry. It reads the boss's stored plan (public)
  and, when a legal answer exists, prefers it: keep and play a Defense for the posted zone, Attack into a Guard's zone,
  aim at an intact part, and pour damage into an open wind-up or deadline window. Certified Auto turns it on in boss
  fights; Student uses it half the time (seeded); the Quarterly Review's coaching plans set it explicitly.
- **Seeded only.** The habit never draws from the RNG unless the policy already did.
- **Auto pays like hand** (section 9). Auto may continue through every stage, case and agenda item.
- **Take over** shows on the boss header at any time during Auto; it hands the seat over at the next decision.
- **Reload** resumes the match where it was (the session is `setup + decisions`, as today).
- **Quarterly coaching plans:** "By the book" (answer every memo), "All-out" (memo-blind, more damage, more risk),
  "Turtle" (answer, never spend below 3 cards), "Break things" (parts and Guards first). The new agenda item brings a
  call with a suggested plan.

---

## 11. Naming: "Boss Blitz" everywhere

- Player-facing copy, routes and labels call the mode **Boss Blitz**. "Boss Rush" (rules text: "a three-stage Boss
  Rush", "Boss Rush Setup") and mode labels that say "Bosses" become Boss Blitz. "Bosses" stays where it means the
  characters (the collection's Boss Profiles, "Bosses count" in a belt target).
- Routes: `#play/boss-blitz` is the page; tabs `ladder` and `cases`. `#cases`, `#case-files`, `#play/boss-blitz/cases`,
  `#boss-blitz`, `#bosses` and `#boss-rush` all land on the right tab with `history.replaceState` (no extra Back step).
  `#play/boss-blitz/preview` (V2) lands on the Ladder tab.
- Internal ids keep their names (`dojo-drama`, `boss-blitz`, `case`), so no data or save keys move.
- *As built (step 5a):* V3 is behind one data switch, `content/bosses/v3/roster.json` `live` (off until the lead's review
  of the whole stack). Off, Your ladder and the Cases deal the original rules; on, a seeded V3 ladder and each Case's own
  three. The Preview tab deals V3 (Standard or Master) until the switch is on, then goes away and its links land on the
  ladder. Mode labels say "Boss Blitz Cases"; "Case File" stays as the in-world object. See
  `docs/decisions/bosses-v3-modes.md`.

---

## 12. Build plan

Each step is one focused PR, after this design PR. All of it lives behind `bossRevision: 3` until step 5 flips it.

1. **Engine:** `engine/bosses/v3/` (encounter validation, Composure, `strike.notice`, signature Arsenal, fairness),
   the `bossV3Encounter` procedure, the boss-memo condition and procedure family (section 16.3), tests first.
2. **Content:** the 24 signature Boss Attacks and 9 Profile text revisions as canonical JSON, nine encounters, the
   agenda pool, the four Cases; `content:check`, `game:generate`, coverage.
3. **Auto + sim:** `answerMemo` habit, `scripts/measure/boss-v3-sim.mjs`, tuning to band, slow-tier checks.
4. **Mat UI:** boss header, memo, Composure, Flustered, wind-up and deadline meters, in both themes and every size.
5. **Modes and rename:** Boss Blitz Ladder and Cases on V3, Quarterly Review raid on V3, rename sweep and redirects, V2
   deletion, PR #66 closed.
6. **Player cards and trophies:** the 12 Boss Blitz cards, `bossTrophies` earn rule (plain on first defeat, foil on
   first Master defeat) through `fileResult`, the dossier line, the result screen line. The engine's `bossTier`
   setup option lands with step 2's content.

---

## 13. Decisions taken here (also in `docs/decisions/bosses-v3-design.md`)

- V3 picks direction B (questions, Composure, Flustered) over polishing V2 or raid boards.
- One stage per boss; nine bosses in rotation; 006, 007, 012, 013, 014 leave it.
- Shared Arsenal, reveal loop, Boss Techniques, Enrage and Profile riders are not used by V3.
- Merit numbers don't change; trophies are cards granted through `fileResult`, once per boss per career, plus a foil
  upgrade on the first Master defeat.
- Master is a generic V3 setting (Composure +1, HP × 1.25); the Quarterly Review's top milestone stands in for it.
- The Quarterly Review keeps its name and its milestones, and becomes a V3 raid on the week's fighter.
- Story keeps the V1 encounter contract until its own lane moves it.

## 14. Decided (Dec 18)

The owner answered the three questions; the lead relayed them, final.

1. **Trophies:** one plain copy on the first defeat, plus a **foil upgrade** the first time you beat that boss at the
   top setting. Since Boss Blitz difficulty didn't apply to scripted bosses, V3's top setting is **Master** (section
   4.7); for the Regional Manager it's the 120-damage milestone. Once per career each, through `fileResult` and the
   existing foil collection. See section 9.
2. **Lord Leasehold and Madam Misdemeanor** stay out of rotation. See "Returning bosses" below.
3. **Raid boards:** the owner is open to the idea. A short proposal is in section 17; nothing is built.

### Returning bosses

Lord Leasehold (006) and Madam Misdemeanor (007), and the three preview Profiles (012, 013, 014), keep their cards,
portraits and sprites. Bringing one back needs no new character art, only the same per-boss V3 kit every boss in this
doc has:

- one encounter (stage, HP, Composure, phases, each with a question a phone can show a turn ahead);
- two signature Boss Attack cards, each with one illustration;
- an armor part's three-state art (intact, cracked, broken), only if its encounter uses a part;
- a revision 3 Profile text and a trophy card (with its illustration).

Their old rules (Equipment counts, Focus spent on a purchase) can't be posted a turn ahead, so each needs a new
question, not a port. That's a later pass, after the nine are tuned.

## 15. For ChatGPT (art/canon)

Claude makes no art. Until art arrives, cards use the existing card placeholder (`app/assets/art/card-placeholder-v2.webp`)
with the card's name, and the mat uses text and the existing boss icons.

- **Signature Boss Attack art, 24 cards** (section 16.1): one per card, the description is on each card.
- **Boss Blitz card art, 12 cards** (section 16.2): one per card, the description is on each card.
- **Mat icons:** Composure pip (filled / empty), FLUSTERED stamp, wind-up icon, interrupt meter end-cap. Same line
  weight and paper texture as `app/assets/bosses/icon-*.webp`, transparent, 96 × 96 WebP, both themes legible.
- **Parts:** "Wet Floor Sign" (Buffer) and "Cubicle Wall" (Regional Manager), three states each (intact, cracked,
  broken), matching the Warranty plating set, transparent WebP 256 × 256.
- **Canon check:** case 11-B's briefing swaps the unlicensed trolley for the Warranty Void; the five retiring Bosses
  leave Boss Blitz (not the universe). Please flag any continuity issue.

---

## 16. The cards

All effects are canonical structured JSON on existing resolvers, plus one small generic family (16.3). No program
branches on a card or boss ID or name. Boss cards use the `BBZ` (Boss Blitz) set code in the canonical source. *As built:* the 12 player
cards (§16.2) enter through the card drop-in folder, so `content:check --assign` gives them `DDB-<TYPE>-EXP-nnn` IDs;
the `BBZ` IDs in §16.2 are working names until then. Boss cards have
no cost or rarity (they're never in a player's deck); their "rarity" column reads **Boss Arsenal**.

Art notes apply to every card: Paper-Fu house style (ink line on warm paper, ink-blue structure, ember accents, flat
paper shadows), no words or numbers in the art, 5:4 landscape card window, the boss's existing portrait as the
reference for its signature cards, finished as WebP at the card pipeline's size.

### 16.1 Signature Boss Attacks (24)

Rider shapes are copied from shipped Boss Attacks (*Ceiling-Fan Incident* for "no Defense played", *Caster-Lock Sweep*
for Piercing, *Hard-Hat Complaint Box* for the next-Attack marker). A wind-up is not a card property: the encounter step
says `notice` and `interrupt`, and any signature Attack may be wound up. The cards marked "wound up" are the ones the
encounters wind up.

#### Captain Cone

**DDB-BAT-BBZ-001 · Lane Closure Lariat** · Boss Attack · Mid · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Stapled, recording Mid.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Stapled","options":{"zone":"Mid"}}]}]
```
Flavor: *This lane is closed for a ceremony honouring the lane.*
Art: Captain Cone spins, a striped barrier tape trailing from its tip like a lasso, snapping around a fighter's middle;
motion lines in ember, the tape in ink blue.

**DDB-BAT-BBZ-002 · Detour Sweep** · Boss Attack · Low · Power 2 · Boss Arsenal
Effect: *If no Defense card is played against this strike, it gets +1 Power.*
```json
[{"trigger":"onDefenseDeclared","action":"conditional","target":"self","conditions":[{"kind":"defenderPlayedDefense","operator":"==","value":false}],"then":[{"action":"modifyAttackPower","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.modifyAttackPower"}}]}]
```
Flavor: *Please follow the signs. The signs are also kicking.*
Art: Low angle: the Captain tips sideways and sweeps its weighted base across the floor, a trail of tiny paper detour
arrows scattering behind it.

#### Snack-Fu 5000

**DDB-BAT-BBZ-003 · Exact Change Jab** · Boss Attack · Mid · Power 2 · Boss Arsenal
Effect: *On Hit: give the target 1 Denied.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Denied"}]}]
```
Flavor: *Correct change only. Incorrect fighters will be returned.*
Art: The vending machine's coin-return flap punches out like a fist, a single coin flying off the knuckle; its display
glows a stern ember "no" shape (no letters).

**DDB-BAT-BBZ-004 · Jumbo Can Toss** · Boss Attack · High · Power 4 · Boss Arsenal · wound up in Jumbo Size
Effect: *On Hit: give the target 1 Crumpled.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Crumpled"}]}]
```
Flavor: *Now in family size. The family has not been consulted.*
Art: The machine leans back on two feet, its delivery slot launching an oversized drink can in a high arc; the can
casts a long paper shadow over the target.

#### The Stamp Custodian

**DDB-BAT-BBZ-005 · Pending-Approval Palm** · Boss Attack · Mid · Power 2 · Boss Arsenal
Effect: *If this Boss has a face-up Guard, this strike gets +1 Power.*
```json
[{"trigger":"onAttackDeclared","action":"conditional","target":"self","conditions":[{"kind":"hasFaceUpBossGuard","operator":"==","value":true}],"then":[{"action":"modifyAttackPower","target":"self","amount":1,"duration":"thisStrike"}]}]
```
Flavor: *Your strike has been received and will be reviewed in the order it hurt.*
Art: The Custodian pushes a flat palm forward from behind a stack of in-trays, a fresh stamp impression (a plain circle)
glowing on the palm.

**DDB-BAT-BBZ-006 · Rubber-Stamp Uppercut** · Boss Attack · High · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Ink Blot.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Ink Blot"}]}]
```
Flavor: *APPROVED, in a font that can be felt from the inside.*
Art: A rising uppercut holding a giant wooden rubber stamp, ink spraying upward in a blue fan; the stamp face is a
blank oval.

#### Director Clipwell

**DDB-BAT-BBZ-007 · Three-Stapler Salute** · Boss Attack · Mid · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Stapled, recording Mid.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Stapled","options":{"zone":"Mid"}}]}]
```
Flavor: *One for receipt, one for review, one for you.*
Art: Clipwell fans three staplers between his fingers like throwing stars and snaps them shut in a salute, three
staples flying in a tight ember arc.

**DDB-BAT-BBZ-008 · Late-Filing Penalty** · Boss Attack · Low · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Paper Cut.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Paper Cut"}]}]
```
Flavor: *The penalty for lateness is backdated to before you arrived.*
Art: A low sweeping kick that trails a long accordion of overdue forms, their edges sharp as blades; a wall clock in
the background with its hands blurred.

#### Sister Cinder

**DDB-BAT-BBZ-009 · Searing Objection** · Boss Attack · High · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Scorch.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Scorch"}]}]
```
Flavor: *Objection. Also, fire.*
Art: Sister Cinder thrusts one pointed finger forward, her sleeve trailing a ribbon of ember flame shaped like a
gavel's swing; legal papers curl and brown at the edges.

**DDB-BAT-BBZ-010 · Closing Argument** · Boss Attack · Mid · Power 4 · Boss Arsenal · wound up in Closing Argument
Effect: *If no Defense card is played against this strike, it gets +1 Power.*
```json
[{"trigger":"onDefenseDeclared","action":"conditional","target":"self","conditions":[{"kind":"defenderPlayedDefense","operator":"==","value":false}],"then":[{"action":"modifyAttackPower","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.modifyAttackPower"}}]}]
```
Flavor: *The defence rests. Mostly on the floor.*
Art: Both palms driving forward into a chest-height strike, a bound case file between them bursting into a ring of
paper and ember sparks.

#### Chief Inspector Buffer

**DDB-BAT-BBZ-011 · Slip Hazard Sweep** · Boss Attack · Low · Power 2 · Boss Arsenal
Effect: *On Hit: give the target 1 Wet Floor.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Wet Floor"}]}]
```
Flavor: *The floor was dry when the inspection began. That was the problem.*
Art: Buffer swings a floor-polisher in a flat circle at ankle height, a glossy blue sheen spreading under the
target's feet.

**DDB-BAT-BBZ-012 · Full Polish** · Boss Attack · Low · Power 4 · Boss Arsenal · wound up in Buffing Cycle
Effect: *If the target has Wet Floor, this strike gets +1 Power.*
```json
[{"trigger":"onAttackDeclared","action":"conditional","target":"self","conditions":[{"kind":"hasStatus","target":"opponent","status":"Wet Floor","amount":1,"operator":">="}],"then":[{"action":"modifyAttackPower","target":"self","amount":1,"duration":"thisStrike"}]}]
```
Flavor: *Inspection passed. You did not.*
Art: Buffer rides the polisher like a charging bull, its pad spinning in a blur of concentric blue rings, a yellow
wet-floor sign tumbling in its wake.

#### The Warranty Void

**DDB-BAT-BBZ-013 · Allen-Key Jab** · Boss Attack · Mid · Power 2 · Boss Arsenal
Effect: *Piercing 1 on its first strike.*
```json
[{"trigger":"onAttackDeclared","action":"piercing","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.piercing"}}]
```
Flavor: *Tool not included. Tool included in you.*
Art: The robot's forearm unfolds into a hex key and jabs forward, a single bright point of ember light at the tip;
loose screws hover around the joint.

**DDB-BAT-BBZ-014 · Some-Assembly Haymaker** · Boss Attack · High · Power 4 · Boss Arsenal
Effect: *If no Defense card is played against this strike, it gets +1 Power.*
```json
[{"trigger":"onDefenseDeclared","action":"conditional","target":"self","conditions":[{"kind":"defenderPlayedDefense","operator":"==","value":false}],"then":[{"action":"modifyAttackPower","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.modifyAttackPower"}}]}]
```
Flavor: *Step 7: attach arm to opponent.*
Art: A huge wind-up haymaker with the arm still half bolted on, instruction-sheet diagrams (pictograms only)
fluttering off the elbow.

**DDB-BAT-BBZ-015 · Total Recall** · Boss Attack · Mid · Power 5 · Boss Arsenal · wound up in Warranty Expired
Effect: *If this strike is Blocked, the next Boss Attack before Honor gets −1 Power on its first strike.*
```json
[{"trigger":"afterResolve","action":"conditional","target":"self","conditions":[{"kind":"attackBlocked","operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"armNextBossAttackPower","automatic":true,"descriptiveOnly":true,"stacking":"replaceSameCatalogMarker","amount":-1,"strike":"first","consume":"nextBossAttackDeclaration","expires":"nextHonor"}}]}]
```
Flavor: *Every unit has been recalled. To you. At speed.*
Art: The Void folds into a compact battering ram, every panel slamming shut at once; a shock ring of paper recall
notices bursts outward.

#### Chairman Foldwell

**DDB-BAT-BBZ-016 · Reserved-Seat Shove** · Boss Attack · Low · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Crumpled.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Crumpled"}]}]
```
Flavor: *That seat is reserved for whoever falls into it.*
Art: Foldwell shoves a folding chair along the floor into a fighter's shins, a reserved placard (blank) taped to its
backrest.

**DDB-BAT-BBZ-017 · Folding-Chair Verdict** · Boss Attack · High · Power 4 · Boss Arsenal
Effect: *On Hit: give the target 1 Denied.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Denied"}]}]
```
Flavor: *The Chairman has reached a decision. It is metal.*
Art: The Chairman raises a folding chair overhead in both hands like a judge's gavel, the light behind him casting a
long chair-shaped shadow.

**DDB-BAT-BBZ-018 · Musical Chairs** · Boss Attack · Mid · Power 5 · Boss Arsenal · wound up in Reassignment
Effect: *If this strike is Blocked, the next Boss Attack before Honor gets −1 Power on its first strike.*
```json
[{"trigger":"afterResolve","action":"conditional","target":"self","conditions":[{"kind":"attackBlocked","operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"armNextBossAttackPower","automatic":true,"descriptiveOnly":true,"stacking":"replaceSameCatalogMarker","amount":-1,"strike":"first","consume":"nextBossAttackDeclaration","expires":"nextHonor"}}]}]
```
Flavor: *When the music stops, you will be seated. Firmly.*
Art: A ring of folding chairs whirls around the Chairman like a tornado, one chair flying out of the ring toward the
viewer; musical notes drawn as tiny paper cut-outs.

#### The Archive

**DDB-BAT-BBZ-019 · Drawer Slam** · Boss Attack · Mid · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Ink Blot.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Ink Blot"}]}]
```
Flavor: *Filed. Under you.*
Art: The upright filing cabinet shoots its middle drawer out like a piston, index cards and an ink cloud bursting from
the drawer.

**DDB-BAT-BBZ-020 · Cross-Reference Kick** · Boss Attack · Low · Power 3 · Boss Arsenal
Effect: *If no Defense card is played against this strike, it gets +1 Power.*
```json
[{"trigger":"onDefenseDeclared","action":"conditional","target":"self","conditions":[{"kind":"defenderPlayedDefense","operator":"==","value":false}],"then":[{"action":"modifyAttackPower","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.modifyAttackPower"}}]}]
```
Flavor: *See also: the floor.*
Art: The Archive pivots on one caster and kicks out its bottom drawer at ankle height, tabbed dividers fanning like a
sweeping leg.

**DDB-BAT-BBZ-021 · Final Index** · Boss Attack · High · Power 5 · Boss Arsenal · wound up in The Sequel
Effect: *On Hit: give the target 2 Paper Cut.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":2,"status":"Paper Cut"}]}]
```
Flavor: *Every lesson it ever kept, alphabetised and thrown at once.*
Art: All drawers open at once and a storm of index cards spirals upward into a single pointed wave crashing down from
above; the cabinet's silhouette dark at the centre.

#### The Regional Manager

**DDB-BAT-BBZ-022 · Quarterly Haymaker** · Boss Attack · High · Power 4 · Boss Arsenal
Effect: *If no Defense card is played against this strike, it gets +1 Power.*
```json
[{"trigger":"onDefenseDeclared","action":"conditional","target":"self","conditions":[{"kind":"defenderPlayedDefense","operator":"==","value":false}],"then":[{"action":"modifyAttackPower","target":"source","amount":1,"options":{"strike":"first","nativeEffect":"combat.modifyAttackPower"}}]}]
```
Flavor: *Results are down. So are you.*
Art: A faceless figure in a sharp ink-blue suit (no fighter likeness, since any fighter can be the Manager) swings a
rolled-up quarterly report like a club; a falling bar chart drawn in the background (bars only).

**DDB-BAT-BBZ-023 · Downsizing Sweep** · Boss Attack · Low · Power 3 · Boss Arsenal
Effect: *On Hit: give the target 1 Crumpled.*
```json
[{"trigger":"onHit","action":"conditional","target":"self","then":[{"action":"applyStatus","target":"opponent","amount":1,"status":"Crumpled"}]}]
```
Flavor: *Your position has been made smaller.*
Art: The suited figure drops into a low spinning sweep, a pink-slip-shaped paper (blank) whipping off the heel.

**DDB-BAT-BBZ-024 · All-Hands Slam** · Boss Attack · Mid · Power 5 · Boss Arsenal · wound up in Synergy Session
Effect: *If this strike is Blocked, the next Boss Attack before Honor gets −1 Power on its first strike.*
```json
[{"trigger":"afterResolve","action":"conditional","target":"self","conditions":[{"kind":"attackBlocked","operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"armNextBossAttackPower","automatic":true,"descriptiveOnly":true,"stacking":"replaceSameCatalogMarker","amount":-1,"strike":"first","consume":"nextBossAttackDeclaration","expires":"nextHonor"}}]}]
```
Flavor: *Attendance is mandatory. So is impact.*
Art: The suited figure brings both fists down on a conference table that splits in two, a shockwave of meeting
agendas and paper cups flying outward.

### 16.2 Boss Blitz player cards (12)

Ten are **trophies** (one per boss, granted on its first defeat, section 9) and two are **Blitz Market** commons. They
are ordinary collectible cards: they work in every mode, and their boss lines simply do nothing against a fighter.

**DDB-DEF-BBZ-001 · Lane Discipline** · Defense · Cost 3 · Mid · Guard 3 · Rare · trophy: Captain Cone
Effect: *On Block: draw 1 card. If the opponent is a Boss, crack 1 of its Composure.*
```json
[{"id":"shared-ability-1","trigger":"onBlock","action":"conditional","target":"self","then":[{"action":"draw","target":"self","amount":1},{"action":"conditional","target":"self","conditions":[{"kind":"targetIsBoss","operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"crackBossComposure","automatic":true,"descriptiveOnly":true,"amount":1}}]}]}]
```
Flavor: *Stay in your lane. Defend it like it owes you money.*
Art: A fighter in a wide, rooted stance with forearms crossed at the chest, two painted lane lines running straight
past their feet into the distance; a toppled traffic cone at the edge of the frame.

**DDB-CON-BBZ-001 · Exact Change** · Consumable · Cost 1 · Rare · trophy: Snack-Fu 5000
Effect: *When you use this: gain 2 Focus. If the opponent's memo shows a deadline or a wind-up, your next Attack this
turn gets +2 Power on its first strike.*
```json
[{"id":"shared-ability-1","trigger":"onPlay","action":"conditional","target":"self","then":[{"action":"gainFocus","target":"self","amount":2},{"action":"conditional","target":"self","conditions":[{"kind":"bossMemoShows","what":["deadline","windup"],"operator":"==","value":true}],"then":[{"action":"modifyAttackPower","target":"self","amount":2,"duration":"nextAttackThisTurnFirstStrike"}]}]}]
```
Flavor: *The machine respects one thing. You found it.*
Art: A fighter's hand flicks a single coin through the air toward a vending machine's slot, the coin catching a bright
ember glint; the machine's panel lights stutter.

**DDB-KAT-BBZ-001 · Void Stamp** · Kata · Cost 3 · Rare · trophy: The Stamp Custodian
Effect: *As you play this: your next Attack this turn gets +1 Power on its first strike, or +3 instead if the opponent
has a face-up Boss Guard. Once per turn.*
```json
[{"id":"shared-ability-1","trigger":"onPlay","limit":{"per":"turn","count":1,"scope":"playerAndCatalog"},"action":"conditional","target":"self","conditions":[{"kind":"hasFaceUpBossGuard","operator":"==","value":true}],"then":[{"action":"modifyAttackPower","target":"self","amount":3,"duration":"nextAttackThisTurnFirstStrike"}],"else":[{"action":"modifyAttackPower","target":"self","amount":1,"duration":"nextAttackThisTurnFirstStrike"}]}]
```
Flavor: *Every approval can be un-approved by someone with a bigger stamp.*
Art: A fighter slams a rubber stamp down onto a raised paper shield, the shield cracking along a clean diagonal; the
stamp's face is a blank ring.

**DDB-KAT-BBZ-002 · Extension Request** · Kata · Cost 2 · Rare · trophy: Director Clipwell
Effect: *As you play this: draw 1 card. If the opponent has a deadline running, it gets 1 more turn (one of its
delays).*
```json
[{"id":"shared-ability-1","trigger":"onPlay","action":"conditional","target":"self","then":[{"action":"draw","target":"self","amount":1},{"action":"conditional","target":"self","conditions":[{"kind":"bossMemoShows","what":["deadline"],"operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"postponeBossDeadline","automatic":true,"descriptiveOnly":true,"turns":1}}]}]}]
```
Flavor: *Granted, pending the approval of the extension's extension.*
Art: A fighter calmly holds up a single form at arm's length; behind it a wall clock's minute hand is visibly bent
backward.

**DDB-DEF-BBZ-002 · Fire-Retardant Brief** · Defense · Cost 4 · High · Guard 3 · Rare · trophy: Sister Cinder
Effect: *On Block: remove 1 Scorch from yourself; then gain 1 Barrier.*
```json
[{"id":"shared-ability-1","trigger":"onBlock","action":"conditional","target":"self","then":[{"action":"removeStatus","target":"self","amount":1,"status":"Scorch"},{"action":"applyStatus","target":"self","amount":1,"status":"Barrier"}]}]
```
Flavor: *Filed with the court in asbestos-free triplicate.*
Art: A fighter raises a thick bound legal brief like a shield, ember flames parting around its edges and leaving the
fighter untouched.

**DDB-GEA-BBZ-001 · Non-Slip Soles** · Gear · Cost 4 · Accessory · Rare · trophy: Chief Inspector Buffer
Effect: *Accessory. When equipped: remove up to 3 Wet Floor from yourself. At the start of your Yell: remove 1 Wet
Floor from yourself.*
```json
[{"id":"shared-ability-1","trigger":"onEquip","action":"conditional","target":"self","then":[{"action":"removeStatus","target":"self","amount":3,"status":"Wet Floor"}]},{"id":"shared-ability-2","trigger":"onInitiate","action":"conditional","target":"self","then":[{"action":"removeStatus","target":"self","amount":1,"status":"Wet Floor"}]}]
```
Flavor: *Certified for every surface the Inspector has opinions about.*
Art: Close-up of a pair of training shoes with deep paper-cut tread patterns, planted firmly in a glossy blue puddle
that doesn't ripple.

**DDB-WPN-BBZ-001 · Allen Key** · Weapon · Cost 6 · 1 Hand · Attack Bonus +1 · Rare · trophy: The Warranty Void
Effect: *1 Hand. While equipped: your Attacks get +1 Power. Your Attacks aimed at an armor part get +2 more Power on
their first strike.*
```json
[{"id":"lasting-attack-bonus","trigger":"passive","action":"choice","target":"self","options":{"handler":"paperfu.weaponContribution","amount":1,"component":"WeaponATK","scope":"whileEquipped","positiveContributionQualifiesForWear":true,"remainsWhileExhausted":true}},{"id":"shared-ability-1","trigger":"onAttackDeclared","action":"conditional","target":"self","conditions":[{"kind":"strikeAimedAtPart","operator":"==","value":true}],"then":[{"action":"modifyAttackPower","target":"self","amount":2,"duration":"thisStrike"}]}]
```
Flavor: *It came with the robot. Now the robot comes apart with it.*
Art: An oversized hex key gripped like a tonfa, its short end glinting ember; a single loose bolt spinning in the air
beside it.

**DDB-WPN-BBZ-002 · The Chairman's Folding Chair** · Weapon · Cost 7 · 2 Hands · Attack Bonus +1 · Rare · trophy:
Chairman Foldwell
Effect: *2 Hands. While equipped: your Attacks get +1 Power. After your Attack is Blocked: gain 1 Barrier.*
```json
[{"id":"lasting-attack-bonus","trigger":"passive","action":"choice","target":"self","options":{"handler":"paperfu.weaponContribution","amount":1,"component":"WeaponATK","scope":"whileEquipped","positiveContributionQualifiesForWear":true,"remainsWhileExhausted":true}},{"id":"shared-ability-1","trigger":"afterResolve","action":"conditional","target":"self","conditions":[{"kind":"attackBlocked","operator":"==","value":true}],"then":[{"action":"applyStatus","target":"self","amount":1,"status":"Barrier"}]}]
```
Flavor: *Seats one. Defends one. Settles every argument about who sits where.*
Art: A battered metal folding chair, half open, held overhead in a ready stance; its seat has a faint brass "reserved"
plaque (blank).

**DDB-ATK-BBZ-001 · Cross-Referenced Strike** · Attack · Cost 5 · High · Power 3 · Rare · trophy: The Archive
Effect: *On Hit: if the target is a Boss, crack 1 of its Composure; otherwise draw 1 card. Once per turn.*
```json
[{"id":"shared-ability-1","trigger":"onHit","limit":{"per":"turn","count":1,"scope":"playerAndCatalog"},"action":"conditional","target":"self","conditions":[{"kind":"targetIsBoss","operator":"==","value":true}],"then":[{"action":"conditional","target":"self","options":{"procedure":"crackBossComposure","automatic":true,"descriptiveOnly":true,"amount":1}}],"else":[{"action":"draw","target":"self","amount":1}]}]
```
Flavor: *See also: the answer.*
Art: A high knife-hand strike that trails a ribbon of index tabs, each tab connected to the next by a thin ink line, as
if the strike were a filing system.

**DDB-CON-BBZ-002 · Performance Bonus** · Consumable · Cost 3 · Rare · trophy: The Regional Manager (first review at
120 damage)
Effect: *When you use this: draw 1 card; then gain 1 Rush Order. If the opponent is Flustered, also gain 2 Focus.*
```json
[{"id":"shared-ability-1","trigger":"onPlay","action":"conditional","target":"self","then":[{"action":"draw","target":"self","amount":1},{"action":"applyStatus","target":"self","amount":1,"status":"Rush Order"},{"action":"conditional","target":"self","conditions":[{"kind":"targetFlustered","operator":"==","value":true}],"then":[{"action":"gainFocus","target":"self","amount":2}]}]}]
```
Flavor: *Exceeds expectations. Expectations have been notified.*
Art: A sealed brass-edged envelope bursting open, a gold-star sticker and a single paper confetti strip floating out
(a quiet moment, no confetti storm).

**DDB-KAT-BBZ-003 · Read the Memo** · Kata · Cost 2 · Common · Blitz Market
Effect: *As you play this: draw 1 card. If the opponent's memo shows a strike, gain 1 Barrier.*
```json
[{"id":"shared-ability-1","trigger":"onPlay","action":"conditional","target":"self","then":[{"action":"draw","target":"self","amount":1},{"action":"conditional","target":"self","conditions":[{"kind":"bossMemoShows","what":["strike"],"operator":"==","value":true}],"then":[{"action":"applyStatus","target":"self","amount":1,"status":"Barrier"}]}]}]
```
Flavor: *Nobody reads the memo. That is why the memo wins.*
Art: A fighter reading a memo held at arm's length while leaning casually out of the way of a fist that passes just
behind the paper.

**DDB-ATK-BBZ-002 · Interrupting Elbow** · Attack · Cost 3 · Mid · Power 2 · Common · Blitz Market
Effect: *As you play this: if the opponent's memo shows a wind-up, this strike gets +2 Power.*
```json
[{"id":"shared-ability-1","trigger":"onAttackDeclared","action":"conditional","target":"self","conditions":[{"kind":"bossMemoShows","what":["windup"],"operator":"==","value":true}],"then":[{"action":"modifyAttackPower","target":"self","amount":2,"duration":"thisStrike"}]}]
```
Flavor: *Sorry to cut in. Not sorry.*
Art: A sharp elbow strike delivered mid-step into the chest of a looming figure who is still raising both arms for a
big swing; motion lines show the swing frozen.

### 16.3 The boss-memo family (one generic resolver group)

Four Boss conditions and two Boss host procedures, registered once in `engine/bosses/boss-conditions.mjs` and
`engine/bosses/boss-procedures.mjs` (the same places as every other Boss fact and procedure), generic over any boss and
any card. Any card may print them. Each reads the opposing revision 3 Boss's stored plan, standing verbs or Composure;
outside a revision 3 Boss fight every condition is false and both procedures do nothing.

| Kind | Shape | Meaning |
|---|---|---|
| condition `targetIsBoss` | `{ kind, operator: "==", value }` | The card's controller is facing the Boss (the actor is a player seat in a Boss fight). |
| condition `bossMemoShows` | `{ kind, what: ["strike" \| "windup" \| "guard" \| "deadline" \| "part" \| "status"], zone?, operator, value }` | The Boss's memo (rest of its plan) or a standing verb shows one of `what` (in `zone`, if given). |
| condition `targetFlustered` | `{ kind, operator, value }` | The Boss is Flustered. |
| condition `strikeAimedAtPart` | `{ kind, operator, value }` | This strike is aimed at an armor part. |
| procedure `crackBossComposure` | `{ procedure, automatic: true, descriptiveOnly: true, amount: 1..2 }` | Removes Composure pips the way an answer does (same recovery rule), but counts as no answer. |
| procedure `postponeBossDeadline` | `{ procedure, automatic: true, descriptiveOnly: true, turns: 1 }` | Adds a turn to the running deadline, using one of its delays. Nothing if none remain. |

### 16.4 Boss Profile text, revision 3

*As built (step 2):* Story Mode still deals these nine Profiles on the original rules, so their printed cards stay as
they are for now. The revision 3 text below lives in `content/bosses/v3/roster.json` (`summary`), which the mat and the
dossier show; the cards are reprinted with it when Story moves off the original rules. The Regional Manager's own
Profile (DDB-BPR-BBZ-001) is printed with the `bossV3Encounter` program from the start.

The nine rotation Profiles keep their IDs, names, stats, art and flavor. Their printed rules become their encounter in
one paragraph, and their program becomes a single descriptive host procedure:

```json
[{"trigger":"passive","action":"conditional","target":"self","options":{"procedure":"bossV3Encounter","automatic":true,"descriptiveOnly":true}}]
```

*Superseded (stack review P7):* the rules text below is the step 1 draft. The current text is each entry's `summary`
in `content/bosses/v3/roster.json`, which a test keeps in step with its encounter.

| ID | Revision 3 rules text |
|---|---|
| DDB-BPR-CORE-002 Captain Cone | Stage Fit: Rival. Composure 2. Posts one strike a turn, rotating High, Mid, Low. From half HP it also parks a Guard on the lane it just struck. Answer: Block the posted lane; Attack the parked lane. |
| DDB-BPR-CORE-009 Snack-Fu 5000 | Stage Fit: Rival. Composure 2. Its Dispensing deadline adds +2 Power when it runs out; 5 damage delays it. From half HP it winds up a Jumbo Can Toss. Answer: delay, interrupt or Block. |
| DDB-BPR-CORE-011 The Stamp Custodian | Stage Fit: Rival. Composure 2. Puts up a Guard in a rotating zone before it strikes. Answer: Attack into the Guard; Block its strikes. |
| DDB-BPR-CORE-005 Director Clipwell | Stage Fit: Mini-Boss. Composure 3. Runs a Filing Deadline (+2 Power when it runs out; 6 damage delays it). Once it fires, the deadline repeats every 2 turns. Answer: delay it; Block. |
| DDB-BPR-CORE-008 Sister Cinder | Stage Fit: Mini-Boss. Composure 3. Her objections Scorch on a Hit. From half HP she winds up a Closing Argument. Answer: Block the objection; interrupt the argument. |
| DDB-BPR-CORE-004 Chief Inspector Buffer | Stage Fit: Mini-Boss. Composure 3. A Wet Floor Sign (8 HP) takes 2 off your Low strikes until broken. Then he winds up a Full Polish. Answer: break the sign; interrupt or Block. |
| DDB-BPR-CORE-010 The Warranty Void | Stage Fit: Final Boss. Composure 3. Warranty Plating (10 HP) takes 2 off every strike until broken. Then a Recall Notice deadline runs; below 35% it strikes twice and winds up Total Recall. |
| DDB-BPR-CORE-003 Chairman Foldwell | Stage Fit: Final Boss. Composure 3. Puts up a Guard every turn. From 60% it winds up Musical Chairs; from 30% it drops its Guards and strikes twice. Answer: Attack into Guards; interrupt; Block. |
| DDB-BPR-CORE-001 The Archive | Stage Fit: Final Boss. Composure 3. An Acting Lock (8 HP) takes 3 off your Mid strikes until broken. Then an Overdue Notice repeats; below 30% it strikes twice and winds up the Final Index. |

---

## 16½. Design note: co-op Boss pressure (parked until co-op tables open)

No player path deals a two-player Boss fight yet, so co-op is not a precondition for switching V3 on (lead, Dec 18).
What the step-5 measurements showed, for whoever opens co-op tables:

- **HP is not the lever.** Two teams of three (Certified Auto, 10 seeds per encounter) cleared every V3 stage 100% at
  co-op HP 1.4×, 2×, 2.6× and 3.2× of solo; validation caps co-op HP at 400. Two teams deal about twice the damage a
  round (a 147-HP Final fell in 8 rounds where the solo 105 HP took 11).
- **A strike per player is the starting point.** A prototype that posts each strike step once per living player cut
  Final clears to 63–83% at 2–3× HP, but Rivals and Minis stayed at 100%: most copies never posted, because each strike
  reserves a card from the Boss's small signature Arsenal (a Rival's runs dry after two).
- **Plan: an "echo".** In co-op each strike step's card is played once for real and, for each other living player, as a
  temporary copy aimed at that player (one per player, never two at the same one); the copy leaves play after it
  resolves and never enters the Boss's deck or discard. It scales with the number of seats, never with an ID, and keeps
  each player's pressure what a solo player meets. Then tune co-op HP until each tier's 2-team clear rate is within 10
  points of solo, with the sims in the PR.

---

## 17. Proposal: raid boards (a future Quarterly Review)

*Proposal only. Nothing here is built or scheduled.*

**Idea.** The Regional Manager stops being one target. The mat shows a board of two or three **pieces** with their
own HP and their own memo line: limbs ("the clipboard arm", "the expense-report arm"), minions ("two interns") or lanes
("the High desk, the Low filing drawer"). Each piece posts its own question; breaking a piece removes its question for
good and cracks the Manager's Composure. The core can only be hit hard once its pieces are down, or while it's
Flustered.

**What it adds.** Target choice every turn (which piece first), co-op roles (one player on the arm, one on the core),
and a weekly puzzle with more variety than an agenda order. It's the natural place for the boss-memo cards that aim at
parts.

**What it costs.**

- *Engine:* each piece needs its own plan, targeting and turn order. Today's armor part is a passive HP pool, not an
  actor. Roughly the size of the V3 engine again.
- *Art:* per piece, an illustration in three states, plus per-week variants to stay fresh. Expect 6–9 new pieces for a
  first set.
- *Sims and Auto:* Auto must choose targets; the sim needs a target-choice policy and more seeds per week.
- *Phone:* three pieces each with a memo line don't fit a 360 px header. It needs a board view above the mat (the mat
  shrinks) or a swipeable piece strip. Both need a new layout in both themes, with 44 px targets for aiming.

**Recommendation.** Not before V3 has shipped and been tuned for a few weeks. If the Quarterly Review is still the
least-played Today desk then, start with a **two-piece pilot** (core plus one limb) on one week's agenda, using the
existing armor-part art style, and measure it against the plain agenda before any art commission. Skip minions and
lanes until the pilot shows players choose targets rather than just hitting the biggest number.

## Appendix A: the V2 baseline

`scripts/measure/boss-v2-sim.mjs`, seeds 1..20, solo, a three-fighter team. "Hand proxy" is the engine's default play
aiming at an armor part while one holds; "Auto" is Certified Auto. The rev 1 columns run the same stage and Profile on
the original rules (the four preview-only Profiles 011 to 014 have no rev 1 game). The shipped script stops at the
first preview-only Profile under rev 1; this table was produced with that one row skipped, and the build PRs fix the
script along with replacing it.

| Fight | Profiles | Player seat | Wins | Win rate | Avg rounds | Avg fighters K.O.'d | Part broken |
|---|---|---|---|---|---|---|---|
| archive-mini-boss | DDB-BPR-CORE-001 | hand proxy | 0/20 | 0% | 11.8 | 3.0 | 0/20 |
| archive-mini-boss | DDB-BPR-CORE-001 | Auto | 12/20 | 60% | 12.8 | 1.9 | 0/20 |
| archive-mini-boss | DDB-BPR-CORE-001 | hand proxy (rev 1) | 20/20 | 100% | 13.3 | 0.0 | 0/20 |
| archive-mini-boss | DDB-BPR-CORE-001 | Auto (rev 1) | 20/20 | 100% | 9.2 | 0.0 | 0/20 |
| archive-final-boss | DDB-BPR-CORE-001 | hand proxy | 0/20 | 0% | 17.3 | 3.0 | 0/20 |
| archive-final-boss | DDB-BPR-CORE-001 | Auto | 12/20 | 60% | 17.1 | 1.9 | 0/20 |
| archive-final-boss | DDB-BPR-CORE-001 | hand proxy (rev 1) | 20/20 | 100% | 17.4 | 0.1 | 0/20 |
| archive-final-boss | DDB-BPR-CORE-001 | Auto (rev 1) | 20/20 | 100% | 11.7 | 0.0 | 0/20 |
| captain-cone-rival | DDB-BPR-CORE-002 | hand proxy | 10/20 | 50% | 8.4 | 2.5 | 0/20 |
| captain-cone-rival | DDB-BPR-CORE-002 | Auto | 15/20 | 75% | 7.3 | 2.0 | 0/20 |
| captain-cone-rival | DDB-BPR-CORE-002 | hand proxy (rev 1) | 20/20 | 100% | 5.7 | 0.0 | 0/20 |
| captain-cone-rival | DDB-BPR-CORE-002 | Auto (rev 1) | 20/20 | 100% | 4.9 | 0.0 | 0/20 |
| foldwell-final-boss | DDB-BPR-CORE-003 | hand proxy | 0/20 | 0% | 15.6 | 3.0 | 0/20 |
| foldwell-final-boss | DDB-BPR-CORE-003 | Auto | 12/20 | 60% | 15.8 | 1.8 | 0/20 |
| foldwell-final-boss | DDB-BPR-CORE-003 | hand proxy (rev 1) | 19/20 | 95% | 16.9 | 0.5 | 0/20 |
| foldwell-final-boss | DDB-BPR-CORE-003 | Auto (rev 1) | 20/20 | 100% | 10.7 | 0.0 | 0/20 |
| buffer-rival | DDB-BPR-CORE-004 | hand proxy | 2/20 | 10% | 8.5 | 2.9 | 0/20 |
| buffer-rival | DDB-BPR-CORE-004 | Auto | 11/20 | 55% | 8.1 | 2.1 | 0/20 |
| buffer-rival | DDB-BPR-CORE-004 | hand proxy (rev 1) | 20/20 | 100% | 6.7 | 0.0 | 0/20 |
| buffer-rival | DDB-BPR-CORE-004 | Auto (rev 1) | 20/20 | 100% | 5.5 | 0.0 | 0/20 |
| buffer-mini-boss | DDB-BPR-CORE-004 | hand proxy | 0/20 | 0% | 10.1 | 3.0 | 0/20 |
| buffer-mini-boss | DDB-BPR-CORE-004 | Auto | 12/20 | 60% | 10.2 | 2.0 | 0/20 |
| buffer-mini-boss | DDB-BPR-CORE-004 | hand proxy (rev 1) | 20/20 | 100% | 9.3 | 0.0 | 0/20 |
| buffer-mini-boss | DDB-BPR-CORE-004 | Auto (rev 1) | 20/20 | 100% | 7.2 | 0.0 | 0/20 |
| clipwell-rival | DDB-BPR-CORE-005 | hand proxy | 2/20 | 10% | 9.2 | 2.9 | 0/20 |
| clipwell-rival | DDB-BPR-CORE-005 | Auto | 13/20 | 65% | 9.2 | 1.8 | 0/20 |
| clipwell-rival | DDB-BPR-CORE-005 | hand proxy (rev 1) | 20/20 | 100% | 6.4 | 0.0 | 0/20 |
| clipwell-rival | DDB-BPR-CORE-005 | Auto (rev 1) | 20/20 | 100% | 5.3 | 0.0 | 0/20 |
| clipwell-mini-boss | DDB-BPR-CORE-005 | hand proxy | 0/20 | 0% | 10.8 | 3.0 | 0/20 |
| clipwell-mini-boss | DDB-BPR-CORE-005 | Auto | 10/20 | 50% | 10.9 | 1.9 | 0/20 |
| clipwell-mini-boss | DDB-BPR-CORE-005 | hand proxy (rev 1) | 20/20 | 100% | 8.8 | 0.0 | 0/20 |
| clipwell-mini-boss | DDB-BPR-CORE-005 | Auto (rev 1) | 20/20 | 100% | 7.0 | 0.0 | 0/20 |
| leasehold-mini-boss | DDB-BPR-CORE-006 | hand proxy | 1/20 | 5% | 11.1 | 2.9 | 0/20 |
| leasehold-mini-boss | DDB-BPR-CORE-006 | Auto | 12/20 | 60% | 10.8 | 1.9 | 0/20 |
| leasehold-mini-boss | DDB-BPR-CORE-006 | hand proxy (rev 1) | 20/20 | 100% | 9.8 | 0.0 | 0/20 |
| leasehold-mini-boss | DDB-BPR-CORE-006 | Auto (rev 1) | 20/20 | 100% | 7.5 | 0.0 | 0/20 |
| misdemeanor-final-boss | DDB-BPR-CORE-007 | hand proxy | 3/20 | 15% | 13.4 | 2.9 | 0/20 |
| misdemeanor-final-boss | DDB-BPR-CORE-007 | Auto | 8/20 | 40% | 12.1 | 2.3 | 0/20 |
| misdemeanor-final-boss | DDB-BPR-CORE-007 | hand proxy (rev 1) | 20/20 | 100% | 9.1 | 0.5 | 0/20 |
| misdemeanor-final-boss | DDB-BPR-CORE-007 | Auto (rev 1) | 20/20 | 100% | 7.7 | 0.2 | 0/20 |
| cinder-mini-boss | DDB-BPR-CORE-008 | hand proxy | 0/20 | 0% | 10.9 | 3.0 | 0/20 |
| cinder-mini-boss | DDB-BPR-CORE-008 | Auto | 12/20 | 60% | 11.4 | 1.9 | 0/20 |
| cinder-mini-boss | DDB-BPR-CORE-008 | hand proxy (rev 1) | 20/20 | 100% | 9.3 | 0.0 | 0/20 |
| cinder-mini-boss | DDB-BPR-CORE-008 | Auto (rev 1) | 20/20 | 100% | 7.1 | 0.0 | 0/20 |
| snack-fu-rival | DDB-BPR-CORE-009 | hand proxy | 3/20 | 15% | 7.1 | 2.9 | 0/20 |
| snack-fu-rival | DDB-BPR-CORE-009 | Auto | 13/20 | 65% | 6.7 | 2.1 | 0/20 |
| snack-fu-rival | DDB-BPR-CORE-009 | hand proxy (rev 1) | 20/20 | 100% | 4.4 | 0.0 | 0/20 |
| snack-fu-rival | DDB-BPR-CORE-009 | Auto (rev 1) | 20/20 | 100% | 4.1 | 0.0 | 0/20 |
| warranty-void-final | DDB-BPR-CORE-010 | hand proxy | 4/20 | 20% | 15.2 | 2.6 | 20/20 |
| warranty-void-final | DDB-BPR-CORE-010 | Auto | 13/20 | 65% | 15.8 | 1.8 | 0/20 |
| warranty-void-final | DDB-BPR-CORE-010 | hand proxy (rev 1) | 20/20 | 100% | 9.1 | 0.2 | 0/20 |
| warranty-void-final | DDB-BPR-CORE-010 | Auto (rev 1) | 20/20 | 100% | 7.7 | 0.1 | 0/20 |
| custodian-rival | DDB-BPR-CORE-011 | hand proxy | 3/20 | 15% | 8.8 | 2.9 | 0/20 |
| custodian-rival | DDB-BPR-CORE-011 | Auto | 12/20 | 60% | 8.1 | 1.9 | 0/20 |
| backlog-mini-boss | DDB-BPR-CORE-012 | hand proxy | 2/20 | 10% | 11.0 | 2.9 | 0/20 |
| backlog-mini-boss | DDB-BPR-CORE-012 | Auto | 14/20 | 70% | 11.2 | 1.7 | 0/20 |
| deputy-mini-boss | DDB-BPR-CORE-013 | hand proxy | 3/20 | 15% | 9.4 | 2.8 | 0/20 |
| deputy-mini-boss | DDB-BPR-CORE-013 | Auto | 10/20 | 50% | 9.3 | 2.3 | 0/20 |
| acting-lock-final-boss | DDB-BPR-CORE-014 | hand proxy | 0/20 | 0% | 14.8 | 3.0 | 20/20 |
| acting-lock-final-boss | DDB-BPR-CORE-014 | Auto | 10/20 | 50% | 13.4 | 1.9 | 0/20 |
| pilot ladder | DDB-BPR-CORE-002 → DDB-BPR-CORE-005 → DDB-BPR-CORE-010 | hand proxy | 0/20 | 0% | 9.7 | 3.0 | 0/20 |
| pilot ladder | DDB-BPR-CORE-002 → DDB-BPR-CORE-005 → DDB-BPR-CORE-010 | Auto | 3/20 | 15% | 11.9 | 2.9 | 0/20 |
| pilot ladder | DDB-BPR-CORE-002 → DDB-BPR-CORE-005 → DDB-BPR-CORE-010 | hand proxy (rev 1) | 20/20 | 100% | 19.1 | 0.1 | 0/20 |
| pilot ladder | DDB-BPR-CORE-002 → DDB-BPR-CORE-005 → DDB-BPR-CORE-010 | Auto (rev 1) | 20/20 | 100% | 13.8 | 0.0 | 0/20 |

