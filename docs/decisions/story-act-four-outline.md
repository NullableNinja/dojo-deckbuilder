# Act IV outline: Rank, Salvage and Luck (S5, design only)

**Status: approved by the lead (decisions below). Content follows in two PRs, key line first.**

This doc is built from:
- BIBLE §4.2's Act IV row, Ida's Act IV beat (BIBLE §2), EVT-14 (the four trading names, one account) and EVT-22;
- `docs/story/rebuild-2026-12.md` §6 rows 13–14, the side-case list and the S5 plan;
- the campaign briefs (`docs/story/campaign-briefs.json`, orders 23–28);
- the arcs' own gates in the package;
- the existing acting art in `app/assets/story/acting/`.

It keeps every rule Acts II and III settled:
- fighters are introduced on screen;
- there is one perspective line ("Agent, you're in X's place");
- a case adds at most one new proper noun;
- the reveal comes at the fight, and the narrator resolves nothing;
- canon order holds for every opponent, reference and stamp;
- no junior is ever a Carbon;
- every reveal is set up.

## Decisions (lead, on review)

- **AT4-1. Ida's choice is in the key line.** Her refusal of the renewed contract moves to the Belt Collector's won scene, the last key case. The realization ("I work for these people.") comes at his fight and the choice after it. Ronin keeps only her aside "One roll. He let it land."
- **AT4-2. One new name.** The Belt Collector's one new name is **D. Clipwell**. On screen the register is "the sale register"; there is no second new name. "Claims Catalogue" stays a glossary term.
- **AT4-3. The mug's giver.** Coupon Carl gives Panda the mug in Panda's case (`trash-panda-polishes-mug`). Kixalot's art (`sir-kixalot-presents-the-mug`) goes to his own case.
- **AT4-4. The elite is a fighter for now.** Backlog can't play in Story: its profile is written for Boss rules revision 2, and Story's bouts run revision 1 (as do the other new profiles, 011–014). Madam Misdemeanor's final-boss encounter read 100% on 40 seeds, over the elite ceiling. So Panda's elite is a plain fighter elite from the Act I–III key line, Wavey Davey, at a fixed HP tuned to 75–95% on 40 seeds with the hand proxy under 95%. Misdemeanor stays Act IV's act elite in `story-mode.json`, placed on El Pollo Rojo's unconverted chapter until the side-case PR. **Someday:** swap in a Boss Blitz elite once Story can play rev-2/3 boss profiles (Bosses lane); Madam Misdemeanor's rival encounter goes on the same list.
- **AT4-5. Two PRs.** First the key line (Panda, then the Belt Collector), then the four side cases. They batch together if both are ready.
- **AT4-6. The pay pin.** Each PR body shows how the Story pay pin moves. The Economy lane does a one-line check on the key-line PR only, unless a side case moves the pin by more than 5%.

## The act in one breath

Every outside villain bought from what looked like a different seller. It is one sale register, one account (-0606), one seller (Foldwell Shared Services) and one Administrator, **D. Clipwell**. The office that only seemed to stamp the salvage orders was selling the claims. A gift is not a cost.

Ida realizes she works for the seller, and at the act's end she chooses: she declines the renewed contract and declares her books evidence.

**Act IV's question:** what do they actually want? It stays open into Act V (Clause 12).

## Canon order

Act IV opens when Act III's key line is filed (Miss Direction's case). Its gates are already in the package:
- the key line runs Panda (arc-015) → Belt Collector (arc-034);
- the four side cases (arc-032 Kixalot, arc-035 Nerfhammer, arc-011 El Pollo Rojo, arc-029 Ronin) open together with Panda's, once Baron, Pete, Val and Miss Direction are filed.

So the key cases may lean on Acts I–III's key lines. The side cases may lean on the same, **but not on Panda's or the Belt Collector's case.** That rules out these in a side case:
- the register or catalogue;
- -0606's owner;
- Clipwell's name;
- "owner before finder".

Act III's side cases may be unplayed, so they are echoed only behind their world flags (AT3-5).

| Order | Case | Path | Opens after |
|---|---|---|---|
| 23 | The Holy Grail Is a Yogurt Cup (Honorable Trash Panda) | key | Act III's key line |
| 23 | The Order of the Steel-Toed Foot (Sir Kixalot) | side | Act III's key line |
| 23 | Working As Unintended (The Nerfhammer) | side | Act III's key line |
| 23 | The Chicken Is Not Company Property (El Pollo Rojo) | side | Act III's key line |
| 23 | Snake Eyes for the House (Ronin Reroll) | side | Act III's key line |
| 24 | Mint Condition, Morally Damaged (The Belt Collector) | key | Panda |

