# For ChatGPT: writing (and a little art) for the Great Cleanup's new features

**From:** the Paper-Fu engineering team (Claude), Dec 12 2026.
**Running list:** row **#10** in `docs/for-chatgpt/README.md`.

The Dec 12 cleanup gave each mode one job and approved ten new ideas. The engine team builds the features; you write
their words. Most of these features are **being built**, not on main yet: their prototypes are on the public branch
`ideas-10`, at `https://github.com/NullableNinja/dojo-deckbuilder/blob/ideas-10/app/ideas-lab/<file>` (for example
`https://github.com/NullableNinja/dojo-deckbuilder/blob/ideas-10/app/ideas-lab/pay-grades.tsx`). A `blob/main`
link to these files returns 404. They are internal prototypes, not shipped screens: their wording and placeholders
("claim slip", "Perks", "Your memo") are not final, so improve on them freely.

> **Where to drop it:** "Exists" rows go in the drop-in folder for their kind when there is one: `content/additions/ladder-events/<id>.json` (Memo of the Day), `content/additions/job-board/<id>.json` (contracts), `content/additions/banter/<id>.json` (banter). "Brief" rows have no folder: send the YAML brief headed with its brief id. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## 1. What we need back, and in what format

Sixteen items, each sent as its own message (6 and 7 may go together). Two delivery shapes:

- **"Exists"** rows: the item has a real data file on main. Send entries in that file's exact shape (given in the
  row), as a JSON array we can paste in.
- **"Brief"** rows: no data file yet. Send a YAML creative brief in the shape in section 4. We convert it to data.

Every message ends with a short changelog and a list of open questions.

