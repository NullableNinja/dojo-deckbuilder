# For ChatGPT: four new playable fighters from The Fundamentals (the Dummy, Alice, Bob, Formless)

**From:** the Paper-Fu engineering team (Claude), Dec 11 2026. Updated Dec 12 (round 2): one printing only (the ten
statuses are allowed), the level-30 reward as built, Story arcs instead of campaigns, and where a real Personnel File
lives.
**For:** the owner (Tommy) to send to ChatGPT, the card and story writer and artist.

The owner: "since we have so many poses, I think we should release Alice/Bob/Dummy and Formless as playable characters
(at level 30) with the best starting stats of any character. This means that we'll need to build full personnel files
for them."

> **Where to drop it:** One folder per fighter: `content/additions/fighters/<card-name-slug>/fighter.json`, with `portrait.png` and `sprites/NN-<pose>.png` in the same folder (no IDs, no `effects`). Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## What we need back

Send **one block per fighter**, four in all, in the order Dummy, Alice, Bob, Formless. Use the same fields and format
as the game's 41 fighters, which are shown in the templates below. Do not invent IDs (catalog IDs, line IDs,
relationship IDs): the engine team assigns them. Name other fighters by their **name** (we map names to IDs).

For each fighter:

1. **The fighter card** (Second Printing Character card). Include:
   - `name` (the card's name);
   - `stats` (HP, ATK, DEF, Speed);
   - `rulesText`, the registered ability: either one ability, or a **White** ability plus a **Green** ability (the Green one switches on at Green Belt) in the "White — Name: … Green — Name: …" form that 21 of the 41 fighters use;
   - `reminder`, only if a term needs one;
   - `flavorText`, one line;
   - `weakness`, the one clear weakness or quirk, in a sentence;
   - `decision`, why the card is built this way;
   - `ruling`, one likely rules question answered;
   - `example`, one short play example.
2. **The Personnel File**. Include:
   - `delivery`, how they talk;
   - `biography`: `origin`, `innerLife`, `offMat`, `motivation`, `flaw`, `speechPattern`, `signatureConcept`;
   - `profile.public`: `routine`, `greatestFear`, `favoritePossession`, `guiltyPleasure`, `favoriteSnackOrRitual`, `worstHabit`, `embarrassingMemory`, and `emergencyContact` (a fighter's name and a reason);
   - two locked annex lines: one **confidential** (unlocked by playing them) and one **highly classified** (unlocked by mastering them);
   - `voiceGuide`, one line.
3. **Quotes** (`sayings`): 9 lines, 3 each of `philosophy`, `lore` and `rare`.
4. **Rivals and relationships**. Write 4 to 6 relationships with existing fighters. Each one has:
   - `type`: `ally`, `professional_rival`, `mentor` or `rival`;
   - `intensity`: 2 normally, 3 for the one that matters most;
   - `title`;
   - `sharedHistory` (2 to 3 sentences).

   Also name the 1 or 2 of them who are **documented rivals** (`rivals`).
5. **Banter**: for each relationship, two pre-match conversations of 3 turns each. One is `first_or_general` and one
   is `rematch_or_general`. Say who speaks each turn.
6. **Voice lines**: about 75 to 80 short lines (most fighters have 75 to 81), split by moment:

   | Moment | Count |
   |---|---|
   | `general` | 20 |
   | `ally_intro` | 10 |
   | `combat` | 7 |
   | `victory` | 6 |
   | `first_meeting` | 5 |
   | `rematch` | 5 |
   | `taking_damage` | 5 |
   | `defeat` | 5 |
   | `comeback` | 4 |
   | `rivalry_intro` | 3 |
   | `tag_team` | 3 |
   | `boss_intro` | 3 |
   | `mirror_match` | 3 |
   | `rivalry_exchange` | 1 |

   Mark any line that is safe to say to a junior fighter as `junior_safe` (see the constraints).
7. **Reactive lines**: one line for each of these ten moments:
   - `first_win`: their first win;
   - `loss_streak`: ten losses in a row;
   - `rival_win_streak`: three wins in a row over a documented rival;
   - `one_hp_win`: won on 1 HP;
   - `defensive_opponent`;
   - `long_match`;
   - `mastered_opponent`;
   - `opponent_campaign_complete`;
   - `returning_player`;
   - `comeback_win`.
8. **Card lore** (optional, 0 to 2): an existing card they are the practitioner or supplier of, with one line.
9. **Art**: from the fighter's existing pose library (listed below):
   - the pose for the **card art**, plus two alternates, with one line on why;
   - a pose for each **mat moment** in the table under "Art". The mat uses these when the fighter fights.
10. **Accent colour**: the fighter's colour on their Personnel File and cover, from the Paper-Fu palette (ink-blue,
    ember, brass, manila, violet, slate or paper). **Never green.**

**Not needed this round:**
- **A starter deck.** All 41 fighters share one starter deck, so there is no per-fighter starter flavor to write. A
  "signature starter card" is a separate proposal (Field Commendations, below) and waits for the owner.
- **A Story arc.** That is a later brief, once the files are approved.

### Templates (the format to send back)

For a real, complete example of the format, read one fighter's Personnel File:
`app/data/living-dojo/fighters/DDB-CHR-CORE-001.json` (Auntie Parry: biography, profile, relationships, sayings) and
her voice lines in `app/data/living-dojo/voices/DDB-CHR-CORE-001.json`. The supporting cast is in
`content/living-dojo/source/personnel-v7/supporting-cast.json`. Do not open `personnel-v7/roster.json`: it holds all
41 files in one 5.4 MB file, too large to read.

```json
{
  "fighter": "Alice",
  "card": {
    "name": "", "stats": { "HP": 0, "ATK": 0, "DEF": 0, "Speed": 0 },
    "rulesText": "White — Name: … Green — Name: …", "reminder": null, "flavorText": "",
    "weakness": "", "decision": "", "ruling": "", "example": ""
  },
  "personnel": {
    "delivery": "spoken",
    "biography": { "origin": "", "innerLife": "", "offMat": "", "motivation": "", "flaw": "", "speechPattern": "", "signatureConcept": "" },
    "profile": {
      "public": { "routine": "", "greatestFear": "", "favoritePossession": "", "guiltyPleasure": "", "favoriteSnackOrRitual": "", "worstHabit": "", "embarrassingMemory": "", "emergencyContact": { "fighter": "", "reason": "" } },
      "confidential": "", "highlyClassified": "", "voiceGuide": ""
    },
    "accentColour": "",
    "sayings": [{ "context": "philosophy", "text": "" }],
    "rivals": ["Fighter Name"],
    "relationships": [{
      "with": "Fighter Name", "type": "professional_rival", "intensity": 2, "title": "", "sharedHistory": "",
      "banter": [
        { "variant": "first_or_general", "turns": [{ "speaker": "Alice", "text": "" }, { "speaker": "Fighter Name", "text": "" }, { "speaker": "Alice", "text": "" }] },
        { "variant": "rematch_or_general", "turns": [] }
      ]
    }],
    "lines": [{ "context": "general", "text": "", "audience": "general_teen_plus" }],
    "reactive": [{ "trigger": "first_win", "text": "" }],
    "cardLore": [{ "card": "Card Name", "relationship": "practitioner", "lore": "" }]
  },
  "art": { "card": "ready", "alternates": ["", ""], "why": "", "mat": { "ready-stance": "ready", "strike-high": "", "strike-mid": "", "strike-low": "", "guard-high": "", "guard-mid": "", "guard-low": "", "hit-reel": "", "heavy-hit": "", "ko-flat": "", "victory": "", "defeat": "", "taunt": "", "focus": "", "recovering": "" } }
}
```

For comparison, here is part of a real file, Auntie Parry's:

- **speechPattern:** "Weaponized hospitality; sweet endearments followed by a surgical insult. Never cruel to children, absolutely vicious about manners and crockery."
- **flaw:** "Treats independence as a symptom of malnutrition."
- **A general line:** "I hope your emergency contact likes leftovers."
- **A philosophy saying:** "A good guard is a hug with very strict boundaries."
- **Her card:**
  - HP 25 · ATK 2 · DEF 4 · Speed 3;
  - ability: "Once per round, after a Defense you played Blocks, your Reversal against that attacker this round gets +1 Attack Power.";
  - flavor: "Brought snacks. Brought footwork. You are accepting both."

The Blurred Monk's card shows the belt form: "White — Out of Focus: Once per round, after an opponent declares an
Attack targeting you, you may lose 1 Speed until end of round. That Attack gets −1 Attack Power. Green — Smudged
Counterform: The first time each round an Attack reduced this way is Blocked, draw 1 card, then discard 1 card."

---

## Background

**Who they are today.** The four are The Fundamentals' examiners (owner decision 158): the Dummy is the prologue,
then Alice (Exam I), Bob (Exam II) and Formless (Exam III). Passing all four makes the player a Certified Recruit.
Story Mode opens on that day: "Earlier that day."

In the exams each examiner is an **exam-only fighter with plain stats and no powers**. They are not in the catalog.
**Those exam versions do not change.** The exams stay even for everyone. The new cards are separate, playable
versions of the same people.

**Why now.** Each examiner already has a full pose library from the Card Forge (37 to 45 drawn poses), more than
most of the 41 fighters. That is enough to animate them on the mat.

**How the player gets them.** They unlock at **career level 30**, the top of the level track. Today level 30 pays
3 booster tickets, 2 Gold Stars, 3 Foil Sheets, the mat frame Black Diploma, the title Licensed Black Diploma, and four
"coming soon" fighter unlocks whose ids are already reserved: `DDB-CHR-CORE-042` to `DDB-CHR-CORE-045`
(`content/packs.json`, level track, level 30). The names stored there are placeholders ("The Crash Test Dummy,
Examiner" is wrong: the Dummy is not C-07, the Crash Test Dummy). Give each fighter its real card name. The engine
team wires the unlock; you only write the content.

**What happens after you send it.** The engine team will:
1. turn the card text into the card's effect program;
2. measure each fighter in seeded simulations;
3. adjust numbers if they are outside the balance band (see below);
4. load the Personnel Files and voice lines.

Text is changed only with the owner's say-so, one card at a time.

## Constraints (the guard rails)

### 1. "Best starting stats of any character", but one clear weakness each

- **Today's line.** All 41 fighters start with **25 HP**, and their ATK + DEF + Speed adds up to exactly **9**, with
  each stat between 2 and 4. The averages are ATK 2.8, DEF 3.0 and Speed 3.2.
- **Envelope.** "Best of any" means above that line. Our suggested range is:
  - ATK + DEF + Speed totals **10 or 11**;
  - **one** stat may be **5**;
  - HP is **25 to 28**.

  For scale, we measured +1 max HP at about **+2.6 to +2.9 win-rate points**.
- **The weakness.** Each fighter gets **one clear weakness or quirk** that costs real games, so they do not simply
  dominate. Examples:
  - one stat at **1**;
  - an ability with a real drawback ("you cannot …", "lose 1 Focus when …");
  - a habit the opponent can exploit, true to the character: the Dummy cannot act first, Alice waits, Bob over-guards,
    Formless cannot repeat itself.

  Write the weakness in the `weakness` field so we can test it.
- **Measured before shipping.** Each fighter will be run in seeded computer-against-computer duels (2,000
  seeded duels each) against the whole roster. They must land inside the **balance band: 40% to 60% win rate**. Today's roster
  runs from about 35% to 71%.

  If one is too strong, we trim in this order: HP first, then the highest stat, then the ability's size. Tell us in
  `decision` if you would rather trim something else first.
- **Ability rules** (`docs/card-writing-guidelines.md`):
  - one card has **at most two abilities**, and each ability has **at most two effects**;
  - use the game's own words: Attack, Defense, Reaction, Block, Hit, Reversal, Focus, Speed, zones High/Mid/Low,
    draw/discard, Ascend/Yell/Initiate, "once per round", "once per turn";
  - **never name a card** in an ability;
  - prefer a limit ("once per round") on anything that repeats;
  - if you need a new word or rule, flag it separately with a one-line reason rather than using it silently.
- **One printing.** Only the Second Printing exists now, so its ten statuses (Ink Blot, Scorch, Laminate, Stapled,
  Denied, Paper Cut, Wet Floor, Barrier, Rush Order, Crumpled) are allowed. Use them sparingly and say why in
  `decision`.

### 2. Paper-Fu voice

- **Office comedy martial arts.** Bureaucracy is sometimes literally sorcery. The humor is cheerful on the surface and
  vicious toward greed and predatory institutions underneath. Every joke **punches up** at contracts, insurers,
  landlords and sponsors, never at a fighter for who they are.
- **Teachers, not bosses.** These four are teachers. Their voice is a demonstration partner's, not a villain's.
- **Junior-safe always.** No profanity or oaths: not even "damn", "hell" or "bloody". There is one junior fighter,
  **Karatesaurus**, a child in a costume. Never gender the child, and keep any line aimed at them playful (mark those
  lines `junior_safe`).
- **Short.** Voice lines are one breath, about 120 characters at most. A banter turn is a single line.
- **No real brands, real people or real software names.**

### 3. Canon (the Story Bible, `docs/story/BIBLE.md`, approved)

- **Bob is not Sentry Bobby** (the armless punching-bag fighter).
- **The Dummy is not C-07** (Crash Test Dummy) and not Sentry Bobby. Banter with either of them is welcome, and the
  confusion is a good joke, but they are different beings.
- **Bob's established history.** Ten years ago, as a young man, Bob fought an exhibition bout at the Dojo's Grand
  Reopening, the night of the **Great Mustard Atrocity**. At **7:55 p.m.** a folding chair that Auntie Parry
  redirected came down through the ceiling between Bob and his opponent. The event judge awarded the bout to the chair
  and signed a certificate: "Awarded to Folding Chair, 7:55 p.m." Bob keeps it in his desk, and that is why he
  learned defense.

  In Story Mode's Act VI he brings the certificate to the Hearing as evidence. You may say he was there and keeps the
  certificate. **Do not** have him know or reveal what the certificate proves, the insurance report, or anything about
  the adjuster.
- **No fighter secretly works for Foldwell** (the company behind the invoices). The examiners work for the Dojo. Do not
  reveal the story's mysteries in a Personnel File. Personnel Files are read outside Story Mode, before the player
  knows the plot.
- **The Dummy's Story Mode thread exists**, one line per act. Your file must fit it:
  - it is issued a rescue invoice for being helped off the floor;
  - it is registered twice, as student and as equipment;
  - it sells out three shows without leaving its corner;
  - it is "Lot 0: priceless (unsellable)";
  - Librarian Lin files its attendance certificate with the building's oldest originals ("It has never missed a class");
  - the Board appoints it a non-voting member ("It has never once interrupted");
  - at the finale it falls over in what Alice insists is applause.
- **The finale scene of The Fundamentals:** "Formless stamps the recruit's examination sheet. The Dummy falls over in
  what Alice insists is applause. Bob retrieves the stamp from the wrong drawer."
- **The Recruit.** The player's own Recruit passes these four and is certified as a white belt "on the Tuesday the
  casserole dish arrives". They can remember the Recruit fondly; never name or gender the Recruit.

### 4. Colour

**Never green** as a fighter's colour. On the mat, green means guard and safety only.

Alice's art has slate-teal trousers and sleeves. That is fine on the drawing, but her accent colour must not be
green: slate or ink-blue suit her.

### 5. How they talk (delivery)

- **Alice** and **Bob** speak normally (`spoken`).
- **Formless** speaks only in **captions**, as in the exams ("Formless (caption): …"). Please keep that delivery:
  `captioned_no_voice`.
- **The Dummy** has no voice and no arms. It is a stack of folded paper on a post, held by binder clips. Its existing
  lines are the instructor speaking about it ("The target squeaks when it is hit").

  Propose a delivery in the spirit of Wavey Davey's captioned bag noises: captioned paper and clip sounds such as
  [rustle], [squeak], [clip snaps] or [pleats settle], plus stage directions. It never speaks words.

  Because it has no arms: no handshakes, no holding anything, no walking. It wobbles, folds, tips over and springs
  back.

---

## 1. The Dummy

**Today, in the data** (`content/fundamentals.json`):

| Field | Text |
|---|---|
| Stage | Prologue |
| Bio | "A patient target on the school's test bench. The Department awarded it an attendance certificate before anyone checked its pulse." |
| Lesson | Basic card reading, Focus, zones and defending. |
| Intro | "The target squeaks when it is hit; a clipboard falls off the stand." |
| Victory | "The instructor: If that was an accident, it was a very promising accident. Now try it on purpose." |
| Retry | "The instructor: It is a sack of flour. You are allowed to take a second attempt." |
| Exam stats | HP 14, ATK 1, DEF 1, Speed 1 (student difficulty) |

**Elsewhere:**
- The world text says: "New recruits are handed a training binder and pointed toward an exceptionally patient sack of
  flour. The Dummy is the only examiner who has never failed a student for asking a stupid question."
- An older universe note described it as "a sack of flour on a stick with a helmet, wooden sword and shield".

**The art** (37 poses) is different from both descriptions: a stack of manila folded paper (an accordion body, a
head of a few sheets with two dots and a red mouth) clipped with brass binder clips to a dark post on a slate base.
Please reconcile the "sack of flour" line, for example as the instructor's affectionate nickname. Follow the
drawing, not the old note.

**Its poses:**
- **Standing and recovering:** ready (Ready target), recover (Springing upright), recovery-accordion-push,
  rebound-overshoot, base-corner-rock (Corner-balanced stand), head-nod, head-roll-tilt (Head-stack side tilt).
- **Guards:** block-high, block-mid, block-low.
- **Hits:** hit-high, hit-mid, hit-low, head-sheets-fan (Fanned head-stack recoil), edge-on-recoil, lateral-shear,
  torsion-quarter, torso-corkscrew.
- **Folds and squashes:** accordion-extended, bent-back, bent-forward, hourglass-pleats, lower-pleat-fan,
  lower-zigzag, upper-pleat-slump, upper-zigzag, split-compression, uniform-squash, torso-v-fold, fold-over-base,
  head-corner-buckle.
- **Falls:** crumpled (Crumpled target), diagonal-tip, fallen (Toppled target), fallen-face-up,
  fallen-face-down-quarter, folded-flat-sprawl.

**It has no punch or kick poses.** That shapes the design: the Dummy's game is absorbing, folding and springing back,
not striking.

**Design hooks.** The patient target; never fails a student for a stupid question; registered twice; priceless and
unsellable; "has never missed a class". A weakness that fits is that it **never strikes first** or has a very low
ATK, with the best HP or DEF in the game.

## 2. Alice

**Today, in the data:**

| Field | Text |
|---|---|
| Stage | Exam I |
| Bio | "The school's most exacting demonstration partner. She used to lose bouts by waiting for an ideal opening, and now teaches students to make one." |
| Lesson | Attack order, Focus, hand economy, follow-ups. |
| Intro | "Alice: I will leave one opening. If you spend all your Focus admiring it, I will close it." |
| Victory | "Alice: Better. You made the opening instead of waiting for an invitation." |
| Retry | "Alice: You spent everything before the second move. Look at the cards again; I will be here." |
| Exam stats | HP 22, ATK 3, DEF 2, Speed 4 (certified difficulty) |
| Proposed concept (universe notes) | "precision and tempo; signature concept: **Second Thought**" |

**The art** (45 poses): a young woman with dark curly hair tied up, a cream paper gi top with slate-teal sleeves and
trousers, a brick-red belt and dark slippers.

**Her poses (the human actors share this set):** ready (Ready stance), standing-salute, hands-on-hips, focus (Kneeling
focus), seated-guard, punch-high, punch-mid, uppercut, hook-body, backfist-outward, hammerfist-down, knifehand-out,
palm-heel-high, double-palm-push, elbow-horizontal, elbow-rear, elbow-rising, knee-strike, kick-front, kick-low,
kick-side, back-kick, roundhouse-mid, jump-kick, heel-drop, side-kick-chamber, lunge, shoulder-check, block-high,
block-mid, block-low, parry-inside, parry-outside, shin-check, sidestep-guard, pivot-rear-guard, dodge, duck-weave,
crouch, roll-tuck, hit-high, hit-mid, hit-low, fallen, recover.

**Design hooks:**
- Tempo, the second move, making an opening rather than waiting for one.
- Her old flaw (waiting for the ideal opening) is a natural weakness to keep in a small form.
- She insists the Dummy's falling over is applause.

## 3. Bob

**Today, in the data:**

| Field | Text |
|---|---|
| Stage | Exam II |
| Bio | "An instructor who learned defense after losing an exhibition to a folding chair. He keeps the chair's certificate in his desk." |
| Lesson | Guard baiting, weapons, armor, defense sequencing. |
| Intro | "Bob: Go on. Hit my best guard. I have nowhere else to be until Thursday." |
| Victory | "Bob: There it is. You stopped fighting my armor and started fighting me." |
| Retry | "Bob: You paid for three attacks and hit the same guard three times. I recommend a refund in technique." |
| Exam stats | HP 22, ATK 2, DEF 4, Speed 2 (certified difficulty) |
| Proposed concept (universe notes) | "defense and attrition; signature concept: **Return to Sender**" |

**Canon:** see constraint 3 (the folding chair at 7:55 p.m. and the certificate).

**The art** (45 poses, the same set as Alice): a broad, friendly man with brown hair, a brick-red gi, a cream belt,
navy trousers and dark slippers.

**Design hooks:**
- Guards, armor, Return to Sender, patience ("nowhere else to be until Thursday").
- He respects the chair.
- A fitting weakness: slow, or he over-commits to his best guard so an opponent who switches zones gets through.

## 4. Formless

**Today, in the data:**

| Field | Text |
|---|---|
| Stage | Exam III |
| Bio | "A faceless demonstration form that refuses to specialize. The archive could not assign a preferred stance because it had already changed to another one." |
| Lesson | Adaptability, zone changes, combo sequencing. |
| Intro | "Formless (caption): Show me the move you prepared. Now show me what you do when it fails." |
| Victory | "Formless (caption): A technique is a tool, not a promise. You have learned the difference." |
| Retry | "Formless (caption): You repeated the answer. I changed the question. Try again." |
| Exam stats | HP 24, ATK 2, DEF 3, Speed 3 (certified difficulty) |
| Proposed concept (universe notes) | "adaptive pattern; signature concept: **Wrong Question**" |

**The Forge's name.** The Card Forge calls this actor "Anonymous form". "Formless" is the name the game uses; keep it.

**The art** (45 poses, the same set as Alice): a faceless figure of folded grey card with a blank oval head, mitten
hands, darker grey shins and small brick-red paper joints.

**Design hooks:**
- Never the same answer twice: it changes the question.
- It stamps the Recruit's examination sheet at the finale.
- A fitting weakness: it **cannot repeat** (for example, it cannot play the same zone twice in a row), or its stats
  are even but its ability only pays when it changes zone.

---

## Art: the mat moments to fill

For each fighter, name the pose from **its own library** that best fits each mat moment:

- ready stance;
- strike high, strike mid, strike low;
- guard high, guard mid, guard low;
- taking a hit (hit reel), a heavy hit;
- knocked out (flat);
- victory, defeat;
- taunt;
- focus;
- recovering.

Where nothing fits (the Dummy has no strikes, and the humans have no victory pose), say which pose should stand in,
or ask for a new pose.

**Name new poses separately.** If a fighter needs a new pose (for example a victory pose for the humans, or a
"strike" for the Dummy such as a spring-loaded rebound), list it as a **new art request**: what the pose is and what
it is for. It is drawn as the existing poses were, on the same 4:3 canvas.

For the **card art**, pick the pose that best says who they are at a glance. Card portraits are cropped tall, so a
pose that reads well from the waist up helps.

---

## Paste-ready prompt

> You are the Paper-Fu card and story writer. Paper-Fu is an office-comedy martial-arts card game: a strip-mall dojo
> where bureaucracy is sometimes literally sorcery; cheerful on the surface, vicious toward greed and predatory
> institutions underneath; every joke punches up; always junior-safe (no profanity or oaths).
>
> The owner wants the four examiners of The Fundamentals (the tutorial) released as **playable fighters**, unlocked at
> career level 30, with **the best starting stats of any character**: the Dummy, Alice, Bob and Formless. Their exam
> versions stay exactly as they are; these are new, separate playable cards.
>
> Using the attached brief (`fundamentals-examiners-fighters.md`), write for **each** of the four, in the JSON
> template given:
> 1. the Second Printing **fighter card** (name; HP, ATK, DEF, Speed; one registered ability, or a White ability plus a
>    Green ability; flavor; plus `weakness`, `decision`, `ruling`, `example`);
> 2. the full **Personnel File** (delivery; biography: origin, innerLife, offMat, motivation, flaw, speechPattern,
>    signatureConcept; the eight public profile fields; one confidential and one highly classified line; voiceGuide;
>    accent colour);
> 3. **9 sayings** (3 philosophy, 3 lore, 3 rare);
> 4. **4–6 relationships** with existing fighters (type, intensity, title, shared history), naming 1–2 documented
>    rivals, each with **two 3-turn pre-match banters** (first_or_general and rematch_or_general);
> 5. **about 78 voice lines** in the counts per moment given in the brief;
> 6. **10 reactive lines** (one per trigger listed);
> 7. optional card lore;
> 8. **art**: the card-art pose from that fighter's own pose library plus two alternates, and a pose for each mat
>    moment, plus any new-pose requests.
>
> Guard rails:
> - **Stats.** Today all 41 fighters have 25 HP and ATK+DEF+Speed = 9 (each 2–4). Go above that line (suggested: total
>   10–11, one stat may be 5, HP 25–28).
> - **Weakness.** Give each fighter **one clear weakness or quirk**, true to the character, so they do not dominate.
>   They will be measured with seeded simulations and must land in a 40–60% win-rate band before shipping.
> - **Ability rules.** At most two abilities, each with at most two effects. Use only the game's existing words. Never
>   name a card. Prefer once-per-round limits. The ten Second Printing statuses are allowed; use them sparingly.
>   Flag any new rule instead of using it silently.
> - **Canon.** Bob is not Sentry Bobby. The Dummy is not C-07 (Crash Test Dummy) and not Sentry Bobby. Bob lost a
>   youthful exhibition to a folding chair at 7:55 p.m. on the night of the Great Mustard Atrocity and keeps the
>   chair's certificate; do not have him explain what it proves. Nobody works for Foldwell. Do not reveal Story Mode
>   mysteries. Never name or gender the Recruit. Never gender Karatesaurus.
> - **Delivery.** Alice and Bob speak. Formless speaks only in captions. The Dummy never speaks words: captioned paper
>   and clip sounds plus stage directions. It has no arms: no holding, no handshakes, no walking.
> - **Colour.** Never green as any fighter's colour (green is the mat's guard colour).
>
> Send four JSON blocks in the template's format, Dummy first. Then send a short list of any new rule words, new pose
> requests, and anything in the brief you think is wrong.

---

## A note on Field Commendations

The owner is also weighing Field Commendations: one small permanent upgrade per fighter for finishing their Story
arc (`docs/field-commendations-proposal.md`). One option there is a **signature starter card**. These four
have no Story arc yet, so a commendation does not apply to them now. If one comes later, those measurements say a free
card in the starting deck is worth far more than its price, so it would have to be written very small.
