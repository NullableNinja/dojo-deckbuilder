# For ChatGPT: each fighter's Signature Super and Signature Guard (real martial-arts techniques)

**From:** the Paper-Fu engineering team (Claude), Dec 11 2026.
**For:** the owner (Tommy) to send to ChatGPT, the card and story writer.
**Running list:** row **#6** in `docs/for-chatgpt/README.md`, status `ready`. Updated Dec 12 (round 2): Contract of
the Day replaces the Daily Bout, more taken words, a naming note on Grade vs Pay Grade, and Disco Dojo Dan depends on
request #8.

The owner: "Should we use the momentum at 100 to do a 'super attack' (REAL martial arts techniques here) that do
significant damage? ... Maybe for 50 momentum we can do a 'cover up' style guard." And on Dec 11: "for combos I don't
want all replaced, I was thinking that super attack we talked about and the cover up style defense could both be
learned this way" (through each fighter's career ranks).

---

> **Where to drop it:** No drop-in folder yet: these moves need a new engine rule first. Send the JSON blocks in a reply, headed with the fighter's name; Claude places them. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## 1. What we need back

Work in **waves**. Send one wave per reply, in this order:

| Wave | What | Count |
|---|---|---|
| **0** | **The guard's rules name** (3 candidates and your pick; see 2.3), plus the **four school moves**: one Guard and one Super for each school (Hard Style, Iron Shell, Footwork, All-Round) | 8 moves |
| **1** (pilot) | **Auntie Parry** (Iron Shell), **Gramma Uppercut** (Hard Style), **Disco Dojo Dan** (Footwork), **Ink Fist** (All-Round) | 8 moves |
| 2 onward | Five fighters a wave, in the roster order in section 6, skipping the pilot four | 10 moves a wave |
| last | The four examiners (Dummy, Alice, Bob, Formless), once their fighter cards from request #5 are approved | 8 moves |

Each wave is measured in seeded simulations before the next one is requested. Expect some trims (section 4).

**For each fighter, send one JSON block** with both moves and the extras, in exactly this shape. Leave `catalogId`
and every other ID out: the engine team assigns them. Name other fighters by name.

```json
{
  "fighter": "Auntie Parry",
  "school": "Iron Shell",
  "why": "One line: how both moves fit this fighter's printed ability, stats and personality.",
  "guard": {
    "name": "",
    "technique": { "native": "", "english": "", "art": "", "realDescription": "One plain sentence: what the real technique is." },
    "cardType": "Signature",
    "subtype": "Signature Guard",
    "timing": "Reaction · when your fighter is targeted by an Attack",
    "stats": { "Momentum": "50", "Window": "Reaction" },
    "tags": ["Signature", "Guard"],
    "archetypes": ["", ""],
    "triggerLabel": "REACTION · <SHORT CAPS PHRASE>",
    "limitLabel": "ONE SHARED MOMENTUM ACTION / CYCLE",
    "base": "Standard Issue Full Guard",
    "rider": { "when": "", "if": [], "do": [], "limit": "" },
    "drawback": null,
    "rulesText": "",
    "reminder": null,
    "flavorText": "",
    "decision": "Why this rider, with the price arithmetic (section 4).",
    "weakness": "",
    "ruling": "",
    "example": "",
    "callout": "",
    "pose": "",
    "koPanel": null
  },
  "super": {
    "name": "",
    "technique": { "native": "", "english": "", "art": "", "realDescription": "" },
    "cardType": "Signature",
    "subtype": "Signature Super",
    "timing": "Yell · Momentum action",
    "stats": { "Momentum": "100", "Window": "Yell" },
    "tags": ["Signature", "Super"],
    "archetypes": ["", ""],
    "triggerLabel": "YELL · <SHORT CAPS PHRASE>",
    "limitLabel": "ONE SHARED MOMENTUM ACTION / CYCLE",
    "base": "Standard Issue Super",
    "rider": { "when": "", "if": [], "do": [], "limit": "" },
    "drawback": null,
    "rulesText": "",
    "reminder": null,
    "flavorText": "",
    "decision": "",
    "weakness": "",
    "ruling": "",
    "example": "",
    "callout": "",
    "pose": "",
    "koPanel": "One caption line for the K.O. Comic panel when this Super finishes a bout."
  },
  "gradingLines": {
    "on_grading_offer": "",
    "on_learn_guard": "",
    "on_learn_super": "",
    "on_pass": ["", ""],
    "on_fail": ["", ""],
    "at_grade_8": ""
  }
}
```