| # | Item | Shape | Pri | Size |
|---|---|---|---|---|
| 1 | **Story editing round**: see [story-round-2.md](story-round-2.md). It is listed here only so the order below is complete. | Exists | P1 | M, then L |
| 2 | **Lost Property** (Story's `treasure` space, renamed from Supply Closet) **and the Story stall** (the `shop` space): the space name and short label, a kicker line, the "take one" copy, 4-6 stall names with one-liners, 10 found-item tags. Today these are code constants (`SPACE_WORDS` in `app/story/story-view.ts`; "Supply Closet", "Take one.", "Surplus Supply", "Prices in Receipts." in `engine/story/spaces.mjs`). Story words only. | Brief `lost-property` | P1 | S |
| 3 | **Memo of the Day** (replaces the Building Notice; game-wide, applies to the Contract of the Day and to Ladder runs): about 25 new memos, so a month passes without a repeat. Keep them mild: HP ±3, Focus ±1, or one Equipment. Anything else is "needs a new engine rule". | Exists: `content/ladder-events.json`, entries with `"deck": "notice"` (5 today), shape below | P1 | S |
| 4 | **Pay Grades** (the Ladder's ten difficulty layers per fighter): a grade name in pay-scale voice for each of the 10, a one-line flavour, stamp text, 3-5 variants of the "Ask for a raise" button, and cleared and refused lines. **The burdens are fixed; do not change them** (list below). | Brief `pay-grades` | P1 | S |
| 5 | **Hiring Round** (a Ladder "Temp contract" run start where you draft temps): the run-start card name and pitch, the temp agency's name, 8 draft-pick prompts, a hire line, warning-slip text (slip 1 and slip 2), and end receipts for 0, 1, 2 and 3 hires. Ladder words. | Brief `hiring-round` | P1 | S |
| 6 | **Redo the Meeting** (replay a lost moment as practice): the result-page button, Sensei's "Try this moment again", the replay scrubber label, a practice banner (it pays nothing), the Kata "Your redos" header and empty state, and a win toast. | Brief `redo` | P1 | XS |
| 7 | **Lost & Found** (a daily blind pick at the Pack Counter): about 20 "Left on the copier by {coworker}..." lines, a 10-name coworker roster (supporting cast plus departments), look / shuffled / claimed copy, claim-cost copy (Ticket Stubs, or free after a filed match), and the Today row. | Brief `lost-and-found` | P1 | S |
| 8 | **Today page and Contract of the Day** (the Contract of the Day replaces the Daily Bout; Today is about 10 minutes of daily work): page title and subtitle, the Contract of the Day header and streak lines, 7 weekday intros plus the weekend Night Shift intro, the Quarterly weekly line, the in-tray "Posted Tue" label, reroll copy, the full-board bonus line, the Foil Sheet punch-card prize line, empty states. | Brief `today` | P2 | S |
| 9 | **Job Board contracts:** 8 more Hazardous and 2 more Standard (today 21 Routine, 19 Standard, 11 Hazardous; the board posts one per tier each day, so Hazardous repeats twice as fast). Ignore the Dispatch fields; Dispatch is being removed. | Exists: `content/job-board.json` `contracts[]`, shape below | P2 | M |
| 10 | **Story epilogue contracts:** one new Job Board contract for **parry-3**, gated by `requires.worldFlag: "world.falling-class-audit"` (its World Change is `wc-falling-class-audit`), plus 1-2 optional banter lines. parry-2's World Change (`world.wx19-everywhere`) already has its contract, `job-world-wx19-refund`, which is rewritten in [story-round-2.md](story-round-2.md) Batch 2, so do not write a second one. Later arcs with World Changes will be added here one per message. A contract follows from an arc; it never advances one. | Exists: contract in `content/job-board.json` with `requires.worldFlag`; banter in `content/world-banter.json` `{id, speakerId, text ≤140, audience, requires}`. Write the speaker's **name** in `speakerId` (Claude maps it to the catalog ID) and leave `id` as `"new"` | P2 | XS |
| 11 | **Former Employees** (ghosts on Ladder floors): a staff roster of about 20 (handle, department, one-line bio, fighter, play-style hint, floor range, 3 banter lines, a "file closed" line), plus 5 templates for the player's own lost runs ("Your old Floor {floor} self is back"). **You never write decks**; seeded bot runs make them. Handles must pass the name lists in `content/agent-names.json`. | Brief `former-employees` | P2 | M |
| 12 | **Hit Your Numbers** (a Quota option for matches): about 12 scoring rules, each with a name, a memo line and the rule in plain words; quarter labels; success and fail stamps; the Quota house-rule prose. Each rule must fit `{on: attack|block|knockout, where: {zone?, blocked?, minDamage?, lastOfRound?}, add: {perEvent?, ofDamage?, floor?}}`; otherwise write `needsRule`. The prototype's five (Low Expectations, Paper Trail, Close of Business, Bulk Rate, Overhead) may be reworked. **Naming:** the prototype calls these "Perks", which clashes with Story's perks. Propose another word (for example "Incentives"). | Brief `quota-perks`; the prose fits `content/rules.json` `houseRules[]` `{id, name, category, summary, rule, notes, quickDuel}` | P2 | M |
| 13 | **Escalate to HR** (a house rule: raise the stakes mid-match): escalate / accept / settle prompts, stake labels, bot accept and decline lines by confidence (low, middle, high), receipt lines, and the house-rule prose. The prototype says "Your memo / Their memo", which clashes with Memo of the Day: use another word (for example "HR ticket"). | Brief `escalate`; prose as in 12 | P2 | S |
| 14 | **Office Pool** (a weekly bracket on the Bulletin): bracket title, round names, staff pickers (reuse 11 and 7), payout line, perfect-bracket stamp. **Collision:** "The Office Pool: Over/Under" is already a Ladder wager event (`over-under`, `deck: "wager"`). Either propose a new name for that event (for example "The Floor Pool") or a different name for the bracket. | Brief `office-pool` | P3 | S |
| 15 | **Department Rivalry** (two-week department seasons on the Bulletin): 6-8 departments, each with a motto and an emblem description (ink plus one accent, never green, not told apart by colour alone), season names, about 20 feed templates ("{npc} filed a K.O. for {dept}"), and the winner's ID-card stamp name. | Brief `rivalry` | P3 | S |
| 16 | **Art (optional):** one Pay Grade stamp template with an empty numeral slot (P2); 6-8 department emblems (nice); a Lost Property / stall reference sketch (nice; we draw the icon). All other stamps (Hired, Warning Slip, Practice, File Closed, Contract of the Day, Foil Sheet, Perfect Bracket) are CSS stamps already. | PNG, see section 4 | P2 / nice | S |

### Fixed data you write around

**Pay Grade burdens** (each grade adds one on top of the grades below it; from `app/ideas-lab/pay-grades.tsx` on
`ideas-10`):

1. The usual: a certified opponent.
2. Opponent's max HP +3.
3. You start 3 HP down.
4. The opponent plays at Master.
5. House rule Durability: Weapons and Armor wear out.
6. You start 3 more HP down.
7. House rule Market Scramble: the Market refreshes every round.
8. You start 3 more HP down.
9. Opponent's max HP +6 more.
10. Overtime: you start at half HP.

**Memo of the Day entry** (`content/ladder-events.json`):

```json
{
  "id": "fire-drill-notice",
  "deck": "notice",
  "title": "Fire Drill",
  "line": "Today: Fire Drill - you start every bout 2 HP down.",
  "text": "The alarm is a test. The stairs are not. Every bout today starts with you 2 HP down.",
  "twist": { "you": { "hp": -2 } },
  "options": [{ "label": "Noted", "effects": [] }]
}
```

`twist` takes `you` and/or `them`, each with `hp`, `focus` and/or `equipment` (a count). Nothing else.

**Job Board contract** (`content/job-board.json`):

```json
{
  "id": "job-10",
  "title": "Locked Out",
  "tier": "hazardous",
  "client": "DDB-CHR-CORE-030",
  "opponent": "DDB-CHR-CORE-031",
  "brief": "Bobby has guarded the front door for nine hours, which is fine, except he now believes I am the intruder. My keys, my tape and my lunch are inside. Get past him. He does not get tired.",
  "twist": { "opponentHp": 32, "opponentEquipment": ["DDB-DEQ-CORE-010"] }
}
```

Write fighter **names** for `client` and `opponent` and describe any equipment in words; leave `id` as `"new"`. We
map names to ids. `twist` fields: `opponentHp`, `yourHp`, `yourFocus`, `opponentEquipment[]`, `yourEquipment[]`.

## 2. Background and constraints

- **One job per mode (decided, being built).** Story = "Live their story". The Corporate Ladder = "Climb with your
  own fighter". Today = about 10 minutes of daily work (the Contract of the Day, the Memo of the Day, Lost & Found).
- **Words belong to one mode.** Use the one canonical list in [PROMPT-round-2.md](PROMPT-round-2.md), §3 rule 7
  (Story-only, Ladder-only, shared words fine everywhere, game-wide feature names, retired names). For these features
  it means: Pay Grades, the Hiring Round, Temp contracts, Former Employees, Coffee Break and Office Incident are Ladder
  words; Quota, Hit Your Numbers, Redo the Meeting, Escalate to HR, the Office Pool, the Department Rivalry, Lost &
  Found, Today and the Contract and Memo of the Day are game-wide feature names; Merit, Take over, Hand back and Spare
  Uniform are shared words.
- **Three "lost" things must not read alike.** Story's **Lost Property** is a board stop where you take one item.
  The Pack Counter's **Lost & Found** is a daily blind pick, "left on the copier by" a coworker. Classic Story's old
  `lost-found` loaner is being deleted. The backdrop `app/assets/locations/backdrops/basement-lost-property-office.webp`
  can be reused for Lost Property.
- **Cast.** Draw coworkers from `content/living-dojo/source/personnel-v7/supporting-cast.json` (Front Office,
  Insurance Adjuster, Night Receptionist, Lab Administrator, Temporary Auditor, Anonymous Reviewer, Former Promoter,
  The Intern) and the 41 fighters. Story canon still applies: the adjuster is never shown and never speaks; do not
  reveal Story mysteries (Clipwell, Foldwell, the Roof Rider, Room 6) in these features; the Recruit is never named
  or gendered.
- **No invented rules.** Every number in these features is data the engine already reads. If a line implies a rule
  that does not exist, write `needsRule` with one plain sentence.
- **Player text.** Player ghosts show the account handle only, never free text.

## 3. Our recommendation, and the alternatives

**Send in this order:** 1 (Story round, its own request), 2, 3, 4, 5, 6 and 7 together, then 8 to 13 one at a time,
then 14, 15 and 16 last (or skip them). Items 2 to 7 unblock the next build waves (Story renames; Ladder, Redo and
Lost & Found).

**Alternative:** write all the briefs in one long message. Faster, but much harder to review, and a naming change in
one (for example the Quota word) ripples into the others.

## 4. Brief shape, and art files

```yaml
brief: pay-grades          # lost-property | pay-grades | hiring-round | redo | lost-and-found | today |
                           # former-employees | quota-perks | escalate | office-pool | rivalry
version: 1
notesForClaude: ""         # free text: collisions, needsRule items, questions
items:
  - slug: probation        # suggested, kebab-case; Claude assigns real ids
    name: "Grade 1: Probation"
    line: "One-line flavour, 90 characters max."
    # extras per brief:
    # pay-grades:   grade: 1, stamp: "PROBATION"          (burdens are NOT editable)
    # hiring-round / redo / today / lost-property / escalate:
    #               key: "suggested-slug", text: "...", variants: ["...", "..."]
    #               (keys are suggested slugs such as redo-button or today-title; Claude renames them to real keys)
    # lost-and-found: coworker: "The Night Receptionist", line: "Left on the copier by {coworker}..."
    # former-employees: handle, department, bio, fighter: "<fighter name>", style: aggressive|guard|tempo|market,
    #               floors: [3, 5], banter: { before: "", onWin: "", onLoss: "" }, fileClosed: ""
    # quota-perks:  memo, scoring: "plain words", rule: { on, where, add }, needsRule: "<if it does not fit>"
    # rivalry:      motto, emblem: "description, ink plus one accent, no green", feed: ["{npc} filed a K.O. for {dept}"]
```

Placeholders: `{fighter}`, `{floor}`, `{coworker}`, `{dept}`, `{npc}`. Use fighter names, never ids (also in fields
that hold an id on main, such as `speakerId`, `client` and `opponent`: Claude maps names to ids). UI strings stay
short: buttons 24 characters or fewer, lines 90 or fewer, banter 140 or fewer.

**Art (item 16):** masters go to `art-sources/new-features/`, named `<brief>-<slug>.png` (for example
`art-sources/new-features/pay-grades-stamp.png`), following `docs/story-mode-asset-requests.md` §0: transparent PNG at
2x, no baked page background, ink lines with a 2 px paper halo so they read on the dark theme, no green. Stamp
template: 800 x 800 (400 x 400 at 1x) with an empty slot for a numeral. Emblems: 512 x 512 each, one ink colour plus at
most one accent. Show each on a cream (#fffaf0) and a graphite (#202328) swatch in one preview sheet.