## Key cases

| # | Case (lead) | Goal (rebuild §6) | Boss / elite (canon order) | The reveal at the fight | Exhibit | One new name |
|---|---|---|---|---|---|---|
| 13 | **The Holy Grail Is a Yogurt Cup** (Panda) | `deliver`: return a thing to its owner's pocket | Boss: Miss Direction (order 22). Elite: Wavey Davey (AT4-4) on the optional wing. | The salvage register declares things "abandoned" while they are still in their owners' pockets. One page reads "Recoverable Assets Ltd. (a division), Lot 14", remitting to **-0606**. Ida recognizes the number from the Rebooter's log (Act II, key). It is the first time two sellers meet one account. The page after it reads "Lot 22: one white belt (revocable)": the Agent's. Then Carl gives Panda the mug (AT4-3): "A freely given thing is not a cost." | The salvage register, "abandoned" items still owned | none (-0606 was shown in Act II; Lot numbers are labels) |
| 14 | **Mint Condition, Morally Damaged** (Belt Collector) | `collect`: three belts with names sewn under the lot number | Boss: Panda (order 23; the brief's chapter 1 fight) | **The sale register, whole.** Four letterheads slide together on the Corkboard onto one account number, registered at Room 6. Seller of record: Foldwell Shared Services. Administrator: D. Clipwell. Ida reads it against the Rebooter's log line by line, every sale matches, and says "I work for these people." The Board takes the log into its own custody. He returns the contested belts, Lot 22 among them, and keeps his worthless originals. | The register: one account, D. Clipwell | **D. Clipwell** (AT4-2) |

**How the trading names are shown.** The rule holds: trading names are spoken only as a typeface. The four letterheads are props on the Corkboard. The words on screen are "four letterheads, one account number". No line reads a trading name aloud, which differs from the brief.

**Ida's Act IV beat (BIBLE §2), in the key line.**
- **Panda's case.** She rings the number on the letterhead and gets hold music, then a recorded message: "Your call is important to the Administrator." It is shown as a printed transcript (Clipwell stays off screen).
- **Belt Collector's case.** She realizes at the register, then makes her choice in the won scene (AT4-1).

**The act page.** "Act IV filed" has lines from both key cases, then "Act V: coming soon". It is tested as Acts I–III's pages are.

## Side cases (canon order 23: Acts I–III's key line)

| Case | Goal (proposed) | Boss (canon order) | Reveal at the fight | Notes |
|---|---|---|---|---|
| **The Order of the Steel-Toed Foot** (Kixalot) | `hold`: keep the oath unlicensed to the bell | The Baron (order 16; the "royal" fee meets the Baron's royal manner) | A royal licensing invoice charges every "knight" a fee to defend someone. Its letterhead goes on the Corkboard. He swears an oath of voluntary service with no renewal clause: voluntary service can't be a registered party's cost. | `sir-kixalot-presents-the-mug` (AT4-3: the mug given before the Board) |
| **Working As Unintended** (Nerfhammer) | `collect`: three approval lines | Coach Karen (order 5; rules by the book) | The "overtuned" rule is a copied rulebook page with its approval line blank: copies skip the approval process. He patches himself: hitting is allowed, editing people is not. | `nerfhammer-checks-unsigned-rule`. The brief's "a nerf is a sale" waits for Belt Collector's case; here revoked ranks go "somewhere", unnamed |
| **The Chicken Is Not Company Property** (El Pollo Rojo) | `avoid`: the auction lot tags | C-07 (order 9; once a salvage claim itself) | His old employer bought a copied claim to his mask. The crate of retired mascot heads is his old colleagues, marked for auction by the lot. The league's oath is filed with the Board; the face under the mask stays sealed. | `el-pollo-rojo-checks-taco-lining`. Never show his face |
| **Snake Eyes for the House** (Ronin) | `exact`: one roll, landed where it falls | Steve (order 4; the brief's chapters 1 and 3) | A copied contract offers infinite rerolls and assigns every rejected result to an innocent registered party: Clause 9 at its most extreme. "The house" stays unnamed. He burns it whatever the roll. Ida's aside: "One roll. He let it land." | `ronin-reroll-lifts-the-cup`. Ida's choice is not here (AT4-1) |

Each side case:
- adds an annex line to the act's ruling and never gates a reveal;
- pays its Witness;
- opens the fighter's classified record.

Teaser ring in arc `next` (data only, S4-10's pattern): Kixalot → Nerfhammer → Pollo → Ronin, in brief order.

## What stays locked after Act IV

- **The motive.** It waits for Act V: the burned original Rider, the scorched page, Leasehold's fifteen per cent and **Clause 12**. The Belt Collector's register shows a seller, not what the seller wants.
- **Gramma's belt.** The brief's mustard-stained belt in his armor stays a set-up only: a name stitched under the stain that he won't read out ("I refuse to identify the condiment."). Her name and the 20:00 instructor tag wait for Gramma's case (Act VI).
- **Parry's lid.** Panda's crate may hold an orange lid tagged "unclaimed, ten years" as a running joke. Whose dish it fits stays unsaid.
- **Room 6.** The register says the account is registered at Room 6. Nobody goes in before Joe's case (Act VI); Joe stays out of Act IV.
- **Lee, the 19:52 bell and WX-19's pre-filling** wait for Act VI. **Boo-Fu's waiver** stays "the oldest original in the building" until Boo-Fu's case (Act V, rebuild §6 row 16).
- **The Recruit's record.** No live case has shown lines on the Agent's record, so Lot 22 is shown as a lot and not counted as "the fourth line".

## Mechanics and balance

**No new engine mechanics.** Every goal kind already exists (deliver, collect, hold, avoid, exact). `escort` stays out until a pickup can be passed, not only landed on (Act III's rule).

**Auto floor targets** (the floors Act III ships, plus the S4-11 and S4-12 rules). Act IV gets the same `byAct` row as Act III in `rules.autoFloors`:

| Kind | Target | How it is read |
|---|---|---|
| Fight | mean ≥ 85%, no bout under 85% | 14 floor runs on the 8 CI odds seeds; a miss is re-read on 40 confirmation seeds (#629) |
| Carbon | mean ≥ 80% | as above |
| Elite | 40-seed Auto mean ≥ 75%, under 95% by the hand proxy | the S4-12 reading (80 runs; base-level blind agent as the hand proxy) |
| Boss | mean ≥ 85% and no bout under 75% on 40 seeds; ceiling 99% | the S4-11 reading; exactly 75% is a named miss, below that needs a fix |

**Difficulty.** Auto's fights stay at 85% or more. The challenge rises through the board goals instead, aimed at the same upper-middle band as Act III (AT3-4). Acts I–III are not touched.

**Rewards.**
- 8 Gold Stars on each first clear.
- 6 on completing a key or a side arc, as in Acts II and III.
- The pay pin moves with the content (AT4-6).

**Retired chapters.** Each case retires its arc's chapters 2–4, using Act III's method (archive first, then remove the boards and restore the stamps). These are ch-015-2..4, ch-034-2..4, ch-032-2..4, ch-035-2..4, ch-011-2..4 and ch-029-2..4. ch-034-3 is the only one that names Misdemeanor today.

## Build plan (once the questions are answered)

1. **Key line** (AT4-5): Panda, then Belt Collector, the Act IV page and Ida's beat. Floors, odds refit, story digests.
2. **Side cases**: Kixalot, Nerfhammer, Pollo and Ronin, plus the teaser ring.

Every PR:
- runs `story:check`, `story:board-art:check`, `story:auto-floor -- --shrink --write-odds` (0 cells), the 40-seed boss and elite readings, `npm test`, `test:slow`, the build and health;
- includes shots at 390 and 1440, light and dark.

## For ChatGPT (art/canon)

- **Art:**
  - per-arc covers for arcs 015, 034, 011, 029, 032 and 035 (fallbacks meanwhile);
  - a set-piece image for the four letterheads sliding together on the Corkboard, if none exists.

  The acting art for all six fighters already exists.
- **Canon check:**
  - Ida's choice moved into the Belt Collector's case (AT4-1);
  - Carl as the mug's giver (AT4-3);
  - Davey as the elite for now (AT4-4);
  - Gramma's belt kept as an unnamed set-up;
  - the trading names shown only as letterheads.