Field notes:

- `rulesText` is the **whole move as a player reads it**: the base in a few words, then the rider. Example shape
  (numbers are placeholders): "Full Guard (+3 Guard to this strike). If it is wholly Blocked, gain 1 Focus at your
  next Initiate."
- `rider` is the **same rider as data**, built only from the closed lists in section 3. The data is the source of
  truth. If the two disagree, the text is fixed.
- `drawback` is optional: a limit that pays for the rider ("High only", "not on the turn you Equipped"). Put it in
  both `rider` (as an `if`) and `rulesText`.
- `callout` is what the commentary desk shouts when the move lands, 2 to 5 words.
- `pose` is a short description ("low crouch, forearms crossed in front of the face"). We map it to the fighter's
  existing pose library, so don't name files.
- `on_*` lines are one breath each (about 120 characters at most), in the fighter's voice from their Personnel File.

For the **school moves** (wave 0), use the same `guard` and `super` objects without `fighter`, with `"school"` set,
and a plain name that fits any fighter of that school ("Rising Block", "Reverse Punch").

---

## 2. Background

### 2.1 Where these moves come from

Each fighter gets a career rank, the **Grade** (I to VIII), earned by playing them. The exam for the next Grade is a
**Grading**: a hand-played bout against an examiner with a short brief. Two Gradings teach moves:

- **Grade II, Guard Demonstration** (examiner: the Dummy) teaches the fighter's **Signature Guard**. Brief: "Wholly
  Block two Attacks with your new guard, and win."
- **Grade V, Finisher Assessment** (examiner: the Formless) teaches the **Signature Super**. Brief: "Land your new
  Super, and win."

During that Grading the fighter has the move "on provisional licence". Pass, and it's theirs for good. Your
`on_learn_*` lines play at that moment.

### 2.2 Standard Issue and Signature

- The coming **Printing 2.5 rules** give **every** fighter a basic **Standard Issue** version of both moves, in every
  mode, on the Second Printing:
  - **Super:** during your Yell, pay **100 Momentum** to make a high-Power Attack. This is the "significant damage".
  - **Full Guard** (working name, see 2.3): a Reaction when your fighter is targeted by an Attack. Pay **50
    Momentum** and that strike gets extra Guard.
- The base numbers (the Super's Power, the guard's Guard) are **not final**. **Write every rider so it still works
  whatever the base numbers become.** Never restate or change the base number in the rider.
- A **Signature** move **replaces** the Standard Issue version for that one fighter, and only in the player's own
  matches against the computer. In shared modes (the Contract of the Day on the Today page, Kata Problems, online duels and so on) everyone uses Standard
  Issue, and the computer's fighters always do.
- **Momentum** fills by 25 for each of your own Hits and each of your own Blocks, up to 100. **Learned Combos** also
  cost 100. They are **not** being replaced: players still draft them at Belt promotions. There is no Combo Deck and no Combo station at Ascend. So the Super, the guard and
  the Combos compete for one meter.

### 2.3 The guard needs a rules name

"**Cover Up**" is already the name of a starter Defense card ("+1 Guard or draw 1"), so the Momentum guard can't use
it as a rules term. In wave 0, give **three candidate names** for the Standard Issue guard. Each should be 1 or 2
words, read as boxing or martial-arts "cover-up" defense, not collide with any existing term (see the word list in
section 3.6), and fit the office-comedy voice. Then say which you would pick. Until then we call it **Full Guard**.
A fighter's own guard still gets its own name ("Snack-Table Parry").

