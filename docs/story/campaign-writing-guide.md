# Campaign Writing Guide

The one guide for every writer and checker rewriting the 41 fighter campaigns against the approved Story Bible (owner decision 205). Story Mode is **text only**: nobody is voiced. Where this guide and a higher source disagree, the higher source wins, in this order: the founder briefing and approved owner decisions (`docs/owner-decisions.md` rows 156-171, 183, 205); approved items in `docs/universe/canon.json`; the roster package `redesign/reference-inputs/2026-12-05/personnel-v7/` (`roster.json`, `runtime-contract.json`, `supporting-cast.json`); then `docs/story/` (BIBLE.md, story-mode.md, events.json, campaign-briefs.json, canon-log.md).

## 1. The file

One file per fighter: `content/story/campaigns/<fighterId>.json` (for example `DDB-CHR-CORE-001.json`). `scripts/probes/project-living-dojo.mjs` lays it over the roster's campaign text; chapter IDs, order, opponents, unlocks, clues and art stay the roster's. Check it with `node scripts/story/check-story-campaigns.mjs <fighterId ...>` from the repository root; it must print 0 problems.

| Field | Required | What it is |
|---|---|---|
| `schemaVersion` | yes | Always `1`. |
| `fighterId` | yes | Must equal the file name. |
| `title` | no | Campaign title. Omit to keep the roster's (the brief's `campaignTitle` says kept or changed). |
| `intertitles` | no | `{ "opening", "nodes": { "<nodeId>": "..." }, "ending", "postCredits" }`. Shallow merge: if you give `nodes`, give all three chapters. |
| `opening` | yes | Beats of the opening scene. |
| `chapters` | yes | Exactly the roster's three node IDs (`"001-chapter-1"` ...), each `{ "scene", "preMatch", "victory", "defeat" }`. No missing or extra keys. |
| `ending` | yes | Beats of the ending scene. |
| `postCredits` | no | Beats of the stinger (used only where the roster campaign has one; all 41 do). |
| `storyMode` | yes | `{ "tease", "bridge" }`. |

`scene` is a one-paragraph summary of the chapter for the chapter list, at most 400 characters. It is not a beat. The player reads it **before** playing the chapter (the campaign panel shows it for "Up next"), so it is premise plus question: who wants what, why these two fight, and the question the chapter will answer. **A scene summary may not state what the chapter reveals** or how it ends: no "afterwards", "turns out", "finds" or "then X happens" clauses, no outcome of the bout, and nothing that first appears in the victory beats.

**A beat** is `{ "kind", "text", "speakerId"?, "delivery"? }`. Beats carry no IDs; the merge numbers them. You may add `"sourceDialogueId"` when you reuse a roster line verbatim; the merge ignores it, reviewers use it.

| kind | speakerId | delivery |
|---|---|---|
| `narration` | none | `night_book`, `minutes` or `narrator_caption` (default) |
| `dialogue` | required | omit it; the runtime contract fills it in |
| `action` | none | omit it or `stage_direction` |

**Speakers.** Fighter IDs `DDB-CHR-CORE-001` to `-041` (names in `roster.json`); supporting cast from `supporting-cast.json` (`NPC-FRONT-OFFICE`, `NPC-INSURANCE-ADJUSTER` (never shown, never speaks: BIBLE 6.3), `NPC-NIGHT-RECEPTIONIST`, `NPC-LAB-ADMIN`, `NPC-TEMP-AUDITOR`, `NPC-UNKNOWN-REVIEWER`, `NPC-OLD-PROMOTER`, `NPC-THE-INTERN`); and `content/story/speakers.json` (`STORY-CLIPWELL`, `STORY-LEASEHOLD`, `STORY-MISDEMEANOR`, `STORY-RECORDING-SECRETARY`, `STORY-BOARD`, `training-bob`, `training-alice`). Anyone else must be added to `speakers.json` by the creative lead first; ask, do not invent.

**The narrator** (the Night Receptionist) speaks through narration beats, not dialogue:

