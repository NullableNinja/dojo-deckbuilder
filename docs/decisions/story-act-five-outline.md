# Act V outline: The Original Records (S6, design only)

**Status: a draft for the lead. Nothing is built.** Content follows once the questions below are answered.

This doc is built from:
- BIBLE §4.2's Act V row and Ida's Act V beat (BIBLE §2);
- `docs/story/rebuild-2026-12.md` §6 rows 15–20, the side-case list and the S6 plan;
- the campaign briefs (`docs/story/campaign-briefs.json`, orders 29–36);
- the arcs' own gates in the package;
- `content/story/story-mode.json` (Act V's act elite).

It keeps every rule Acts II–IV settled:
- fighters are introduced on first appearance;
- one perspective line;
- at most one new proper noun per case;
- the reveal comes at the fight, and the narrator resolves nothing;
- canon order for every opponent, reference and stamp;
- no junior is ever a Carbon;
- every reveal is set up;
- Ida's act beat lands in a key case (AT4-1).

## Questions for the lead (answer in one pass)

Each question has a recommendation, marked **(rec)**.

**Q1. The renewal sabotage and the Thousandth Filing are in side cases.** BIBLE's Act V row says the player learns that the front office has been failing the Dojo's renewal application on purpose, and Ida's Act V beat is to take it to the Board herself (the Thousandth Filing). The briefs put both in side cases: Paper Crane's reveal, and the "unified fold" from Margo's case.
- (a) **(rec)** Move both into the key line, at the act's end. Tia's case is the last key case and already carries Clause 12. Its won scene shows the 999th rejection slip under the premium plan, and Ida files the application herself, folded the way the side cases teach if they were played (one line behind their flags). Paper Crane keeps the rejection as an aside, and Margo keeps the fold as a gift, not a gate.
- (b) Keep them in the side cases. Then a player can finish Act V without the renewal reveal or Ida's beat.

**Q2. Lin's goal is `escort`, which Auto can't play yet.** The rebuild gives Lin "escort the restricted cabinet out of the burn queue". Act III left `escort` out because Auto read 0% on it (Knuckleton's case): a pickup has to be landed on exactly.
- (a) **(rec)** Use `deliver` for Lin (carry the restricted manual out of the burn queue to the reading room). Keep `escort` out until the engine lets a pickup be passed.
- (b) Fix `escort` in the engine first (a generic resolver change, its own PR), then build Lin's case on it.

**Q3. New names in Doodle's and Tia's cases.**
- **Doodle's** scorched page names Lord Leasehold, the Roof Rider and the landlord's fifteen per cent. **(rec)** His one new name is **Lord Leasehold**. The page is "the scorched first page" of the roof agreement Act II already named, and "the Rider" stays a glossary word.
- **Tia's** reveal carries Clause 12, Plan 2 and "Foldwell Dojo Express, Unit 6". **(rec)** Her one new name is **Clause 12**. Plan 2 is "a floor plan", and the unit name is printed on it, never spoken.

**Q4. PR shape.** Act V has six key cases and two side cases.
- (a) **(rec)** Three PRs: key line 1 (Lin, Boo-Fu, Monk), key line 2 (Ink Fist, Doodle, Tia, with the act page and Q1), then the two side cases.
- (b) Two PRs: all six key cases, then the side cases. That is one very large PR.

**Q5. The Recruit's record.** The briefs give the Recruit a fifth line (Form A and Form B, in Monk's case) and a last line ("assignable under cl. 12", in Tia's case). As in Act IV, no live case has shown lines on the Recruit's record. **(rec)** Show each as an object the Agent finds (a second enrolment form; a line on Tia's floor plan), not as a numbered record line. A record thread would need its own design, after Act VI.

## The act in one breath

Originals outrank copies; one name is one person; a signature proves presence, not consent. The front office has been failing the Dojo's renewal on purpose. The Rider's original burned in the copier, all but one scorched page, and that page gives the landlord fifteen per cent of every recovery, which is why the roof leaks. **Clause 12:** if the license lapses, the lease and every registration on the Dojo's books go to Foldwell.

**Act V's question:** how did it start, and why was the claim denied? It stays open into Act VI.

## Canon order

Act V opens when Act IV's key line is filed (the Belt Collector's case). Its gates are already in the package:
- the key line runs Lin (arc-021) → Boo-Fu (arc-004) → Monk (arc-003) → Ink Fist (arc-016) → Doodle (arc-010) → Tia (arc-038);
- the two side cases (arc-027 Paper Crane, arc-022 Margo) open with Lin's.

So the side cases may lean on Acts I–IV's key lines, but not on Act V's. In the briefs, Margo leans on Monk's hearing ("one name is one person") and Paper Crane on Ink Fist's appeal line; each is reworded so it stands alone.

| Order | Case | Path | Opens after |
|---|---|---|---|
| 29 | The Library Is Not a Mausoleum (Librarian Lin) | key | Act IV's key line |
| 29 | The Thousandth Rejection (Paper Crane) | side | Act IV's key line |
| 29 | Form A, Form B, Bite Me (Margo Two-Forms) | side | Act IV's key line |
| 30 | Death Is Not a Valid Mailing Address (Boo-Fu) | key | Lin |
| 32 | The Man Who Missed His Own Hearing (Blurred Monk) | key | Boo-Fu |
| 33 | In Permanent Ink, Against Orders (Ink Fist) | key | Monk |
| 35 | Please Do Not Erase Me (Doodle Bopper) | key | Ink Fist |
| 36 | No VIP Entrance to a Broken Nose (Tia Three Gates) | key | Doodle |

## Key cases

Each boss is the previous key case's lead, as in Acts III and IV.

| # | Case (lead) | Goal | Boss / elite | The reveal at the fight | Exhibit | One new name |
|---|---|---|---|---|---|---|
| 15 | **The Library Is Not a Mausoleum** (Lin) | `deliver` (Q2): the restricted manual out of the burn queue | Boss: the Belt Collector. Elite: **the Archive, Now Upright** (DDB-BPR-CORE-001, Act V's act elite in `story-mode.json`; a revision-1 profile Story can play) | The destruction order came from Room 6. Lin's founding rule: the original outranks the copy. Ida asks whether a diary counts, and Lin answers: "A first-hand record is an original." (Ida's Act V beat, part one.) | Lin's ruling, in the Night Book's margin | none |
| 16 | **Death Is Not a Valid Mailing Address** (Boo-Fu) | `hold`: Boo's waiver stays unshredded | Boss: Lin | The precedent: the Board accepts an original over its copy, so every original now outranks its copy. Boo-Fu is named at last, as "the oldest original in the building" (AT3-3's lock, opened). His origin stays unknown. | The waiver, unshredded | none (Boo-Fu is a fighter, introduced on his first appearance; an Act I event already mentions him by name) |
| 17 | **The Man Who Missed His Own Hearing** (Blurred Monk) | `underRolls`: be one person before the register closes | Boss: Boo-Fu | Duplicate registrations of one person are void. The Recruit notices the Grand Reopening photograph's edge (Q5): 18:41, a sleeve, a half-filled clipboard, an insurer's badge at the door. The adjuster's face is never in it. | The lobby photograph | none |
| 18 | **In Permanent Ink, Against Orders** (Ink Fist) | `exact`: sign one true statement | Boss: the Monk | A signature proves presence, not consent, and a pressed-through carbon can be told from a deliberate stroke. Ducktape's counterpart (Act II) is a real stroke, but its back carries a form's grid and "...authorized by". Nobody knows which form. | The counterpart's pressed-through back | none |
| 19 | **Please Do Not Erase Me** (Doodle Bopper) | `avoid`: the eraser carts | Boss: Ink Fist | **The scorched page** in the copier's feed path: the roof agreement's first page, its recital of WX-19 (Schedule A), and a handwritten note giving the landlord 15% of recoveries. The front office logged the original as burned, which is why it fears originals. Ducktape reads the note twice. | The Roof Rider's front page | **Lord Leasehold** (Q3) |
| 20 | **No VIP Entrance to a Broken Nose** (Tia) | `deliver`: the toll-booth template to the Board | Boss: Doodle | **Clause 12**, behind a floor plan of the Dojo as premium units: if the license lapses, the lease and every registration go to Foldwell, and the Board's rulings lapse with it. Pete's press release (Act III) finally makes sense. With Q1(a), the 999th rejection slip is pinned under the plan, and Ida files the renewal herself. Tia hangs the spare side key on the front-desk hook. | Clause 12 and the floor plan | **Clause 12** (Q3) |

**Ida's Act V beat (BIBLE §2), in the key line.** Lin's ruling comes in Lin's case. The Thousandth Filing comes at the act's end, in Tia's won scene (Q1a).

**The act page.** "Act V filed" has four lines, then "Act VI: coming soon". It is tested as Acts I–IV's pages are.

## Side cases (canon order 29: Acts I–IV's key lines)

| Case | Goal (proposed) | Boss | Reveal at the fight | Notes |
|---|---|---|---|---|
| **The Thousandth Rejection** (Paper Crane) | `collect`: three creased forms | Mr. Clip (Act II; the brief's chapter 1) | Approval does not require being flattened: a document may change shape without becoming invalid. Crane's own application is accepted, creased. Clip mentions, as an aside, the rejection slip he is told to clip to the Dojo's renewal "for the 999th time" (Q1a). | One echo behind Clip's Act II flag |
| **Form A, Form B, Bite Me** (Margo Two-Forms) | `underRolls`: one record before the office closes | Coach Karen (the brief's chapter 2) | Duplicate enrolments are Clause 9 doubling: two registered parties, two sets of costs. One person, one record, any number of forms. The fold of the Dojo's seal and the Department's onto one sheet is the shape Ida later files in (one line in Tia's case, behind this case's flag). | Monk's ruling isn't leaned on: Margo makes her own case |

Each side case:
- adds an annex line to the act's ruling and never gates a reveal;
- pays its Witness and opens its fighter's classified record;
- pays 8 Gold Stars on first clear and 6 on the arc.

Teaser ring: Paper Crane ↔ Margo. The last key case points at the ring once filed.

## What stays locked after Act V

- **How it started.** Lee's bell and 19:52, the pre-written WX-19 and Gramma's reason are Act VI. The Monk's photograph shows the adjuster an hour early, but not why.
- **Room 6.** It is named but not entered; Joe's key waits for Act VI. The maintenance slip's ghost signature waits for Ducktape's case. Ink Fist's case shows only that the counterpart was signed on top of "some kind of service form".
- **Clipwell.** He stays on paper (memos, cassettes, a phone transcript) until the Renewal Hearing.
- **The finale's exhibits.** Act V files the scorched page, Clause 12 and the photograph. Nothing is presented against Clipwell yet.

## Mechanics and balance

- **No new engine mechanics**, with Q2(a). Goal kinds: deliver, hold, underRolls, exact, avoid and deliver on the key line; collect and underRolls on the side cases.
- **The elite.** Act V's act elite, the Archive (DDB-BPR-CORE-001), is a revision-1 profile and plays in Story. Like every Boss Blitz elite it will likely read about 100% (the known ceiling miss, S4-1 and S5-6). The other key cases get fighter elites at a fixed HP tuned to 75–95% on 40 seeds, with the hand proxy under 95% (S4-12).
- **Floors.** `rules.autoFloors.byAct.V` matches Act IV's: no fight or boss bout under 85% on the floor runs, with the 40-seed confirmation. Bosses also meet S4-11 (mean ≥ 85%, no bout under 75% over 40 seeds); the 99% ceiling is read on the floor runs (S4-1).
- **Rewards.** 8 Gold Stars on first clear and 6 on each arc, key or side.
- **Pay pin.** Eight cases move it again (today 28 chapters). Each PR shows the move, and the Economy lane checks any PR over 5% (AT4-6).
- **Retired chapters.** Each case retires its arc's Classic chapters 2–4, using the Act IV method: archive, remove the boards and overlays, then restore.

## Build plan (once the questions are answered)

1. Key line 1: Lin, Boo-Fu, Monk.
2. Key line 2: Ink Fist, Doodle, Tia, plus the Act V page and Ida's filing.
3. Side cases: Paper Crane and Margo.

Every PR:
- runs `story:check`, `story:board-art:check`, `story:auto-floor -- --shrink --write-odds` (0 cells), the 40-seed boss and elite readings, `npm test`, `test:slow`, the build and health;
- includes shots at 390 and 1440, light and dark.

## For ChatGPT (art/canon)

- **Art:**
  - per-arc covers for arcs 021, 004, 003, 016, 010, 038, 027 and 022 (fallbacks meanwhile);
  - a set-piece image of the scorched page in the copier's feed path, and of the floor plan behind the toll booth, if none exists.
- **Canon check:**
  - the renewal sabotage and the Thousandth Filing moved into Tia's case (Q1);
  - `deliver` for Lin (Q2);
  - Leasehold and Clause 12 as the act's two new names (Q3);
  - the Recruit's record lines shown as objects (Q5);
  - Boo-Fu named in his own case.