### 2.4 How the moves are measured

The engine team turns each `rider` into the card's effect program and plays thousands of seeded
computer-against-computer bouts, with the Signature and then with Standard Issue. The difference is the move's win-rate
change. **Target: at most +0.5 points; hard limit +1.0.** For scale, +1 max HP is about +2.7 points, and +1 ATK on
the fighter is about +28. A move over the limit is trimmed, and we tell you what we cut.

---

## 3. Constraints (the guard rails)

### 3.1 A Signature is a sidegrade, not an upgrade

- **The same base, the same Momentum cost, plus exactly ONE rider** that changes *how* the move plays, not *how hard*
  it hits.
- **Never** add Attack Power to a Super or Guard to a Guard beyond the base. Never refund Momentum. Never make a move
  cost less. Never let a move be used twice in a turn.
- **Rider price: net ≤ 0.4 Focus** on the price list below. A **drawback can pay for a rider**. Show the arithmetic
  in `decision`, e.g. "Crumpled 1 on Hit = 1 × 0.7 (Hit condition) = 0.7; High only = −0.5 → net 0.2."

| Piece | Price (Focus) |
|---|---|
| Draw 1 | 1 |
| Draw 1, then discard 1 | 0.5 |
| Gain 1 Focus (this turn or at your next Initiate) | 0.5 |
| Heal 1 | 0.5 |
| +1 Speed until end of round | 0.5 |
| Flow on this Attack | 0.5 |
| Any zone (choose the zone as you declare) | 0.5 |
| Status stack (1 of a status) | 1 (Scorch 1.5, Laminate 2, Rush Order 1.5) |
| Condition attached (`onHit`, `onBlock`, wholly Blocked, HP at or below half, "if you Blocked this round") | × 0.6 to 0.8 of the effect |
| Drawback: one zone only | −0.5 |
| Drawback: only when behind on HP, or only once per game | −0.3 to −0.5 |

### 3.2 Closed lists (use only these)

- **Triggers (`when`):** `onPlay`, `onHit`, `onBlock` (the guard's strike is wholly Blocked), `afterStrike` (hit or
  blocked), `reaction`, `startOfYell`.
- **Conditions (`if`):** zone of this Attack; you or the target has a status; HP at or below a number or half; hand
  size at least or at most n; your Belt is at least a colour; you have Equipment of a kind; it is your first Attack
  this turn; you Blocked this round. **Nothing older than this turn, nothing hidden.**
- **Effects (`do`):** `draw`, `discard`, `gainFocus`, `heal`, `applyStatus`, `removeStatus`, `changeZone` (as you
  declare), `gainSpeed`, `flow`, `chooseOne` (a choice made **as you play it**).
- **Targets:** `self`, `opponent`, `attacker`, `defender`.
- **Durations:** `thisStrike`, `thisTurn`, `thisRound`, `untilYourNextTurn`.
- **Limits:** `oncePerTurn`, `oncePerRound`, `oncePerGame`. Anything renewable (draw, Focus, heal) needs one.
- **Statuses (these ten):** Ink Blot, Scorch, Laminate, Stapled, Denied, Paper Cut, Wet Floor,
  Barrier, Rush Order, Crumpled.
- If an idea really needs something not on these lists, don't use it silently. Add a line `"needs": "<new piece>:
  <one-line definition>"` and give a fallback rider that uses only the lists.

### 3.3 Things to avoid (each one blocks a move for days)

1. **Choices in the middle of a strike.** "Choose its zone after Reactions are declared" can't wait for a player. Put
   choices on play.