- `night_book`: her diary, first person, warm, wry. Use it between scenes (opening, ending, postCredits) and for every brief `narratorLine`. In Act I, before Karen's chapter 3, her captions inside chapters are Night Book entries too.
- `minutes`: the official record, third person, crisp, timestamps written out ("Seven fifty-two p.m. The bout is entered."). From the moment the Board appoints her acting recording secretary (Karen ch3, end of Act I) and in every Act II-VI chapter.
- `narrator_caption`: neutral scene description with no personality.

Use `NPC-NIGHT-RECEPTIONIST` as a dialogue speaker only when someone addresses her in a scene and she answers out loud ("Night desk.").

**Delivery rules (runtime-contract.json; never broken).**

- **Master Mimen** (`024`, `silent_gesture_or_written_note`): every line is a gesture or a card in parentheses: `(holds up a card: I WILL ANSWER FOR MYSELF)`. No audible speech, ever.
- **Wavey Davey** (`040`, `captioned_bag_noise_no_voice`): every line starts with a bag noise in brackets and a caption: `[thump] Yes. My signal means ready.` No mouth speech, no arms or legs (nothing held, no walking, no sitting, no handshakes). Same for Sentry Bobby's body.
- **The squirrels** (`037`, `named_squirrel_speakers_as_written`): prefixes inside one beat: `Chairnut: One team! Minutes: Three individuals. Bottom: Finally.` Chairnut blusters, Minutes records, Bottom panics or vetoes; `ALL:` only by agreement. Only these three.
- Everyone else is `spoken` (written dialogue).

**Memos, cassettes and the phone.** Text only. Show them as printed transcripts in a `narrator_caption` beat: `Memo from upstairs: ... Dictated but not read. D.C.` and, from Act III, `Cassette transcript: ...and thank the night desk for her enthusiasm, full stop.` Clipwell's name is unknown until the Belt Collector ch2 (Act IV): before that, never use `STORY-CLIPWELL` as a speaker and never write "Clipwell". After it, his transcripts may be dialogue beats from `STORY-CLIPWELL` that begin "Cassette transcript:".

**Length budgets** (checked): beat text 240 characters; tease 120; bridge 240; scene summary 400. No `TODO`, `TBD`, `[[` or lorem.

## 2. The brief is the contract

Open your fighter's entry in `docs/story/campaign-briefs.json` and the fighter's row in story-mode.md §3. Everything below must be on screen:

1. **Each chapter's `onScreen` boxes**, in order. Use them verbatim or split one box across beats (a quoted line can become that character's dialogue beat). Do not drop or soften a fact. A chapter without `onScreen`: condense `whatTheChapterReveals` into at most four boxes yourself, keeping every fact the player is meant to learn, and leaving out anything in its `writerNote` marked "not on screen".
2. **`narratorLine`** where a chapter has one: a `night_book` beat, word for word.
3. **`standaloneLine`**: the connective line must survive in play, close to its wording, so it reads as texture to a player who has not played the other campaigns.
4. **The arc** (`want`, `obstacle`, `change`): the want is clear in the opening or chapter 1, the obstacle grows across the chapters, the change happens on screen by chapter 3 or the ending.
5. **`whyThisFight`**: each chapter's preMatch makes the reason these two fight now plain. Both fighters accept the bout for a reason the scene shows (a Demonstration Clause contest, a sparring match, a challenge); the bout is never filler.
6. **Tease and bridge**: `storyMode.tease` and `storyMode.bridge` are the story-mode.md §3 lines for this campaign, verbatim (they are already in budget). Bridges never name the next campaign, and never repeat a line from the chapter just played: a bridge moves forward.
7. **`keptFromCurrent`** stays; **`changedFromCurrent`** is done; **`juniorSafety`** fixes are made; **`linksTo`**, `setups` and `payoffs` guide callbacks but do not add reveals.

Never on screen: a `writerNote` that says not on screen, a `proposedHighlyClassified` line, or any highly classified record's private reason (BIBLE 6.6).

## 3. Shape

| Part | Beats | Job |
|---|---|---|
| `opening` | 3-6 | Who this fighter is and what they want, in their own voice; the trouble arrives. |
| chapter `preMatch` | 4-8 | Set up `whyThisFight`: the paper, the dispute, the consent to fight. Two people, one reason. |
| chapter `victory` | 3-6 | Deliver the reveal (`onScreen`) and one character beat. |
| chapter `defeat` | 2-4 | A retry: short, in character, warm or funny. No new plot, no reveal. |
| `ending` | 3-6 | The change lands; a Night Book entry may close it. |
| `postCredits` | 1-3 | The stinger the brief keeps (it may carry a bridge-like hook, never a reveal). |

Rhythm: no more than three dialogue beats in a row from the same pair without an action or narration beat. One idea per beat. Prefer the fighter's own words over narration.

## 4. Voice

- **Fighters.** Read the fighter's `biography.speechPattern`, `personalProfile.voiceGuide`, `relationships` and existing `dialogue` in `roster.json`, and the current campaign script. Keep the best existing lines when they fit the bible: reuse their text and add `sourceDialogueId`. Rewrite a line that contradicts the bible, swears, or names something the act does not know yet. A speechPattern that mentions profanity (Ducktape) becomes bluntness without swearing.
- **The narrator** (BIBLE §2). Warm, deadpan, unhurried, short sentences, no exclamation marks. Counts things. Says "Noted." Ends entries with "Quiet night." when it obviously was not. From Act II she has no pens of her own and credits each lender ("Pen courtesy of Mr. Carl. It came with terms."). Indignant only about small things. Act I is nearly flat; by Act VI the Minutes crack with feeling. She never mocks a fighter, never swears, never speaks for Mimen, Davey or the squirrels.
- **Her name.** Never "Ida" or "Holloway" in any campaign: the name is signed only at the Renewal Hearing. She is "the night receptionist", "the night desk" or "the narrator"; her badge has a TEMPORARY sticker over her name.
- **The Temporary Auditor** (`NPC-TEMP-AUDITOR`): cheerful, eager, apologetic, every line a favour ("Just reconciling!"). Never a boss, never fought.
- **Director Clipwell** (transcripts only before the finale): warm, brisk, never raised, ends sentences with "full stop", thanks people while billing them.
- **Text only.** No stage directions about tone of voice for the narrator, no "(voiced)", no audio cues. Sounds in the world are fine as text ("The bell rings.").

## 5. Continuity