2. **Memory beyond this turn** ("the last Attack that Hit you").
3. **Replacement effects** ("if you would take damage, instead...") and **rule changes** ("this can't be answered by
   a Reaction", "this counts as a Defense card for Reversal"). If one is essential, flag it under `needs`.
4. **Copying** another card's numbers or text.
5. **Naming any card** in a move.
6. **Effects only a person can value.** The bots must be able to judge it.
7. **Riders that only work with one card in the game.** Riders should pay off the fighter's **printed ability** or
   **stat shape**, never a specific card.

### 3.4 Real martial arts, written with respect

- **Every move is a real technique** from a real art: karate, taekwondo, boxing, kickboxing, Muay Thai, judo,
  jujutsu, aikido, wing chun, hung gar, kung fu (various), capoeira, savate, silat, kalaripayattu, sambo, wrestling,
  Krav Maga, kendo or iaidō (only as empty-hand adaptations), and so on. Fill in `technique.native` (romanised, with
  correct macrons or diacritics where the art uses them), `technique.english`, `technique.art` and a one-sentence
  `realDescription` a practitioner would agree with.
- **The fighter's move `name`** is the joke ("Snack-Table Parry"). **The technique** is real and correct ("*nagashi-uke*,
  sweeping parry, karate").
- **No two fighters share the same technique** across the whole roster (school moves excepted). Spread across arts.
  At most about a third of all moves should be karate.
- **Supers should look like finishers:** spinning or jumping kicks, uppercuts, elbows and knees, throws and sweeps
  (a throw is fine: write it as an Attack whose rider fits), combination finishers.
- **Guards should look like defence:** parries, high guards, shell or peek-a-boo guards, cross-arm blocks, slips,
  rolls, evasive footwork, catches and checks.
- **No real people, schools, brands, trademarked move names, or video-game special-move names.** "Hadouken",
  "Shoryuken", "Falcon Punch", "Rasengan" and the like are out.
- **No mockery of a culture or art.** The humour is in the office, never in the technique. Don't use fake-language
  names or "foreign-sounding" gibberish.
- **No real-world instructions** beyond the one-line description. This is card text, not a training manual.

### 3.5 Paper-Fu voice

- **Office comedy martial arts.** Cheerful on the surface. Jokes **punch up** at contracts, insurers, landlords and
  sponsors, never at a fighter for who they are.
- **Junior-safe always.** No profanity or oaths (not even "damn", "hell" or "bloody"). **Karatesaurus is a child in a
  costume:** never gender them, and keep their moves, lines and K.O. caption playful and gentle. No injury words for
  their Super ("bonk", "boop" and "stomp" are fine).
- **Short.** Flavour text is one line. Callouts are 2 to 5 words. Voice lines are one breath.
- **Colour:** never suggest green for a Super (green on the mat means guard and safety). Green is fine for a Guard.
- Stay consistent with each fighter's Personnel File voice (`speechPattern`, sayings). Read one fighter's file at a
  time: `app/data/living-dojo/fighters/DDB-CHR-CORE-<###>.json` (biography, profile, sayings) and
  `app/data/living-dojo/voices/DDB-CHR-CORE-<###>.json` (voice lines), where `<###>` is the fighter's number in the §6
  table. Do not open `content/living-dojo/source/personnel-v7/roster.json`: at 5.4 MB it is too large to read.

### 3.6 Words already taken (don't use them as move names or new rules terms)

Belt, Belt Exam, Black Belt, Stripes, Training Stripes, Exam, Seal, Gold Seal, Stamp, Star, Gold Star, Commendation,
Diploma, Grade, Grading, Seniority, Specialty, Drill, Overtime, Timesheet, Momentum, Flow, Tempo, Reversal, Breakthrough,
Combo, Learned Combo, Cover Up (a starter card), Focus, Guard (as a name on its own), Yell, Ascend, Initiate, Hide.

Added Dec 12 (feature names in the game or being built): Petty Cash, Standing Orders, Pay Grade, Quota, Perk, Desk
Item, Receipt, Lost Property, Lost & Found, Contract of the Day, Memo of the Day, Temp contract, Hiring Round, Escalate
to HR, Office Pool, Department Rivalry, Former Employees, Infirmary, Highlight Binder, Initiative.

**Naming note for the owner:** this brief's fighter career rank is the **Grade** (I to VIII, earned by **Grading**).
The Corporate Ladder is getting **Pay Grades** (difficulty layers). The two are different things with similar names.
Keep "Grade" here unless the owner renames one of them; if you have a better name for either, suggest it.

---

## 4. Our recommendation, and the alternatives

**Recommended shape of a pair:** the **Guard pays off how the fighter defends** and the **Super pays off how they
attack**, and at least one of the two **nods to the printed ability**. That's the strongest identity: two fighters at
the same Grade then play differently.

Illustrations (not final; shown only to set the size; rewrite freely):

| Fighter | Guard | Super |
|---|---|---|
| Auntie Parry (her ability: after her Defense Blocks, her Reversal gets +1) | **Snack-Table Parry** (*nagashi-uke*, sweeping parry, karate): Full Guard. If wholly Blocked, draw 1 then discard 1 (0.5 × 0.7 = 0.35). | **Second Helping** (*gyaku-zuki*, reverse punch, karate): Super. If you Blocked this round, it gains Flow (0.5 × 0.7 = 0.35). |
| Gramma Uppercut | **Purse Wall** (*jōdan age-uke*, rising block): Full Guard, High only. If wholly Blocked, draw 1 (1 × 0.7 = 0.7; High only −0.5 → net 0.2). | **Thirty-Year Uppercut** (boxing uppercut): Super, High only. On Hit, apply 1 Crumpled (0.7 − 0.5 = 0.2). |
| Disco Dojo Dan (Speed-heavy, Tempo) | **Hustle Slip** (boxing slip): Full Guard. If wholly Blocked, +1 Speed until end of round (0.5 × 0.7 = 0.35). | **Mirror-Ball Spin** (*ushiro mawashi geri*, spinning back kick): Super, Any zone as you declare it, once per game (0.5 − 0.3 = 0.2). |

**Alternatives we considered (and why not):**

- **Riders that add damage or Guard.** Easier to write, but they're a straight upgrade. They'd measure over the limit
  and force enemy scaling.
- **A drawback-free "big" rider on the Super only.** It makes the Super the only Grade anyone cares about. Both moves
  should be interesting.
- **Different Momentum costs per fighter.** That changes the shared meter math and the Combo balance. Keep 50 and 100.

**What happens if a move measures too strong:** we trim the rider in this order: add or tighten a condition, then
add a limit, then shrink the effect. If you'd rather trim something else first, say so in `decision`.

---

## 5. Files and sizes

- No art files are requested in this brief. `pose` maps to existing pose libraries. The K.O. Comic panel art for
  Supers is a later art request.
- Deliver text only, one JSON block per fighter (or per school in wave 0), in a single reply per wave.

---

## 6. The roster (stats and printed abilities: do not change them)

All 41 fighters have 25 HP, and their ATK + DEF + Speed totals 9. The `#` column is the catalog number: fighter 9
is `DDB-CHR-CORE-009`. The school is our suggestion from the stat shape.
You may argue for a different school in `why` (for example, "Auntie Parry is Iron Shell, not All-Round"). The school
decides which school move a fighter uses until their own move is written.

| # | Fighter | HP/ATK/DEF/SPD | Suggested school | Printed ability (do not change) |
|---|---|---|---|---|
| 1 | Auntie Parry | 25/2/4/3 | Iron Shell | Once per round, after a Defense you played Blocks, your Reversal against that attacker this round gets +1 Attack Power. |
| 2 | Baron von Backflip | 25/2/3/4 | Footwork | White — Formal Reversal of Gravity: Once per round, after your Speed changes, your next Attack this turn may be declared as Any zone. Green — Encore Landing: The first time each turn an Attack changed this way Hits, gain 1 Focus. |
| 3 | Blurred Monk | 25/2/4/3 | Iron Shell | White — Out of Focus: Once per round, after an opponent declares an Attack targeting you, you may lose 1 Speed until end of round. That Attack gets −1 Attack Power. Green — Smudged Counterform: The first time each round an Attack reduced this way is Blocked, draw 1 card, then discard 1 card. |
| 4 | Boo-Fu | 25/3/3/3 | All-Round | White — Unlicensed Haunting: Once per round, after you discard a card outside Hide, your next Attack this turn gets +1 Attack Power. Green — Possession Is Nine-Tenths: The first time each turn that Attack Hits, you may put one card you discarded this turn on the bottom of your deck. |
| 5 | Coach Karen | 25/3/3/3 | All-Round | White — Let Me See the Referee: Once per round, after an opponent modifies one of your cards, draw 1 card, then discard 1 card. Green — Corrective Action Plan: After using Let Me See the Referee, your next card of that type this round gets +1 Attack Power or +1 Guard, as appropriate. |
| 6 | Coupon Carl, Black Belt in Fine Print | 25/2/3/4 | Footwork | Once per round during Ascend, one Market card costing 5 or more Focus costs you 1 less Focus, to a minimum cost of 4. |
| 7 | Crash Test Dummy | 25/2/4/3 | Iron Shell | White — Impact Rated: Once per round, when you would take 4 or more damage from one Attack, reduce that damage by 1. Green — Useful Data: After reducing damage this way, gain 1 Focus during your next Initiate. |
| 8 | Custodian Kwon | 25/3/3/3 | All-Round | Once during your turn each round, when an effect makes you discard a Junk card, you may destroy that card instead. |
| 9 | Disco Dojo Dan | 25/3/2/4 | Footwork | White — Stay on the Beat: The first time each turn you play cards in two different zones, gain +1 Speed until end of round. Green — Mirror-Ball Momentum: If you have Tempo after gaining Speed this way, your next Attack this turn gains Flow. |
| 10 | Doodle Bopper | 25/3/3/3 | All-Round | White — Redraw the Target: Once per round, after you declare an Attack, you may change its zone before an opponent plays a Defense. Green — Margin Correction: After you change an Attack's zone this way, it gets +1 Attack Power. |
| 11 | El Pollo Rojo | 25/2/3/4 | Footwork | If an opponent has more XP than you, the first time an Attack you make Hits them each turn, deal 1 additional damage. |
| 12 | Flaming Monk Dude Broski | 25/4/2/3 | Hard Style | White — Open-Flame Exemption: Your first Attack each turn gets +1 Attack Power if you used a Consumable this turn. Green — Restraining Order: Warm: The first time each turn that Attack Hits, the target's next Attack this round gets −1 Attack Power. |
| 13 | Glitterpunch | 25/3/2/4 | Footwork | White — Visible From Orbit: Your first High Attack each turn may be declared as Mid instead. Green — Evidence Everywhere: The first time each turn an Attack changed this way Hits, draw 1 card, then discard 1 card. |
| 14 | Gramma Uppercut | 25/4/3/2 | Hard Style | Once per game when you are attacked, ignore all temporary Attack bonuses for that strike. |
| 15 | Honorable Trash Panda | 25/2/4/3 | Iron Shell | White — Dumpster Discipline: Once during your turn each round, when you discard a Junk card, you may destroy it instead. Green — Found Value: The first time each round you destroy Junk this way, draw 1 card, then discard 1 card. |
| 16 | Ink Fist | 25/3/3/3 | All-Round | White — Fresh Annotation: Once per round, after you play a card with no printed numeric effect in its rules text, your next Attack this turn gets +1 Attack Power. Green — Permanent Record: The first time each turn that Attack Hits, gain 1 Focus. |
| 17 | Janitor Joe | 25/3/3/3 | All-Round | White — Mop the Discard: Once per round during your turn, put one Junk card from your discard pile on the bottom of your deck. If you do, draw 1 card, then discard 1 card. Green — Wet-Floor Follow-Up: After using Mop the Discard, your next Low Attack this turn gets +1 Attack Power. |
| 18 | Karatesaurus | 25/4/2/3 | Hard Style | White — Cretaceous Commitment: Your first Kick each turn gets +1 Attack Power if it is declared in a different zone than your previous Attack. Green — Extinction Event: Once per round, after that Kick Hits, gain +1 Speed until the next Honor Phase. |
| 19 | Knuckleton the Brawler | 25/4/2/3 | Hard Style | You cannot Equip Weapons. Your first unarmed Attack each turn gets +1 Attack Power. |
| 20 | Late Bell Lee | 25/3/3/3 | All-Round | Once per round, after your Speed changes, draw 1 card, then discard 1 card. |
| 21 | Librarian Lin | 25/3/3/3 | All-Round | Once per round when you reveal a Combo during Ascend, reveal one additional Combo. Choose one to attempt to learn; return the other face down to the bottom of the Combo Deck. |
| 22 | Margo Two-Forms | 25/3/3/3 | All-Round | The first time you play a Kata each turn, choose High, Mid, or Low. Until your next Initiate, your next Defense may defend that zone in addition to its printed zones. |
| 23 | Master Bento Blitz | 25/3/2/4 | Footwork | At Initiate, if you have a Consumable in hand, you may reveal it to draw 1 card, then discard 1 card. |
| 24 | Master Mimen | 25/2/4/3 | Iron Shell | White — Invisible Equipment: At Initiate, if you have no Weapon equipped, choose one: your first Attack this turn gets +1 Attack Power; or your first Defense this round gets +1 Guard. Green — Silent Demonstration: The first time each round the chosen card Hits or Blocks, draw 1 card, then discard 1 card. |
| 25 | Miss Direction | 25/3/3/3 | All-Round | White — Look Over There: Once per round, after you declare an Attack, you may discard 1 card to change its zone before a Defense is played. Green — Misdirection Surcharge: If the changed Attack Hits, gain 1 Focus. |
| 26 | Mr. Clip | 25/2/4/3 | Iron Shell | Once per round, after you Equip a permanent Item from your hand, your next Defense this round gets +1 Guard. If that Defense Blocks, draw 1 card, then discard 1 card. |
| 27 | Paper Crane | 25/2/3/4 | Footwork | White — Folded Footwork: The first time each turn you play a Kata, gain +1 Speed until end of round. Green — One Thousand Forms: Once per round, after you play your second Kata in a turn, draw 1 card, then discard 1 card and gain 1 Focus. |
| 28 | Punchline Pete | 25/3/3/3 | All-Round | White — Setup: Your first Attack each turn gets +1 Attack Power if you played a Kata earlier that turn. Green — Payoff: The first time each turn that Attack Hits, choose one: draw 1 card, then discard 1 card; or gain 1 Focus. |
| 29 | Ronin Reroll | 25/3/3/3 | All-Round | Once per game, after a Market card or Location is revealed, discard it and reveal a replacement from the same deck. |
| 30 | Sensei Ducktape | 25/2/4/3 | Iron Shell | Once per round during Initiate, you may equip one permanent Item or Gear card from your discard pile. Discard it at end of turn. |
| 31 | Sentry Bobby | 25/2/4/3 | Iron Shell | White — Built to Take Notes: The first time each round you are Hit, reduce that damage by 1. Green — Return-to-Sender Spring: After that Hit resolves, your next Attack against that attacker this round gets +1 Attack Power. |
| 32 | Sir Kixalot | 25/3/2/4 | Footwork | Once per turn, after you play your second Kick, your next Kick gains Flow. |
| 33 | Some guy named Steve | 25/4/2/3 | Hard Style | If you dealt no combat damage on your previous turn, draw 1 card then discard 1 card at your next Initiate. |
| 34 | The Belt Collector | 25/3/3/3 | All-Round | White — Credential Wall: The first time each round you complete a requirement of your active Belt Exam, gain +1 Speed until end of round. Green — Continuing Education: When you promote, draw 2 cards, then discard 1 card. |
| 35 | The Nerfhammer | 25/4/3/2 | Hard Style | White — Corrective Adjustment: Once per round, when an opponent's card gets +2 or more Attack Power from modifiers, reduce that bonus by 1. Green — Patch Notes Applied: After reducing a bonus this way, your next Attack against that fighter this round gets +1 Attack Power. |
| 36 | The Rebooter | 25/3/3/3 | All-Round | White — Turn It Off and On: Once per round during your turn, you may exhaust one Equipment you control, then immediately ready it. Its printed effect cannot be used again this turn. Green — Clean Restart: After using Turn It Off and On, draw 1 card, then discard 1 card. |
| 37 | Three Squirrels in One Gi | 25/3/2/4 | Footwork | Once per turn, after you play or equip your third different card type that turn, draw 1 card, then discard 1 card. |
| 38 | Tia Three Gates | 25/2/3/4 | Footwork | Once per turn, after you play an Attack, your next Attack that turn may be declared as a different zone instead of its printed zone. |
| 39 | Venue Val | 25/3/3/3 | All-Round | Once per round after a Scene Change, draw 1 card, then discard 1 card. |
| 40 | Wavey Davey | 25/2/4/3 | Iron Shell | If you were Hit by an Attack since your last turn, your first Attack this turn gets +1 Attack Power. |
| 41 | Whirlwind Wynn | 25/3/2/4 | Footwork | Your first Spin Attack each round may be declared as Any zone. |

The four examiners (the Dummy, Alice, Bob and the Formless) join last, once their fighter cards from request #5 come
back and are approved. Write their moves as teachers demonstrating, not villains.

**Fighter-specific cautions:**

- **Karatesaurus** is a child: gentle, playful, junior-safe, never gendered (section 3.5).
- **Gramma Uppercut**'s ability works once per game (ignore temporary Attack bonuses). A rider that stacks with it is
  welcome, but keep it once per game or conditional.
- **Knuckleton the Brawler** can't Equip Weapons. Keep both moves empty-handed.
- **Librarian Lin** and **Ronin Reroll** refer to older rules (the Combo Deck, a reveal). Pay off their personality,
  not those rules. Lin's printed ability does nothing today and may be rewritten under request #1 (item 4).
- **Disco Dojo Dan** (wave 1) may get a new Green ability under request #8 (Speed and Tempo). Do Dan's #8 change
  first, or note that his rider was written against the current text.
- **Sentry Bobby** is an armless punching bag. His Super can't be a punch: think body checks, headbutts or a spring
  return.
- **Bob is not Sentry Bobby, and the Dummy is not the Crash Test Dummy.** A joke about the mix-up is welcome; a shared
  move is not.

---

## 7. Checklist before you send a wave

- [ ] Each fighter has exactly one Guard (50, Reaction) and one Super (100, Yell), both on the Standard Issue base
- [ ] Exactly one rider each, from the closed lists, net ≤ 0.4 Focus, with the arithmetic in `decision`
- [ ] No added Power or Guard, no refunds, no mid-strike choices, no card names, no memory beyond this turn
- [ ] Real technique, correctly named, with art and a one-line description; no technique repeated across fighters
- [ ] `rulesText` matches `rider`; `weakness`, `ruling` and `example` filled in
- [ ] Callout 2-5 words; lines junior-safe; Karatesaurus gentle and ungendered
- [ ] Any new rules piece flagged under `needs`, with a fallback rider