- **What the player knows.** BIBLE §4.2 is the line. A campaign may reveal only what its act's row allows, plus its own brief. Key markers: "Foldwell" first at Parry ch2; the Roof Rider and Ducktape's unread signature at Clip ch3 (end of Act II); the Claims Catalogue and "D. Clipwell" at Belt Collector ch2 (Act IV); Clause 12 and the scorched page in Act V; nobody enters Room 6 before Joe ch3; the pre-written report and Gramma's reason in Act VI. Read events.json `knownBy`/`paidOffIn` for anything your brief cites.
- **Key and side** (BIBLE §4.4; D-16 is the working default: 24 key, 17 side). A side campaign never carries a reveal the key path needs. It may add texture, a Witness, evidence that corroborates, a Night Book entry or an annex precedent. A key campaign must deliver its reveals on screen whether or not any side campaign was played.
- **Standalone.** Every campaign must make sense played alone, in any order, outside Story Mode. Endings never depend on another campaign.
- **The Recruit** is the player. Refer to them as "the Recruit" or "you" (in the narrator's entries). The Recruit never speaks a line of dialogue and has no speakerId; they may act in an action beat ("The Recruit lifts the slip out of the in-tray.") when the brief says so.
- **Junior safety.** Karatesaurus (`018`) is a child in a costume, never gendered ("the kid"). In its campaign and every campaign where it is an opponent (Gramma, Knuckleton), only playful exhibition dialogue: no insults, innuendo, oaths or peril aimed at a child, and none of the words blood, kill, dead, die, death, drunk (the checker enforces it).
- **Tone.** No profanity or oaths anywhere (not damn, hell, crap, ass, bloody or worse). No real brands, real people or real software. Jokes punch up: at institutions, paperwork and the people billing, never at a fighter's body, identity or age. Nobody dies, is erased or is reset against their will.
- **Bible rules that trip writers.** The Department is slow and fair, never the villain; no factions; the copier's curse was an accident; Clipwell is not Mr. Clip; C-07 is not Bobby or the training Dummy; card names, card IDs and mechanics never change, and no line names a printing or a rule.

**Story Mode order** (story-mode.md §3; K = key testimony with its key number, S = side; ID suffix in brackets):

- **Act I:** 1 Parry K1 (001) · 2 Bento S (023) · 3 Carl K2 (006) · 4 Steve K3 (033) · 5 Karen K4 (005)
- **Act II:** 6 Bobby S (031) · 7 Squirrels S (037) · 8 Davey K5 (040) · 9 Crash Test Dummy K6 (007) · 10 Broski S (012) · 11 Knuckleton S (019) · 12 Karatesaurus S (018) · 13 Rebooter K7 (036) · 14 Mr. Clip K8 (026)
- **Act III:** 15 Dan S (009) · 16 Baron K9 (002) · 17 Wynn S (041) · 18 Pete K10 (028) · 19 Glitterpunch S (013) · 20 Val K11 (039) · 21 Mimen S (024) · 22 Miss Direction K12 (025)
- **Act IV:** 23 Trash Panda K13 (015) · 24 Belt Collector K14 (034) · 25 Kixalot S (032) · 26 Nerfhammer S (035) · 27 Pollo S (011) · 28 Ronin S (029)
- **Act V:** 29 Lin K15 (021) · 30 Boo-Fu K16 (004) · 31 Crane S (027) · 32 Blurred Monk K17 (003) · 33 Ink Fist K18 (016) · 34 Margo S (022) · 35 Doodle K19 (010) · 36 Tia K20 (038)
- **Act VI:** 37 Kwon S (008) · 38 Lee K21 (020) · 39 Joe K22 (017) · 40 Gramma K23 (014) · 41 Ducktape K24 (030)

A campaign may call back to anything earlier in this order, but must still make sense if it was not played (a side campaign may not have been).

## 6. Workflow for one campaign

1. Read the brief in full, the fighter's story-mode.md §3 row, and the events in its `eventsCovered` (events.json `truth`, `knownBy`, `paidOffIn`).
2. Read the fighter's roster entry: speechPattern, voiceGuide, relationships, dialogue, and the current campaign script. Mark the lines worth keeping.
3. List, per chapter, the boxes that must appear (onScreen, narratorLine) and the one reason for the fight.
4. Write the file. Run the checker. Count beats against section 3 by hand.
5. Read it once as a player who has played nothing else, and once as a key-path player at that point in the order. Fix anything that confuses the first or spoils for the second.

## 7. Worked example: Auntie Parry, chapter 2

Brief 001-chapter-2: Parry and Bento contest Bento's invoice; the terminals arrive; the fee line; Sensei's mug; FOLDWELL; the narratorLine. Act I, so captions are Night Book entries.

```json
"001-chapter-2": {
  "scene": "The week the invoices start, a cheerful auditor installs payment terminals at Bento's serving hatch and on the front desk. Bento's free lunch is now 'paid instruction'. Parry and Bento file a Demonstration Notice to prove a meal is not a purchase. But whose terminal is it?",
  "preMatch": [
    { "kind": "narration", "delivery": "night_book", "text": "Entry. Six ten p.m. A cheerful man installed a payment terminal at Mr. Bento's serving hatch, and one on my desk. I did not ask for one. Noted." },
    { "kind": "dialogue", "speakerId": "NPC-TEMP-AUDITOR", "text": "Just reconciling! Any meal that helps a student win counts as paid instruction now. Nothing personal." },
    { "kind": "dialogue", "speakerId": "DDB-CHR-CORE-023", "text": "The auditor says we can't feed the lunch queue unless the meal is included in a paid training package." },
    { "kind": "narration", "delivery": "night_book", "text": "Any registered party may contest a record in a witnessed bout. The Department decides by post. Parry and Bento file a notice at the front desk." },
    { "kind": "dialogue", "speakerId": "DDB-CHR-CORE-001", "sourceDialogueId": "DDB-CHR-CORE-001-v3-092", "text": "Then let's give him a proper demonstration. You and I spar, and every spectator gets a free meal whether we win or lose." }
  ],
  "victory": [
    { "kind": "narration", "delivery": "night_book", "text": "I read the fee line back for the notice: 'in any amount the Administrator deems instructional.' Behind me, Sensei put his mug down very carefully." },
    { "kind": "dialogue", "speakerId": "DDB-CHR-CORE-030", "text": "Every office has an administrator." },
    { "kind": "action", "text": "The new payment terminal says FOLDWELL SHARED SERVICES. Nobody knows the name." },
    { "kind": "narration", "delivery": "night_book", "text": "I know that logo. It is on my pay slip. I did not know it was upstairs." }
  ],
  "defeat": [
    { "kind": "dialogue", "speakerId": "DDB-CHR-CORE-001", "sourceDialogueId": "DDB-CHR-CORE-001-v3-098", "text": "You've beaten me, but those kids are still eating for free." },
    { "kind": "dialogue", "speakerId": "DDB-CHR-CORE-023", "text": "Have a dumpling. You don't have to win to qualify. That's rather the point." }
  ]
}
```

Why it passes: every `onScreen` box appears (box 2 is split into a narration beat and Sensei's dialogue); the `narratorLine` is verbatim as `night_book`; preMatch says why they fight (`whyThisFight`) and that the bout is a filed notice; the defeat adds no plot; two strong roster lines are kept; nobody says "Foldwell" before the terminal shows it, and nobody names the narrator.

## 8. Checker's checklist

Apply to every file; a "no" is a problem to fix before handoff.

1. `node scripts/story/check-story-campaigns.mjs <fighterId>` prints 0 problems (schema, chapter IDs, speakers, delivery, budgets, profanity, junior words).
2. Beat counts are inside the section 3 ranges for opening, each preMatch/victory/defeat, ending and postCredits.
3. Every `onScreen` box of every chapter is on screen, in order, facts intact; chapters without `onScreen` show every player-facing fact of `whatTheChapterReveals` in at most four boxes.
4. Every `narratorLine` appears verbatim as a `night_book` beat.
5. The `standaloneLine` survives, and the campaign reads sensibly played alone.
6. Want, obstacle and change are visible across the three chapters and the ending.
7. Each preMatch establishes the brief's `whyThisFight`; each victory delivers that chapter's reveal; each defeat is a short in-character retry with no plot.
7a. Each `scene` is premise plus question and states no reveal or outcome (section 1); vary the bout hand-off (not every preMatch ends with "let's test it in a practice bout"); one reveal per victory beat, phone-length.
8. `storyMode.tease` and `bridge` match story-mode.md §3 for this campaign.
9. Nothing is revealed before its act (BIBLE §4.2, events.json); no `writerNote` "not on screen" fact, no highly classified reason, no `proposedHighlyClassified` text.
10. A side campaign carries no reveal the key path needs; a key campaign delivers all of its own.
11. Narrator: register right for the act (`night_book` before Karen ch3, `minutes` in chapters after), never named, never mocks, never speaks for Mimen, Davey or the squirrels; pen credits only from Act II.
12. Mimen, Davey and the squirrels follow their delivery rules; Bobby and Davey hold nothing and do not walk or sit.
13. Text only: no voice, audio or performance cues; memos and cassettes are transcripts; no "Clipwell" or `STORY-CLIPWELL` before Belt Collector ch2.
14. The Recruit never speaks; the adjuster never appears or speaks.
15. Every fighter sounds like their `speechPattern`/`voiceGuide`; reused roster lines carry `sourceDialogueId` and fit the bible.
16. Junior safety in Karatesaurus, Gramma and Knuckleton; no profanity or oaths anywhere; no real brands; jokes punch up.
17. `keptFromCurrent` kept, `changedFromCurrent` done, `juniorSafety` fixes made; no card, mechanic, ID or opponent changed.
