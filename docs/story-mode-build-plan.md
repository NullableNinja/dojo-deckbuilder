# Story Mode v1: build plan

Status: **engineering plan** (Dec 6). Owner decisions 205 (text only, no voice acting), 206 (Story Bible approved) and
207 (24 key testimonies, 17 side testimonies, a roguelike run). Design sources, in order of authority for the board and
the run: `docs/story-mode-roguelike.md`, then `docs/story/story-mode.md` (§1-§3, §5-§8, §10), `docs/story/BIBLE.md`
§2 (the narrator) and §4 (reveal order), and `docs/story/campaign-briefs.json` (`storyMode`: act, order, path, keyOrder,
nextCampaign, nextKeyCampaign).

Three milestones, each sized for one engineer in one sitting, each ending with `npm test` and `npm run build` green:

| Milestone | Delivers | Player-visible? |
|---|---|---|
| **M1 Data and run core** | `content/story/story-mode.json`, its check script, shared run helpers extracted from the Corporate Ladder, the pure seeded run module, tests | No (data and logic only) |
| **M2 Board UI** | `#campaigns/story`: entry and Continue, act map, page board, run panel, every space's screen, scenes, chapter and encounter/elite bouts, Corkboard and Record drawers, side testimonies | Yes, Acts I-VI playable |
| **M3 Finale and polish** | The Renewal Hearing, the final bout, coda, post-credits, the Night Book, findability (Home, Play) | Yes, the whole story |

## 0. Ground rules for every milestone

- **Do not edit** `content/story/campaigns/`, `docs/story/*.md`, `docs/story/*.json` or `scripts/story/story-campaigns.mjs`,
  and never run `scripts/probes/project-living-dojo.mjs`: another workflow owns them. `app/data/living-dojo/` is current and is
  read, never regenerated. Story Mode reads `docs/story/*` only in the check script and tests (as a drift detector), never
  at runtime.
- **One engine, no new combat rules.** Every bout is a normal Quick Duel or Boss Blitz session set up with an engine
  position (`engine/positions.mjs`) and, for bosses, the encounter contract (`engine/bosses/boss-encounter.mjs`). The only engine
  change in this plan is a *setup option* that plays a subset of the Boss Blitz ladder (M2 step 1), which changes no rule
  and leaves every existing event stream identical.
- **Data, not code paths.** No branch on a fighter, card, boss or campaign ID anywhere in Story Mode code. Every
  conditional (a line that waits for a node, a card excluded on a page, a box shown only if a side testimony is done) is a
  data condition evaluated by one generic function (`conditionMet`, M1).
- **Seeded only.** All randomness comes from `engine/rng.mjs` keyed by the run's seed. `Math.random` appears only where a
  new run's seed is chosen (as `app/ladder/ladder-page.tsx` does today).
- **Light and dark are co-equal** (AGENTS.md). Every new screen is designed and checked in both themes at 390 px and
  1360 px, with reduced motion on and off, by keyboard, with 44 px targets. Green is not used (no `--pf-guard`, no
  `DetailModal accent="green"`).
- **Text only** (decision 205). No audio, no "voice" affordances. The narrator's two registers are labelled "The Minutes"
  and "The Night Book" exactly as `app/story-runner.tsx` `DELIVERY_NOTE` already does; Clipwell and the Auditor speak only
  in printed transcripts.
- **Settings** stay behind the Field Agent menu: Story Mode's two options (path and board length) live on the Story Mode
  screen itself, not in a new Settings button.

## 1. Decisions this plan makes (owner can overrule; each is one data or one function change)

| # | Decision | Why | Where it lives |
|---|---|---|---|
| P-1 | **The run fighter.** At the start of an act's run the player picks the fighter who carries the Recruit's file this act (any owned Character, the Ladder's `FighterPick`). Encounters and elites are fought as that fighter. | A run needs one deck and one HP pool across pages; positions carry HP and catalog IDs, not a fighter. | `StoryRun.fighterId` |
| P-2 | **Chapters are checkpoints, played as authored.** A chapter space launches the existing chapter runner unchanged (campaign fighter vs. chapter opponent, full HP, `matchTable("story")`). The run's HP, deck and Desk Items do not enter chapters, and a lost chapter costs the run nothing. | Story is never gated by run state; chapter wins keep filing through `StoryVerdict` into the Living Dojo save exactly as on the Campaigns home. | `pending: { kind: "chapter" }` |
| P-3 | **Page elites are Senior Carbons; act elites are bosses.** The elite space on every risky lane is a Carbon bout at elite strength (Ladder rule: +`eliteHpBonus`, one difficulty step up) that drops a Desk Item. The act's named elite (§5.5) is a Boss Blitz single-stage encounter placed once per act. | Only 10 Boss Profiles exist; three are reserved (Clipwell for the finale, Foldwell and Leasehold for post-credits) and §5.5 gives each boss one story reason and one place. Repeating them on every page would break canon. Roguelike note "elites use the Boss Blitz contract" holds for the act elite. | `story-mode.json` `acts[].elites`, `board.eliteCarbon` |
| P-4 | **One printing per run.** A run stamps `edition = editionFor("story-mode", player, policy, "dojo-drama")` at its start, so the run deck's catalog IDs are valid in every bout of the run (Boss Blitz is not a Second Printing mode yet, so while that holds runs deal the First Printing; chapters still follow `story`). | Positions carry catalog IDs; a Second Printing card cannot enter a First Printing Boss Blitz. | `StoryRun.edition`, new policy activity `story-mode` (rule `player`) |
| P-5 | **Witness assists are one-shot positions.** Calling a Witness gives the next bout on this page +1 starting Focus or one loaner card (the player chooses), with that fighter's `ally_intro` voice line. | §6 and roguelike item 8; uses only `position.seats[0].focus` / `deck`. | `callWitness` |
| P-6 | **Restart point.** A knockout with the Spare Uniform spent ends the run; a fresh run starts at the current page's last checkpoint (its last won chapter, else the page start) with a new seed. | Roguelike item 2 ("restart the current page") and §6 ("last checkpoint") agree on this reading. | `restartFromCheckpoint` |
| P-7 | **"Karen's second-best pen" is not a Desk Item before the finale.** BIBLE §2: Karen takes it in Act I and returns it only at the Renewal Hearing. The Desk Item list uses the narrator's borrowed pens instead (from Act II), and the second-best pen is the finale's keepsake. | Canon. Flag for the canon checker. | `deskItems[]` |
| P-8 | **New writing is data with a `draft` flag.** Where story-mode.md describes a beat without giving its words (Dummy lines, board narration, most Torn Pages, new Office Incidents), M1 ships the quoted text that exists, marks gaps `"draft": true`, and the run never deals a draft item. The story workflow fills them later without code changes. | "Extracted faithfully": the engineer does not write canon. | `draft` field, `storyModeProblems` warnings |

## 2. Reuse map (read before starting)

| Existing | What Story Mode uses | Change needed |
|---|---|---|
| `app/campaigns-page.tsx` `StoryModeCard` (reserved "Coming soon" slot) | Becomes the real entry with Continue | Replaced in M2 |
| `app/campaign-progress.ts` (`campaignSummaries`, `campaignTotals`) | Act and page progress on the act map | None |
| `app/campaign-panel.tsx` | Unchanged; side testimonies open their normal sheet from the act page | None |
| `app/story-runner.tsx` `StoryScene`, `chapterIntro`, `campaignOutro`, `ChapterLauncher`, `launchChapter`, `StoryVerdict` | Every Story Mode scene plays in `StoryScene` (Beat[] with `delivery: "night_book" \| "minutes"`); chapters launch through `ChapterLauncher` | M2: `StoryVerdict` gains a "Back to the board" button when `storyModeStatus().awaitingChapter` names this node; nothing else |
| `app/career/living-dojo.ts` `LivingSave`, `completeNode`, `nextNode`, `campaignDone`, `useLivingSave` | Source of truth for won chapters and completed campaigns; Story Mode never writes chapter progress itself | M1: optional `storyMode?: { tease?: string; bridge?: string }` on `Campaign` (read-only, for when rewritten scripts carry it) |
| `app/career/living-dojo-load.ts` `useDossier`, `LIVING_INDEX`, `loadArchive` | Dossiers for scenes, delivery and Witness portraits; case files for Corkboard clues | None |
| `app/ladder/ladder-run.ts` | Offers, rerolls, incidents, effects, bout bookkeeping | M1: shared pieces move to `app/ladder/run-kit.ts`; `field-test.ts` imports them and keeps its public API |
| `app/ladder/ladder-page.tsx` `Kit`, `OfferCard`, incident markup, `autoBattle` | Run panel, offer cards, incident choices | M2: `Kit` to `app/ladder/run-kit-panel.tsx`, `OfferCard` and the incident list to `app/ladder/run-offers.tsx`; the Ladder imports them back (no visual change). M3: `autoBattle` to `app/auto-battle.ts` |
| `app/ladder/ladder-map.tsx` `StopIcon`, path styling, token (with its reduced-motion rule) | Space icons and the peg pattern | M2: `StopIcon` icon set gains story spaces through an exported `PATH_ICONS` record |
| `engine/positions.mjs` `applyPosition` | Carries HP, Max HP, Focus, Equipment, added/removed cards into every encounter and elite | None |
| `engine/bosses/boss-encounter.mjs`, `engine/boss-blitz.mjs` (decisions 159, 170) | Act elites and the finale: phases, telegraphed intents, shared Arsenal | M2 step 1: `stagePlan` setup option (§5) |
| `app/play/edition-policy.ts`, `app/result/match-edition.ts`, `content/edition-policy.json` | Every bout asks the policy | M1: activity `story-mode` (`"rule": "player"`) |
| `app/play/launch-queue.ts` `queueLaunch`, `app/result/match-events.ts`, `app/result/match-verdicts.tsx` | Bouts go to `#play` with `event: { kind: "story-mode", id }`; a verdict files them back | M2: event kind `story-mode` (pays, `banter: "campaign"`), `StoryModeVerdict` |
| `app/ui/page-tabs.tsx` `PageTabs`, `usePager`, `PagerSteps` | Act pages swipe left/right; drawer tabs | None |
| `app/ui/detail-modal.tsx` `DetailModal` | Corkboard, Record, deck list and Night Book drawers (focus trap, Escape, restore) | None |
| `app/ui/paper-toast-context.ts` `usePaperToast`, `prefersReducedMotion` | "Pinned to the Corkboard", "Desk Item filed", record line added/struck | None |
| `app/mat/banter-runtime.ts` `loadVoice` | Witness `ally_intro` lines, act elite `boss_intro`-style face-off for Carbons uses `useFaceOffBanter` | None |
| `app/learn/fundamentals.ts` / `fundamentals-progress.ts` | The Prologue's Fundamentals stop (passed = filed); the Dummy's optional practice bout | None |
| `app/platform/user-preferences.ts` `readUserPreferences().avatar`, `app/platform/avatar-catalog.ts` `AVATAR_IMAGES` | The Recruit's peg | None |
| `app/today/today-checklist.tsx`, `app/play/play-setup.tsx` specials list (line ~3038), `app/play/play-stepper.tsx` "Or jump to" | Findability (M3) | M3: one row/card each, reading `app/story-mode-status.ts` |
| `app/ui/globals.css` tokens (`--pf-surface`, `--pf-ink`, `--pf-blue`, `--pf-action`, `--pf-brass`, `--pf-line-strong`, `--pf-shadow-paper`, ...) | All Story Mode CSS | No new colour literals |

## 3. M1: data and run core

Goal: a complete, validated `content/story/story-mode.json`, a check that every reference resolves, the Ladder's run
helpers shared instead of copied, and a pure, seeded, fully tested `app/story-mode.ts`. No UI.

### 3.1 Files

| File | New / changed | What |
|---|---|---|
| `content/story/story-mode.json` | new | All Story Mode data (3.2) |
| `scripts/story/story-mode-check.mjs` | new | `storyModeProblems(data, context)`: pure validator, returns `{ errors, warnings }` |
| `scripts/story/check-story-mode.mjs` | new | CLI: loads the context (3.3), prints one line per problem, exits 1 on errors. `npm run story:check` |
| `app/ladder/run-kit.ts` | new | Shared run helpers extracted from `app/ladder/ladder-run.ts` (3.4) |
| `app/ladder/ladder-run.ts` | changed | Imports from `run-kit.ts`; public API and outputs unchanged |
| `app/story/classic-story-data.ts` | new | Typed view of the JSON: `STORY`, `ACTS`, `CAMPAIGNS`, `campaignOrder(path)`, `actOf(id)`, `conditionMet(cond, facts)` |
| `app/story-mode.ts` | new | The pure run and story module (3.5) |
| `app/story-mode-store.ts` | new | localStorage save with versioning, `useStoryMode()` (3.6) |
| `app/story-mode-status.ts` | new | Small status reader for Home/Play/StoryVerdict without loading the run module (pattern: `app/ladder/ladder-status.ts`) |
| `app/career/living-dojo.ts` | changed | `Campaign.storyMode?: { tease?: string; bridge?: string }` (optional, read-only) |
| `content/edition-policy.json` | changed | `"story-mode": { "label": "Story Mode", "rule": "player", "note": "One printing per run, the lowest the run's modes all deal (Boss Blitz elites)." }` |
| `tests/story/story-mode-data.test.mjs`, `tests/story-mode-run.test.mjs`, `tests/ladder/run-kit.test.mjs` | new | 3.7; added to `package.json` `test` |
| `tests/fixtures/ladder-offers.json` | new | Snapshot of Ladder outputs taken *before* the extraction (parity test) |
| `package.json` | changed | `"story:check": "node scripts/story/check-story-mode.mjs"`; new tests in `test` |

### 3.2 `content/story/story-mode.json`

Top level (types in `app/story/classic-story-data.ts` mirror it exactly):

```ts
type StoryModeData = {
  schemaVersion: 1;
  plan: number;                 // bump when board generation or ids change; an older plan's run cannot continue (story is kept)
  sources: string[];            // the doc paths and rounds it was extracted from
  settings: { defaultPath: "key"; defaultLength: "standard" };
  run: RunRules;                // 3.2.1
  board: BoardRules;            // 3.2.2
  prologue: { coldOpen: string; fundamentalsStop: true; lastLine: string };
  acts: Act[];                  // I..VI, 3.2.3
  campaigns: StoryCampaign[];   // 41, full order, 3.2.4
  encounters: EncounterCard[];  // §5.3, 3.2.5
  incidents: Incident[];        // Office Incidents, 3.2.6
  specialEvents: SpecialEvent[];// §5.4, 3.2.7
  deskItems: DeskItem[];        // 3.2.8
  corkboard: CorkItem[];        // clues, Torn Pages, letterheads, key objects, precedents, rulings, exhibits, 3.2.9
  record: RecordLine[];         // the Recruit's six lines
  rulings: Ruling[];            // Interim Rulings 1-6
  thursdayDinner: DinnerExchange[];
  auditor: SpaceLine[];         // NPC-TEMP-AUDITOR, per act
  dummy: SpaceLine[];
  witnesses: WitnessRules;
  nightBook: { flags: NightFlag[]; callbacks: { flag: string; line: string; draft?: boolean }[] };
  claimsCleared: { start: 2113 };
  carbons: { neverFighters: string[]; presentation: Record<string, "silent-slip" | "slip-on-stem" | "pinned-tag"> };
  finale: Finale;               // M3 consumes it; M1 extracts and validates it
};
type Cond =                     // every condition in the file; evaluated only by conditionMet()
  | { nodeWon: string } | { nodeNotWon: string } | { campaignComplete: string } | { flag: string }
  | { firstPageOfAct: true } | { pageIs: string } | { runFighterJunior: false } | { all: Cond[] } | { any: Cond[] };
type Box = { text: string; delivery?: "night_book" | "minutes" | "transcript" | "stage_direction"; speakerId?: string; requires?: Cond; draft?: boolean };
```

**3.2.1 `run`** (Ladder values from `content/field-test.json` where the roguelike note says "as on the Ladder"):
`startingHp 25`, `spareUniforms 1`, `rerollsPerRun 1`, `maxRerollsPerRun 2` (one more only from a Desk Item),
`offers 3`, `vendingHpCost 4`, `winHealShareOfLost 0.5`, `eliteHpBonus 5`, `deskItemCap 5`, `auditorFee 3`,
`dinnerHeal 12` (the Infirmary's), `dummyHeal 4`, `loanersPerPage 2`. Per act (in `acts[].bouts`):
`{ difficulty, opponentHp }`, proposed I student/22, II student/25, III certified/25, IV certified/28, V master/28,
VI master/30 (balance pass in M2 with `npm run balance`-style seeded sims; tune data only).

**3.2.2 `board`** (roguelike note wins over §5.1):

```ts
type BoardRules = {
  standard: { stretches: 4; risky: [4, 5]; safe: [5, 6] };   // a stretch forks into a short risky lane and a long safe lane
  short:    { stretches: 1; risky: [3, 3]; safe: [3, 3] };   // between Chapter 1 and Chapter 2 (§5.1 Short layout)
  spinner: [1, 3];
  lanes: {
    risky: { weights: Record<SpaceKind, number>; guarantee: { elite: 1 } };   // at least one elite per page on risky lanes
    safe:  { weights: Record<SpaceKind, number>; maxPerPage: { dinner: 1, auditor: 1, witness: 1 } };
  };
  mystery: { incident: number; encounter: number; find: number };            // what "?" resolves to, seeded
  eliteCarbon: { hpBonusFrom: "run.eliteHpBonus"; difficultySteps: 1 };
};
```

Proposed weights (tunable data): risky `encounter 4, tornPage 2, mystery 2, vending 1, elite 0 + guarantee`;
safe `dinner 2, dummy 2, lostFound 2, supply 2, witness 1, auditor 1, mystery 2, encounter 1, tornPage 1`.

**3.2.3 `acts[]`** (from §2, §3 openers, §5.5, §5.6, §6):

```ts
type Act = {
  id: "I" | "II" | "III" | "IV" | "V" | "VI";
  title: string;                 // "The Invoice in the Casserole Dish", ...
  question: string;              // "Why is help being billed?", ...
  board: string;                 // "The strip mall: kitchen, grocery, serving hatch, front desk"
  opener: Box;                   // the §3 act opener, verbatim, one box (always ends at the door upstairs)
  doorOpen: boolean;             // true only for VI (the map draws the ADMINISTRATOR door open)
  bouts: { difficulty: string; opponentHp: number };
  elites: { bossProfileId: string; stage: "rival" | "mini-boss" | "final-boss"; page: string; placement: Placement; reason: string; encounter: Encounter; eventId: string }[];  // 1, or 2 in Act VI
  keyObject: { corkId: string; campaign: string; at: Placement };   // §6 "What the Recruit finds"
  ruling: number;                // Interim Ruling index
};
```

Act elites (§5.5; the `page` is this plan's proposal for "placed once per act", canon checker to confirm; the stage is
the first stage the Profile's printed Stage Fit allows):

| Act | Boss (Profile) | Stage | Page and placement | Event |
|---|---|---|---|---|
| I | Snack-Fu 5000 (DDB-BPR-CORE-009) | rival | Carl's page (refunds as "instruction fees"), trunk stop before chapter 3 | EVT-07 |
| II | Sister Cinder (DDB-BPR-CORE-008) | mini-boss | C-07's page, trunk stop before chapter 3 (the Stop Signal follows the page) | EVT-02, EVT-19 |
| III | Captain Cone (DDB-BPR-CORE-002) | rival | **Inside Saturday** (Baron's page, before chapter 3), fixed by §5.4 | EVT-20 |
| IV | Madam Misdemeanor (DDB-BPR-CORE-007) | final-boss | Belt Collector's page, before chapter 3 | EVT-18 |
| V | Archive, Now Upright (DDB-BPR-CORE-001) | mini-boss | Lin's page, before chapter 3 (destruction order) | EVT-21 |
| VI | Chief Inspector Buffer (DDB-BPR-CORE-004) | rival | Lee's page, before chapter 3 | EVT-25 |
| VI | The Warranty Void (DDB-BPR-CORE-010) | final-boss | Joe's page, in the Opening of Room 6 (after The Closure Order) | EVT-26 |

Act VI has two named elites, so `elites` is an array; the check allows 1-2 per act. Each
`encounter` uses the shared Arsenal (no `arsenal` field: no new cards), two or three phases with story names, and
intents written from §5.5's one-line reasons; the intent and telegraph strings are new text, so they ship
`draft`-free only once the canon checker has read them (until then the encounter carries phases with `name` only and
one neutral intent per phase, e.g. `{ "id": "press", "name": "Pressing", "telegraph": "Winds up." }`).

**3.2.4 `campaigns[]`**, 41 entries in full order (§3 tables, checked against `campaign-briefs.json`):

```ts
type StoryCampaign = {
  id: string;                    // DDB-CHR-CORE-001
  act: Act["id"]; order: number; path: "key" | "side"; keyOrder?: number;
  title: string;                 // campaign title, for the map label (the dossier's title wins at runtime)
  pageStyle: string;             // §5.1 "styled after that fighter's paperwork": "recipe-card", "playbill", "test-log", ...
  tease: string; bridge: string; // fallbacks, §3 verbatim; the dossier's campaign.storyMode wins when present
  sideAngle?: string;            // side only, from the brief
  chapters: { nodeId: string; opponentId: string }[];   // copied from app/data/living-dojo, verified by the check
  clues: { caseFileId: string; nodeId: string }[];      // §3 "Clues: orange-dish @ 001-ch1" -> { "case-orange-dish", "001-chapter-1" }
  conditionalBridge?: Box[];     // none today; reserved for "if X is done" variants
};
```

**3.2.5 `encounters[]`**, §5.3 (32 cards; the retired *The Auditor's Terminal* is not included):

```ts
type EncounterCard = {
  id: string; act: Act["id"]; title: string; eventId: string;           // "EVT-17"
  text: Box[];                                                          // §5.3 "What happens", one or two boxes
  kind: "carbon-bout" | "friendly-spar" | "choice" | "heal" | "move" | "loaner" | "puzzle";
  carbonOf?: string | "random-eligible" | "run-fighter";                // the fighter copied
  excludedOnPage?: string;                                              // REQUIRED whenever carbonOf names a fighter
  availableAfter?: string; availableBefore?: string;                    // node ids
  requires?: Cond;                                                      // e.g. Duplicate You: { runFighterJunior: false }
  choices?: { label: string; effects: StoryEffects }[];                 // for "choice"
  win?: StoryEffects;                                                   // reward on a won bout, e.g. { corkboard: "torn-wx19-s4" }
};
```

Exact fields the check must see (from §5.3): Twelve-Minute Renewal `excludedOnPage DDB-CHR-CORE-006`; Inventory Tag
`DDB-CHR-CORE-031`; Sponsor Envelope `DDB-CHR-CORE-012`; Factory Reset `DDB-CHR-CORE-036`; Revoked! `DDB-CHR-CORE-035`;
Lights Out `DDB-CHR-CORE-008`; Three Playbills `availableBefore 002-chapter-3` (before Saturday); Another Lot
`carbonOf random-eligible, availableAfter 015-chapter-2`; Endless Shift `availableBefore 017-chapter-2`; Plumbing Issue
`availableAfter 017-chapter-3`; Duplicate You `carbonOf run-fighter, requires { runFighterJunior: false }`. Choice cards
(Salvage Trolley, Sponsor Envelope, Compulsory Interview, Finders Keepers?, Toll Booth, Wet Floor, Stop Card, Three
Playbills, Membership by Uniform, Cleanup Not Included, Mascot Head Crate, Carbon Offset) are `kind: "choice"`; their
effects use only the vocabulary below. Stop Card is a pre-bout choice ("Fight" or "Give the stop signal": skip the bout
for its reward), so no mid-bout concession rule is needed.

`StoryEffects` = the Ladder's `Effects` (`hp`, `maxHp`, `focus`, `spare`, `card: "market"`, `equipment: "random"`,
`shred: "starter"`, `copy: "added"`, `gamble`) plus story effects, all bookkeeping:
`move` (spaces, signed), `bout` (`{ carbonOf }` or `"friendly"`), `corkboard` (item id), `flag` (Night Book flag),
`witnessGratitude` (fighter id or `"page"`), `deskItem` (`"random"` or id), `loaner` (`"market"`), `skip: true`.

**3.2.6 `incidents[]`** (roguelike item 6): the Ladder's `IncidentConfig` shape plus `act`, `eventId`, `availableAfter?`
and `draft?`. M1 ships the §5.3 choice cards' incident form (they are already "a short story with a choice tied to an
event") and the check warns, not fails, while an act has fewer than three non-draft incidents. New incidents are a
writing task for the story workflow (P-8).

**3.2.7 `specialEvents[]`** (§5.4, all 17, key path):

```ts
type Placement =
  | { type: "prologue" }                              // Cold Open
  | { type: "afterPage"; campaign: string }           // "After Steve": an interlude stop on the act map between pages
  | { type: "beforeNode"; node: string }              // "Baron's page, before chapter 3": a trunk stop before the arena
  | { type: "afterNode"; node: string }               // "End of Act II (Clip ch3)"
  | { type: "duringNode"; node: string; when: "afterWin" }  // "Joe ch3, as the door opens"
  | { type: "actEnd"; act: Act["id"] };               // "End of Act I": before the Interim Ruling
type SpecialEvent = { id: string; act: "prologue" | Act["id"]; title: string; eventIds: string[]; placement: Placement;
  boxes: Box[]; choice?: { label: string; effects: StoryEffects }[]; elite?: true; awards?: { corkboard?: string[]; ruling?: number };
  maxBoxes?: number };  // 4, except "Entry. My Fourth Night": 7 short lines (§8.1)
```

Placements: Cold Open prologue; A Memo From Upstairs afterPage 033; The First Minutes actEnd I (ruling 1); Witness Line
afterPage 040; Stop Signal afterPage 007; Ducktape's Statement afterNode 026-chapter-3 (ruling 2); Saturday beforeNode
002-chapter-3 (`elite: true`, Captain Cone; the Witness offer reads `{ campaignComplete: DDB-CHR-CORE-009 }`); Do Not
Editorialize afterPage 028 (awards the private Night Book, exhibit 4); The Envelope actEnd III (ruling 3); Recoverable
Assets afterPage 034 (Board custody of the log, exhibit 5 stays pinned); The House actEnd IV (ruling 4; the Ronin box
`requires { campaignComplete: DDB-CHR-CORE-029 }`; the choice is shown and made by her, so `choice` has one option);
The Thousandth Filing afterPage 010 (Margo box `requires { campaignComplete: DDB-CHR-CORE-022 }`; sets the renewal date);
Unit 6 afterNode 038-chapter-3 (ruling 5); The Closure Order beforeNode 017-chapter-3; Entry. My Fourth Night duringNode
017-chapter-3 afterWin (the seven lines verbatim); Agency Property afterPage 017; Bob's Certificate beforeNode
014-chapter-3; Five Exhibits afterPage 030 (the Corkboard becomes the evidence folder).

Boxes: every quoted line in §5.4 is copied verbatim (the cassette and phone transcripts with `delivery: "transcript"`
and the "Cassette transcript:" prefix). Descriptive sentences are copied verbatim as Night Book boxes, split at sentence
boundaries to fit 240 characters; any box that needs words not in the doc is `draft: true` (P-8).

**3.2.8 `deskItems[]`** (roguelike item 4; effects only from what positions and run bookkeeping already support):

```ts
type DeskItem = { id: string; name: string; flavor: string; eventId: string; availableAfter: string;   // never spoils
  effect: { maxHp?: number; focus?: number; equipment?: "random" | string; healAfterWin?: number; rerolls?: number; spare?: number };
  draft?: boolean };
```

Starter list (names from the owner's note where canon allows, P-7; flavour lines are `draft` until checked):
the orange lid (`availableAfter 015-chapter-1`, +3 Max HP); a Thursday Dinner leftovers tub (`001-chapter-1`, heal 3
after each win); the Rebooter's backup drive (`036-chapter-3`, +1 reroll); a borrowed pen, courtesy of Mr. Kwon
(`040-chapter-3`, after Witness Line, +1 Focus at the start of each bout); Carl's PRICELESS sleeve (`006-chapter-3`,
start each bout with a random Equipment); the spare side key (`038-chapter-3`, +1 Spare Uniform, max one per run).
Cap `run.deskItemCap`; at the cap an elite drops a Locker Key (the Ladder's `eliteReward`) instead.

**3.2.9 `corkboard[]`, `record[]`, `rulings[]`**

```ts
type CorkItem = { id: string; kind: "clue" | "torn-page" | "letterhead" | "key-object" | "precedent" | "ruling" | "exhibit" | "prop";
  title: string; text: Box[]; availableAfter?: string; act?: Act["id"]; exhibit?: 1 | 2 | 3 | 4 | 5; slidesTogether?: string; draft?: boolean };
type RecordLine = { line: 1 | 2 | 3 | 4 | 5 | 6; text: string; added: Placement; struckBy: number };   // ruling 1-6
type Ruling = { n: 1 | 2 | 3 | 4 | 5 | 6; title: string; findings: string[]; struckLine: number; annex: { campaign: string; precedent: string }[] };
```

- Record lines (§2, §3): 1 "Instructor credential (black belt), issued in error." afterPage 033; 2 "Equipment: field
  clerk, one unit." afterPage 040; 3 "Compulsory interview: one hour, billable." afterPage 028; 4 "Lot 22: one white belt
  (revocable)." afterNode 015-chapter-2; 5 "Duplicate enrollment: the Recruit (Form A), the Recruit (Form B)." afterPage
  003; 6 "Registered party, assignable under cl. 12." afterPage 038 (struck only by ruling 6, at the finale).
- Rulings (§2): titles and on-screen findings verbatim, one sentence each (ruling 2 has two findings: persons not
  property, and the stop signal with the Retreat's cancellation). Annex precedents from the side rows of §3 (Kixalot,
  Nerfhammer, Crane, Knuckleton's sentence, ...).
- Key objects (§6): I mustard receipt (Carl), II the Administrator's stamp (C-07), III the press release (Pete), IV the
  orange lid (Panda), V the adjuster's sleeve in the lobby photograph (Monk), VI the maintenance slip (Joe, Room 6's
  tray). Placement defaults to `afterPage`; the check warns that each `at` should be confirmed against the rewritten
  chapter scripts.
- Exhibits (§5.7): 1 the insurer's original WX-19 (Gramma's page), 2 what survives of the Roof Rider (Doodle's scorched
  page), 3 the maintenance slip, 4 the private Night Book (Do Not Editorialize), 5 the Rebooter's transaction log.
- Letterheads (§3 rows 9, 19 and the Act IV catalogue): four props with `slidesTogether: "claims-catalogue"`; the slide
  happens at Belt Collector's page (fades with reduced motion, §8).
- Torn Pages: the five documents (EVT-08 to EVT-11, EVT-14). M1 ships the ones whose words story-mode.md gives (the
  invoice citation "WX-19 §4", the renewal clause, the register lot line, the slip from Plumbing Issue, the three playbill
  pages are `draft` titles), each with `availableAfter` so a Torn Page "only ever shows what the player has already
  learned". A Torn Page space with no eligible page this act becomes a "?" space (generator rule).

**3.2.10 The running gags** (§5.6, verbatim):
- `thursdayDinner[]`: `{ act | "coda", when: Cond, lines: Box[] }`: I any page; II `{ nodeNotWon: 026-chapter-3 }`;
  III `{ firstPageOfAct: true }` then III later pages; IV `{ nodeWon: 034-chapter-1 }`; V any; VI `{ pageIs:
  DDB-CHR-CORE-030 }`; Act VI pages before Gramma's testimony get the "opposite ends" note (`{ nodeNotWon:
  014-chapter-3 }` on an Act VI entry); no exchange on Clip's page after `026-chapter-3`. A Dinner space with no matching exchange still heals and shows the note.
- `auditor[]`: `{ act, availableAfter?, line }`, I-VI and finale; IV has the Lot line `availableAfter 015-chapter-2`
  and the "Stocktaking week!" line `{ pageIs: DDB-CHR-CORE-015, nodeNotWon: 015-chapter-2 }`; VI `availableAfter
  017-chapter-3` only, so no Auditor space is dealt on Act VI pages before Room 6 opens.
- `dummy[]`: one per act and the finale, from §5.6's list; the list gives situations, not lines, so each is `draft`
  until written; the Dummy space still heals without a line.
- `witnesses`: `{ sources: ["campaign-fighter", "chapter-opponents"], perPage: 1, assists: ["focus", "loaner"],
  focus: 1, loaner: "market", line: "ally_intro" }`.
- `nightBook.flags`: `one-hp-win`, `third-retry`, `returned-belt`, `declined-interview`, `witness-helped`,
  `borrowed-pen`, `side-testimony-played`, `outtake` (§6), each as `{ id, label }` (the label is what the Night Book
  prints). `tallyFlag`: the flag the Night Book counts (`borrowed-pen`). `callbacks`: the one sample line from §8 plus
  `draft` entries. `finale.speakerId` names who speaks Clipwell's claims and contest.
- `carbons`: `neverFighters` = every dossier with `junior: true` (today DDB-CHR-CORE-018); `presentation`: Mimen
  (024) and the squirrels (037) `silent-slip`, Davey (040) `slip-on-stem`, Bobby (031) `pinned-tag` (§5.3). The check
  derives the junior set from the dossiers so the data cannot drift.

**3.2.11 `finale`** (§5.7, consumed in M3): `claims[]` `{ id, claim, exhibit, ruling, extraLine? }` (Lin's line on the
diary claim), `wrongLine: "That is a lid."` plus a generic dry line for non-lid exhibits (`draft`), `boss:
{ bossProfileId: DDB-BPR-CORE-005, stage: "mini-boss", encounter: { phases: Enrollment, Late Fees, Termination Notice } }`,
`victory: Box[]`, `signature: "My name is Ida Holloway. I was there. Every night."`, `coda: { image, line }[4]`
(roofers, the tarp, Ida in the empty chair, mustard on the side), `postCredits: Box[]` (§5.7 list), `fullRuling`
(from BIBLE EVT-28, extracted in M3).

### 3.3 The check: `scripts/story/story-mode-check.mjs`

`storyModeProblems(data, context)` where `context` is loaded by the CLI and the test from: `app/data/living-dojo/
fighters/*.json` (node ids, opponents, `junior`, `delivery`), `app/data/living-dojo/archive.json` (case files and
evidence nodes), `app/data/cards.json` (Characters, Boss Profiles and their Stage Fit), `docs/story/events.json` (event
ids), `docs/story/campaign-briefs.json` (`storyMode`), and `validateEncounter` from `engine/bosses/boss-encounter.mjs`.

Errors (fail):
1. 41 campaigns; 24 `key` with `keyOrder` 1-24 in order; 17 `side`; full order 1-41; per campaign `act`, `order`,
   `path`, `keyOrder` equal the brief's `storyMode` (D-16 drift detector).
2. Every campaign id is a Character with a dossier; `chapters` equal the dossier's nodes and opponents.
3. Every node id anywhere (`availableAfter`, `availableBefore`, placements, `Cond`, clues, record placements) is a real
   node; every `campaign` in a placement is a Story Mode campaign in the stated act.
4. Every `eventId`/`eventIds` is in `events.json`.
5. Every clue's `caseFileId` exists and lists that node as an evidence node.
6. Every encounter that names a fighter in `carbonOf` has `excludedOnPage` equal to it; no `carbonOf` is in
   `carbons.neverFighters`; `neverFighters` equals the dossiers' junior set; Duplicate You requires a non-junior run
   fighter.
7. Every Boss Profile id is a `Boss Profile` card whose Stage Fit includes the stated stage; Clipwell, Foldwell and
   Leasehold appear only in `finale` and post-credits; every encounter passes `validateEncounter`.
8. Budgets (§8.1): box text ≤ 240 characters; tease ≤ 120; bridge and act opener exactly one box; special events ≤ 4
   boxes (`maxBoxes: 7` allowed only on Entry. My Fourth Night); one finding sentence per ruling line.
9. Effects use only the `StoryEffects` vocabulary; every `corkboard`/`deskItem` reference resolves; Desk Item
   `availableAfter` is in its act or earlier.
10. Six record lines, six rulings, `struckBy` and `struckLine` agree; five claims, each naming an exhibit 1-5 that
    exists on the Corkboard.
11. One act opener per act; Thursday Dinner covers I-VI and the coda; Auditor covers I-VI and the finale.
12. No text in capitals spoken by the Auditor or Clipwell (BIBLE §2: neither ever shouts); no profanity (reuse the
    word list idea from `scripts/story/story-campaigns.mjs` by reading its export, not editing it).

Warnings (print, do not fail): `draft` items, acts with fewer than three dealable incidents, key-object placements not
yet confirmed, Torn Page pools under two per act.

### 3.4 Shared run helpers: `app/ladder/run-kit.ts`

Extract, do not copy, from `app/ladder/ladder-run.ts` (and the FNV seed from `app/today/quarterly-review.ts`). Before touching
`field-test.ts`, write `tests/fixtures/ladder-offers.json` with a throwaway script: for seeds 1-40, every stop's
`offersFor`, `incidentFor`, `opponentFor`, `eliteReward`, `boutSetup` and `endingFor`. The parity test must pass
unchanged after the extraction.

```ts
export type RunKit = { hp: number; maxHp: number; added: string[]; removed: string[]; focus: number; equipment: string[];
  spares: number; rerolls: number; rerolled: Record<string, number>; picks: string[] };
export const stepRng: (seed: number, step: number, salt?: number) => Rng;       // the exact math of field-test rngFor
export const keyedRng: (seed: number, key: string, salt?: number) => Rng;       // stepRng(seed, seedFromText(key), salt)
export const seedFromText: (text: string) => number;                            // FNV-1a, moved from quarterly-review.ts
export const STARTER_DECK: string[]; export const marketFor: (edition: Edition) => Card[]; export const equipmentFor: (edition: Edition) => Card[];
export const cardName: (catalogId: string) => string;
export const shreddable: (kit: Pick<RunKit, "removed">) => string[];
export const pickWeighted: <T extends { weight: number }>(rng: Rng, items: T[], count: number) => T[];
export const dealFinds / dealCardOffers / takeOfferInto(kit, offer) / canAfford / rerollsLeft / spendReroll(kit, key) / grantReroll;
export type Effects; export type Dealt; export const dealEffects / describeEffects / applyEffects;   // incident effects
export const afterBout: (kit: RunKit, r: { won: boolean; hpAfter: number }, rules: { winHealShareOfLost: number }) => { kit: RunKit; outcome: "won" | "spare" | "out" };
export const seatPosition: (kit: RunKit, extra?: { focus?: number; deck?: string[] }) => SeatPosition;   // redeal: true
```

`marketFor("first-printing")` is today's `MARKET`; `marketFor("second-printing")` reads the runtime pack's cards that
run (`content/editions/second-printing/runtime.json`), so the run-kit is edition-aware even while P-4 keeps runs on the
First Printing. `field-test.ts` keeps `FieldRun`, its stop index and every export; its internals call the kit. Its
`rngFor(run, stop, salt)` becomes `stepRng(run.seed, stop, salt)`.

### 3.5 The run and story module: `app/story-mode.ts`

Pure and framework-free (Node tests import it). It owns two kinds of state: **story** (never lost) and **run** (one act).

```ts
export type StoryPath = "key" | "full"; export type BoardLength = "standard" | "short";
export type SpaceKind = "chapter" | "special" | "act-elite" | "key-object" | "fork" | "encounter" | "elite" | "torn-page"
  | "witness" | "dinner" | "lost-found" | "vending" | "supply" | "auditor" | "dummy" | "mystery"
  | "tease" | "opening" | "ending" | "post-credits" | "bridge";
export type Space = { id: string; kind: SpaceKind; stop: boolean; lane?: "risky" | "safe"; nodeId?: string; ref?: string };
export type Segment = { trunk: Space[] } | { fork: { risky: Space[]; safe: Space[] } };
export type PageBoard = { campaignId: string; length: BoardLength; segments: Segment[] };
export type Peg = { segment: number; lane?: "risky" | "safe"; index: number };

export type StoryProgress = {                     // carried across the whole of Story Mode (§6)
  corkboard: string[]; recordAdded: number[]; actsFiled: Act["id"][]; witnessesHelped: string[];
  nightBook: { flags: string[]; seenScenes: string[]; outtakes: string[] }; gratitude: string[];
  finale: { presented: Record<string, number>; bossWon: boolean; codaSeen: boolean };
};
export type Pending =
  | { kind: "spin" } | { kind: "fork" } | { kind: "scene"; sceneId: string }
  | { kind: "offers"; reason: "find" | "card-pick" | "vending" | "supply" | "lost-found" }
  | { kind: "incident"; id: string } | { kind: "bout"; spaceId: string; attempt: number }
  | { kind: "chapter"; nodeId: string } | { kind: "witness" } | { kind: "auditor" } | { kind: "ruling"; n: number };
export type StoryRun = RunKit & {
  version: 1; plan: number; id: string; seed: number; act: Act["id"]; edition: Edition; fighterId: string;
  replay: boolean; page: string; board: PageBoard; peg: Peg; spins: number; resolved: string[];
  deskItems: string[]; loaners: string[]; witness: { page: string; id: string; assist: "focus" | "loaner"; used: boolean } | null;
  eventsSeen: string[]; encountersSeen: string[]; bouts: { key: string; won: boolean; hpAfter: number; attempt: number }[];
  pending: Pending | null; status: "active" | "out" | "filed"; notice?: { title: string; text: string };
};
export type StorySave = { version: 1; plan: number; settings: { path: StoryPath; length: BoardLength }; story: StoryProgress; run: StoryRun | null };
/** What the module reads from the rest of the game: never written by it. */
export type Facts = { won: (nodeId: string) => boolean; complete: (campaignId: string) => boolean; fundamentalsPassed: boolean; junior: (fighterId: string) => boolean };
```

Functions (each with tests, 3.7):

| Function | Does |
|---|---|
| `campaignOrder(path)` | The 24 key ids or all 41, in order, grouped by act |
| `sideUnlocked(id, facts)` | A side testimony is open once the nearest key campaign before it in full order is complete (Bobby and the squirrels: Karen's) |
| `nextPage(save, facts)` | The page to play: the first unfinished campaign of the current act on the chosen path; key path never requires sides |
| `actState(act, save, facts)` | `locked` / `open` / `ruling-due` / `filed`; ruling due when every key campaign of the act is complete |
| `newStoryRun(act, fighterId, seed, edition, rules)` | Starter deck, `startingHp`, spare, reroll, Desk Items empty; `board = buildPage(...)` for the act's next page |
| `buildPage(campaignId, length, seed, facts, run)` | Standard: tease, opening, stretch, ch1, stretch, ch2, stretch, ch3, stretch, ending, post-credits, bridge; Short: tease, opening, ch1, stretch, ch2, ch3, ending, bridge. Each stretch = a fork stop then `{ fork: { risky, safe } }` with lengths from `board`, drawn by `pickWeighted` from `keyedRng(seed, campaignId + ":" + stretch)`; risky lanes guarantee one elite per page; placed beats (`beforeNode`, `duringNode`, act elites, key objects, record-line pickups) go on the trunk at both lengths; spaces whose data is not available (no Auditor line, no eligible Torn Page) are re-dealt as "?" |
| `spin(run)` | `1 + floor(rng * 3)` from `keyedRng(seed, page + ":spin", spins)`; `spins + 1` |
| `move(run, steps)` | Advances the peg one space at a time; stops early on any `stop: true` space (fork, chapter, special, act elite, key object); the landing space sets `pending`; passed spaces are not resolved |
| `chooseLane(run, lane)` | At a fork |
| `resolveMystery(run, space)` | Seeded to incident / encounter / find by `board.mystery` |
| `drawEncounter(run, facts)` | From the act's deck: not seen this run (reshuffle when exhausted), `availableAfter` won, `availableBefore` not won, not `excludedOnPage` this page, `requires` met, no junior Carbon; `random-eligible` picks a non-junior fighter other than the page's own |
| `encounterSetup(run, space, facts)` | Quick Duel launch data: `{ mode: "quick-duel", fighterId, opponentId, seed, difficulty, table, position: { seats: [seatPosition(run, witnessAssist), { hp, maxHp }] }, event: { kind: "story-mode", id: boutKey } }`; Senior Carbon elites add `eliteHpBonus` and one difficulty step |
| `eliteSetup(run, elite, corner)` | Boss Blitz launch data (M2 wires the engine option): `{ mode: "dojo-drama", team: corner, bossProfiles: [id], bossStages: [stage], encounters: [encounter], position }` |
| `cornerFor(run, save, facts)` | Run fighter, then Witnesses the player picked, then the page's fighter, then the previous page's fighter (three distinct Characters, the Boss Blitz roster size) |
| `recordStoryBout(run, story, { key, attempt, won, hpAfter })` | Once per attempt (same guard as the Ladder's `recordBout`); win: `afterBout`, `pending: offers card-pick`, elite adds a Desk Item (or a Locker Key at the cap), flags `one-hp-win`, `third-retry`; loss: spare, or `status: "out"` and an Outtake id |
| `restartFromCheckpoint(save, facts, seed)` | P-6: a fresh run on the same page from its last won chapter; story untouched |
| `syncChapters(run, facts)` | A `chapter` pending whose node is won resolves and moves on; nothing else ever files a chapter |
| `takeStoryOffer`, `rerollStoryOffers`, `chooseStoryIncident`, `passSpace` | Thin wrappers over the run-kit with story effects (`move`, `corkboard`, `flag`, `deskItem`, `loaner`, `witnessGratitude`) |
| `callWitness(run, story, facts, id, assist)` | Once per page; available Witnesses = completed campaigns' fighters and their chapter opponents; applies to the next bout only |
| `scenesFor(space, run, save, facts)` | The Box[] for a space (tease, bridge, opener, dinner exchange, Auditor line, Dummy line, Torn Page, special event), each filtered by `requires`; the dossier's `campaign.storyMode` overrides the tease/bridge fallback |
| `pinToCorkboard`, `addRecordLine`, `fileRuling(save, n)` | Story mutations; `fileRuling` strikes its line, pins the ruling, adds the act to `actsFiled`, ends the run (`status: "filed"`) |
| `claimsCleared(save, facts, path)` | `round(2113 * (1 - wonOnPath / chaptersOnPath))`, at least 1 until the finale is won, then 0 (cosmetic) |
| `doorState(act)` | `locked` for I-V, `open` for VI (data `doorOpen`) |
| `replayAct(act, ...)` | A fresh run over a filed act (`replay: true`): chapter spaces offer Replay or Move on; story already filed |

### 3.6 Save: `app/story-mode-store.ts`

Key `paper-fu:paper-fu-story-mode-v1`, one JSON object `StorySave`. `parseStorySave(raw)` mirrors
`parseLivingSave`: tolerates partial or corrupt data field by field; `version !== 1` gives an empty save; a run whose
`plan` differs from `STORY.plan` is dropped while `story` and `settings` are kept (the player restarts the page from its
checkpoint). `readStorySave`, `writeStorySave(next)` (try/catch around storage), `useStorySave()` with
`useSyncExternalStore`, exactly the `living-dojo.ts` store pattern. Chapter progress is never duplicated here.
`app/story-mode-status.ts` reads the same key cheaply: `{ active: { act, page, hp, maxHp } | null, actsFiled,
awaitingChapter: nodeId | null }`.

### 3.7 Tests

`tests/ladder/run-kit.test.mjs`
- Ladder parity: every value in `tests/fixtures/ladder-offers.json` is reproduced after the extraction.
- `seedFromText` gives the Quarterly Review's existing week seeds; `afterBout` win heal, spare, out; `seatPosition`
  builds a session whose HP, Max HP, Focus, Equipment and deck match (EngineSession, as `field-test.test.mjs` does).

`tests/story/story-mode-data.test.mjs`
- `storyModeProblems(data, context).errors` is empty for the shipped file.
- One negative test per error rule (a copy of the data with a broken field produces that exact error).

`tests/story-mode-run.test.mjs`
- Determinism: same seed, same board, spins, encounters, offers and incidents; another seed differs.
- Standard pages: four stretches, risky 4-5 and safe 5-6, one elite guaranteed per page on risky lanes, at most one
  Dinner/Auditor/Witness per page; Short pages: one stretch of 3; every placed beat present at both lengths.
- Movement: spinner within 1-3; a 3 stops at a fork or chapter in between; landing sets the right `pending`.
- Encounter rules: no Carbon of the page's own fighter, no junior Carbon, availability windows, Duplicate You absent for a
  junior run fighter, `random-eligible` never the page's fighter.
- Bout setup builds a real `EngineSession` with the run's HP and deck; Senior Carbon has +5 HP and one difficulty step.
- Bookkeeping: win then card pick; elite then Desk Item; cap then Locker Key; spare then retry at half HP; out then
  `restartFromCheckpoint` keeps chapters, Corkboard, record and flags, and resets deck, HP and Desk Items.
- Chapters: a won node in `Facts` resolves the chapter space; nothing in the module writes chapter progress.
- Witnesses: unavailable before completion; once per page; applied to the next bout only.
- Side unlocks; key path order (24) and full order (41); `actState` and `fileRuling` (record line struck, ruling pinned,
  run filed, next act starts a fresh run); Act VI door open.
- Conditions: Auditor IV before and after 015-chapter-2; Dinner II before and after 026-chapter-3; The House's Ronin box.
- Save: round trip; wrong version; older plan drops the run but keeps the story; corrupt fields.
- `claimsCleared` 2113 at the start, 0 only after the finale.

**M1 done when** `npm run story:check` prints no errors, `npm test` and `npm run build` pass, the Ladder's tests and
parity snapshot pass unchanged, and `docs/owner-decisions.md` has a row for M1 listing the `draft` counts.

### 3.8 As built (M1, Dec 6): where the build differs from 3.1-3.7, and why

M1 shipped as planned (decision 217). These are the deviations; M2 builds on them.

| Plan said | Built | Why |
|---|---|---|
| `seedFromText`, `stepRng`, `keyedRng` in `app/ladder/run-kit.ts` | In `app/ladder/run-seeds.ts` (re-exported by `run-kit.ts`) | The Quarterly Review is on Home; importing the run kit there would pull both printings' card data into the Home bundle |
| Profanity list read from `scripts/story/story-campaigns.mjs`'s export | A copy of the same pattern in `scripts/story/story-mode-check.mjs` | It is not exported, and that file belongs to the campaign workflow (ground rules) |
| `Box.delivery`: night_book, minutes, transcript, stage_direction | Adds `spoken` (with `speakerId`) for Thursday Dinner and Lin's finale line; §5.4's third-person descriptions ship as `stage_direction`, quoted narrator lines as `night_book` | The descriptions are not in her first-person voice; marking them as stage directions keeps them verbatim and honest until the story workflow rewrites them |
| `incidents[]` holds the choice cards' incident form | `incidents[]` ships empty; the incident pool is the act's `choice`/`puzzle` encounter cards plus `incidents[]` | No duplicated text; new Office Incidents are added to `incidents[]` as data |
| Encounter kinds without `scene`; effects only on choices | Kind `scene` (Not Store-Bought, Deposit Withheld, Margin Doodle, Plumbing Issue, The Lid) and an `effects` field; every non-bout card plays as an incident with one choice, "Carry on" | One flow for heal, move, loaner and scene cards |
| §5.3 has 32 cards; 17 special events | 34 cards (the table's count); 18 special events (17 plus the Cold Open) | Counted from the doc |
| Lane `weights` keyed `tornPage`, `lostFound` | Keyed by `SpaceKind` (`torn-page`, `lost-found`) | One vocabulary |
| Record-line pickups as trunk spaces | Record lines, Corkboard items with a new `pinnedAt` placement and special events' `awards` are filed by `syncStory(story, facts)` from the chapters won, wherever they were won (Story Mode or the Campaigns home); key objects are trunk stops after the ending; `afterPage` special events are trunk stops after the bridge | Story is never gated by where a chapter was played; the act map can still draw `afterPage` events as interludes |
| `StoryProgress` | Adds `rulingsFiled` (struck lines and pinned rulings are derived from it); clues are derived from won nodes | No second copy of chapter progress |
| `StoryRun`, `Pending` | `StoryRun` adds `path`, `pagesPlayed` (for `firstPageOfAct`) and `dealt` (what each space was dealt on landing, so it stays stable while facts change); `Pending` adds `spaceId` on offers and incidents, and `page-done` | Determinism and resumable saves |
| `move(run, steps)`, `passSpace(run)` | `move`, `passSpace`, `chooseStoryIncident` also take `story` and `facts`; `placePeg` puts the peg on a space (seeded saves, tests); `finishPage` and `startPage` move between pages | Landing deals content that depends on the chapters won |
| Supply Closet | Deals up to three starter cards to shred | Roguelike item 3 ("the Supply Closet space shreds a card") |
| `actState` | Act I is `locked` until The Fundamentals is passed | The Prologue's Fundamentals stop |
| Witness assists | `callWitness` works anywhere on a page, once; the Witness space prompts the call | P-5 and roguelike item 8 together |
| `app/story-mode-status.ts` checks the run's plan against the data | Checks it against `STORY_MODE_PLAN`, a copy of the data's `plan` in that file; a test fails when the two differ | Keeps the status reader free of the 125 KB data file, and Home, Play and the chapter result never show a run Story Mode will drop |
| Edition policy note | `story-mode` activity, rule `player`; `runEdition(player, policy)` asks in the `dojo-drama` mode, and `newStoryRun` takes the player's printing (`printing`), never an edition | P-4: a caller cannot hand a run the Quick Duel printing |

**Review fixes (M1, Dec 6).** These change the as-built rows above; M2 builds on them.

| Area | Built | Why |
|---|---|---|
| Act progress | `StoryProgress.pagesFiled` (filled by `finishPage`, not in a replay). `nextPage` deals the first page of the act not filed on the board; `actState` is `ruling-due` once the act's key pages are filed. `facts.complete` still drives side unlocks, Witnesses, record lines and the Corkboard | A player who finished campaigns on the Campaigns home still plays every page: its forks, elites (the act elite once per act), special scenes, Desk Items and picks |
| Chapters already won | A chapter space whose node is won resolves as soon as the peg lands on it (outside a replay, which still offers it); `syncChapters` handles chapters won while the board waits | Same reason |
| Checkpoints (P-6) | `restartFromCheckpoint` restarts from the last chapter the run had passed on that page (matched by node), not the last chapter won anywhere | A chapter won elsewhere is not a checkpoint the board never reached, and would skip the page's elite |
| `fileRuling(save, n, facts)` | Unchanged save unless `actState` is `ruling-due` | Rulings in order, record lines struck only after they are added |
| `newStoryRun` | Null for a locked act, for a filed act unless `replay`, and for a page of another act | Act knowledge boundaries hold in the module, not only in the UI |
| `incidents[]` | `incidentCards(act)` (story-mode-data) is the act's choice and puzzle cards plus `incidents[]` normalized to the card shape (`text` may be a string or boxes); `storyCard(id)` looks up both. Same `availableAfter` and `draft` filters | Incidents added as data are dealt without a code change |
| A step back (Toll Booth, Wet Floor) | The peg goes back with a spin pending; the space it lands on is not dealt or run again (`passSpace` ignores a spin) | No free Thursday Dinner from a toll |
| Supply Closet, rerolls | `dealShredOffers` and `offerRng(seed, key, times, salt)` live in `app/ladder/run-kit.ts`, used by both modes (the Ladder's numbers are unchanged); a Desk Item's rerolls go through `grantReroll` and `run.maxRerollsPerRun` | One copy of each rule |
| The card pick after a win | Three cards only (roguelike item 3, "pick one of three cards"); finds come from "?" spaces | §4.4 says "three Ladder finds"; the roguelike doc wins for the run |
| Rewards on cards | Inventory Tag, Carbon Offset and Twelve-Minute Renewal carry the `availableAfter` of the Corkboard item they award; `story:check` errors when a card can be drawn before its reward is learnable | A win that pins nothing is a broken promise |
| The orange lid Desk Item | `availableAfter` moved from 015-chapter-1 to 034-chapter-1 | Act IV's key object is picked up by hand after Panda's page; an elite on Panda's own page must not hand it over first. Canon question for the owner next to P-7: should the lid be a Desk Item at all |
| Night Book flags | `borrowed-pen` is set by the Desk Item's data `flag`. `third-retry` is the third time the player goes back in after a loss on one page (a Spare Uniform or a knockout, which restarts the page), counted in `StoryProgress.retries` by page | Every flag in `nightBook.flags` can now be set |
| Witnesses | `witnesses.perPage` is read (calls counted in `StoryRun.witnessCalls`). A special event's `witnessOffer` (Saturday) asks for a Witness after its scene when the condition holds and a call is left; declining passes on. An `actEnd` event's `choice` (The House) is returned by `actEndScenes` for M2's act-end flow to show | Data no longer ignored |
| Corners and opponents | `cornerFor` fills from the run fighter, picked Witnesses, the page's fighter, the previous page's (this run, else the previous page on the path if finished) and available Witnesses, and may return fewer than three (M2 asks the player). `opponentAt` returns null, not a fixed fighter, when nobody is eligible; `encounterSetup` is then null | No unmet or unowned fighter in a corner, no hidden fallback ID |
| Modules | `app/story-mode.ts` (acts, pages, movement, offers, incidents, scenes, Witnesses) re-exports `app/story-board-gen.ts` (board and what a page can deal), `app/story-bouts.ts` (opponents, launches, results) and `app/story-run-state.ts` (shared bookkeeping); shapes in `app/story-mode-types.ts` | One reason to change per module |
| Save | `parseRun` keeps a run only when its edition, path and board are well formed and the peg stands on a space; a pending missing its fields or pointing off the board becomes a spin; spares, rerolls, `rerolled`, the Witness and `witnessCalls` are checked field by field. `storyOffers` returns `[]` for an unknown reason | A corrupt save never crashes the board |
| Second Printing in the run kit | `app/ladder/run-kit.ts` still imports the Second Printing runtime pack statically: every chunk that loads it (field-test-page, quick-duel-table) already loads that pack through `app/mat/engine-session.ts` (checked in the build output) | No extra download for the Ladder |

## 4. M2: board UI

Goal: Acts I-VI playable inside `#campaigns/story`, mobile first, both themes, keyboard, reduced motion.

### 4.1 Step 1: engine and plumbing (small, first, its own tests)

- `engine/boss-blitz.mjs`: setup option `stagePlan` (stage ids from the dojo-drama definition, in ladder order,
  non-empty, no repeats; default all). `chooseProfiles` checks requested Profiles against the planned stages; the random
  ladder is still drawn first so the RNG stream is unchanged; `loadStage` walks the plan; the last planned stage is the
  final stage; the plan is recorded in `setup` so saves and replays rebuild it. No rule changes.
- `tests/boss-blitz-engine.test.mjs`: with no plan the event stream is identical to today (the pattern
  `tests/engine/boss-encounter.test.mjs` already uses); a `["mini-boss"]` plan plays one stage and the players win on it; a
  saved single-stage game replays.
- `app/mat/engine-session.ts`: `SessionSetup.bossStages?` and `encounters?` pass to `createModeGame`.
  `app/play/launch-queue.ts` `LaunchRequest` and `app/mat/match-table.tsx` `QuickDuelStart` carry them (optional fields
  only; `app/play/play-setup.tsx` passes the launch through untouched).
- `app/result/match-events.ts`: `"story-mode": { label: "Story Mode", pays: true, banter: "campaign" }`.
  `app/result/match-verdicts.tsx`: `"story-mode": StoryModeVerdict`. A Boss Blitz win is `game.winner !== bossSeat`; `hpAfter`
  is seat 0's HP if the run fighter (roster slot 0) is still standing, else 1 ("carried out by the corner").

### 4.2 Routing

> Superseded (Dec 7, owner decision 225): the Campaigns home and its fighter sheets are retired. Every `#campaigns`
> address is Story Mode now; `#campaigns/<fighterId>` opens the act holding that fighter's page when it is open, and
> the shell mounts `app/story-mode-page.tsx` directly. The text below is the M2 history.

`app/shell/routing.ts`: `{ page: "campaigns"; fighterId?: string; story?: { act?: Act["id"] } }`. `#campaigns/story` opens
Story Mode home, `#campaigns/story/ii` an act map. `parseRoute` checks `parts[0] === "story"` before the fighter id;
`serializeRoute` writes it back. `tests/shell/site-routing.test.mjs`: both directions, and `#campaigns/<fighter>` unchanged.
`app/shell/companion-app.tsx` passes `story` to `CampaignsPage`, which lazy-loads `app/story-mode-page.tsx` (the campaigns
grid stays light) and renders it instead of the grid when `story` is set. `aria-current` stays on Campaigns in the nav.

### 4.3 Files

| File | Component(s) | Notes |
|---|---|---|
| `app/campaigns-page.tsx` | `StoryModeCard` rewritten | Not "Coming soon": act progress (row of 41 stops kept, now key/side shaped), "Begin Story Mode" or "Continue: Act II, Mr. Clip's page, 18/28 HP", and "Open Story Mode" |
| `app/story-mode-page.tsx` | `StoryModeHome`, `ActMap`, `PageView` switcher | Home: cold open (first visit), path toggle (Key path · 24 / Full order · 41) and board length (Standard / Short) as two radio groups, act list, Night Book link (M3), Claims Cleared counter |
| `app/story-act-map.tsx` | `ActMap` | The act's pages as a printed path through the building (§5.1), key pages on the trunk, side pages as branches with their unlock state, interlude stops between pages for `afterPage` special events, the ADMINISTRATOR door drawn at the top (open in Act VI), the act opener as the map's caption, the Interim Ruling at the end; `PageTabs`/`usePager` to swipe between acts |
| `app/story-board.tsx` | `PageBoard`, `Peg`, `Spinner`, `ForkChoice` | Segments as a winding path (the `ladder-path` pattern); the Recruit's peg is the avatar (`AVATAR_IMAGES[readUserPreferences().avatar]`) in the `ladder-token` style; forks show both lanes with a one-line forecast ("Short and risky: 4 spaces, an elite" / "Long and safe: 6 spaces, Thursday Dinner"); page styled with the campaign's `pageStyle` |
| `app/story-space.tsx` | `SpaceScreen` | One screen per `pending.kind`: offers (`OfferCard`), incidents (`IncidentChoices`), bouts (face-off with `useFaceOffBanter` and "Fight"), chapter ("Play chapter N" through `ChapterLauncher`), Witness picker, Auditor (pay the fee or contest), Dinner/Dummy (heal, line), Torn Page (the torn paper itself), key object ("Pick it up": the player's own hand) |
| `app/story-run-panel.tsx` | `StoryRunPanel` | Wraps `RunKitPanel` (extracted from the Ladder's `Kit`) plus Desk Items, Spare Uniform, rerolls, loaners for this page, Witness call left |
| `app/ladder/run-kit-panel.tsx`, `app/ladder/run-offers.tsx` | `RunKitPanel`, `OfferCard`, `IncidentChoices` | Extracted from `app/ladder/ladder-page.tsx`; the Ladder imports them |
| `app/story-scenes.ts` | `boxesToScript(boxes, label)` | Box[] to `StoryScript` (narration beats with `delivery`, `speakerName` for the Auditor and "Cassette transcript" lines); every scene plays in the existing `StoryScene` |
| `app/story-drawers.tsx` | `CorkboardDrawer`, `RecordDrawer`, `DeckDrawer` | `DetailModal` (accent `gold`/`red`); Corkboard grouped by kind with exhibits marked; the Record as the Recruit's registration card with struck lines (`<del>` plus visible "Struck by Interim Ruling N" text, not colour alone); one tap from the run panel and the act map |
| `app/story-mode-verdict.tsx` | `StoryModeVerdict` | Files the bout into the run once (the `FieldTestVerdict` pattern), then "Back to the board" |
| `app/story-runner.tsx` | `StoryVerdict` | One added button: "Back to the Story Mode board" when `storyModeStatus().awaitingChapter === nodeId` |
| `app/story-mode.css` | | Tokens only; `@media (prefers-reduced-motion: reduce)` and `:root[data-motion="reduced"]` remove the peg hop, the spinner spin and the letterhead slide (fade instead), as `ladder-map.css` does |

### 4.4 Flows

- **Entry.** First visit: Cold Open scene (prologue), then the Fundamentals stop: passed (`readFundamentals()`) files
  at once, else "Take The Fundamentals" goes to `#fundamentals` and Story Mode resumes on return. Then Act I: pick the
  run fighter (P-1), and the act opener plays over the map.
- **A page.** Tease scene, opening (the campaign's own `opening`, first time only, as `chapterIntro(withOpening)` does),
  then the board. Spin, move, resolve, repeat. Chapter spaces launch `ChapterLauncher`; on return `syncChapters` moves the
  peg on. After chapter 3: ending and post-credits (`campaignOutro`, post-credits optional per §5.1), the bridge, any
  `afterPage` special event, the record line or key object pickup with a toast, then the next page on the map.
- **Bouts.** Encounters and Senior Carbons: `queueLaunch(encounterSetup(...))` then `navigate({ page: "playtest" })`;
  act elites: `queueLaunch(eliteSetup(...))` after a corner picker (run fighter fixed, two Witnesses chosen from
  available ones, auto-filled per `cornerFor`). Carbons get a presentation-only "carbon" class on the opponent's face-off
  plate and their invoice slip line; silent Carbons (data `presentation`) show the slip without speech.
- **After a win:** the card pick (three Ladder finds), reroll and Leave it. **After a knockout with no spare:** the
  Outtake scene (the chapter's or encounter's defeat beats) then "Back to the last checkpoint" (`restartFromCheckpoint`).
- **Act end.** `actEnd` special event, then the Interim Ruling scene (one sentence per finding, "Struck from your
  record" line animated as a strike, static with reduced motion), `fileRuling`, the run report (pages, bouts won, Desk
  Items), then the next act's map.
- **Side testimonies.** On the act map; in full order they sit in place; on the key path "Play now" enters them with the
  current run (during the act) or a one-page run (after the act is filed).

### 4.5 Accessibility and layout

- Board and map are ordered lists with `aria-current="step"` on the peg's space; every space is a button with a text
  label ("Space 3 of 5, Thursday Dinner") and an icon that is `aria-hidden`. The spinner result is announced in an
  `aria-live="polite"` region. Fork choice is a radio group. Keyboard: Tab to the action, Enter/Space to act, arrows move
  focus along the path; focus moves to the new screen's heading after each landing.
- Phones (390 px): the path scrolls sideways with the peg kept in view (the `LadderMap` scroll rule), run panel collapses
  to an HP/Desk Items strip above the thumb bar, drawers are full-height sheets. Desktop: map left, board centre, panel
  right. No horizontal page scroll at either width.
- Theme check per screen: paper surfaces (`--pf-surface`, `--pf-surface-raised`), ink lines (`--pf-line-strong`), ember
  for the one primary action (`--pf-action`), brass for filed/won (`--pf-brass`), Carbons in `--pf-ink-soft`/
  `--pf-muted` greys. The Desk Items and the Corkboard use tape and clipped corners from the existing primitives.

### 4.6 Verification

`npm test`, `npm run build`; then `npx vite build --outDir /tmp/sm-dist --emptyOutDir`, `npx vite preview --outDir
/tmp/sm-dist --port 4460 --strictPort` in the background, and a Playwright script (`require('playwright')`,
`chromium.launch()`) that, for 390x844 and 1360x900, light and dark (`emulateMedia({ colorScheme })` and the saved
theme), with reduced motion on and off: opens `#campaigns`, checks the Story Mode card, enters `#campaigns/story`,
seeds a save (localStorage) at Act II mid-page, spins, takes a fork, resolves a Dinner, opens and closes the Corkboard
with the keyboard (focus returns), launches an encounter and checks the `#play` setup's HP equals the run's, and asserts
no horizontal overflow and no console errors. Kill the preview server after. Also re-run the Ladder page in both themes
to confirm the extracted `RunKitPanel`/`OfferCard` look unchanged.

**M2 done when** Acts I-VI are playable end to end on both board lengths and both paths, tests and build pass, and the
browser check passes; owner-decisions row for M2.

### 4.7 As built (M2, Dec 6): where the build differs from 4.1-4.6, and why

M2 shipped as planned (decision 218): Acts I-VI are playable at `#campaigns/story` on both paths and both board lengths.
These are the deviations and additions; M3 builds on them.

| Plan said | Built | Why |
|---|---|---|
| `stagePlan` setup option | As planned, plus: `encounters` and requested `bossProfiles` are indexed by *planned* stage; `engine/replay.mjs` passes `stagePlan` and `encounters` back in; `app/career/career-match.ts` and the mat's boss title (`app/mat/mat-parts.tsx`) read the planned stages ("Rival", not "stage 1 of 3", for a one-stage plan) | A one-stage game must replay and pay like any other; nothing changes without a plan |
| Facts read from the Living Dojo save | `app/story-facts.ts` (`factsFrom`, `useStoryFacts`); The Fundamentals count as passed when the Recruit is certified (all four examiners) | One adapter for the page and the verdict; "One new white belt, certified" |
| Launches inside the space screens | `app/story-launch.ts` (`launchEncounter`, `launchElite`): the chapters' table in the run's printing | One place that queues Story Mode bouts; the edition test reads it |
| `StoryModeVerdict` reads the game | `storyBoutResult(game, human)` and `attemptOfKey` added to `app/story-bouts.ts` (pure, tested); the verdict is lazy-loaded by `app/result/match-verdicts.tsx` | The mat's chunk does not carry Story Mode's data |
| `RunKitPanel`/`OfferCard` extracted | As planned, plus `IncidentChoices`; the shared rules moved unchanged from `field-test.css` to `app/ladder/run-kit.css` | Story Mode does not load the Ladder's stylesheet; the Ladder looks the same (checked in both themes) |
| Campaigns card shows the 41 stops key/side shaped | `STORY_MODE_ORDER` in `app/story-mode-status.ts` (the order in short), with a drift test against the data | The Campaigns grid stays free of the 125 KB data file |
| Board spaces are buttons; arrows move along the path | One tab stop (the peg's space), arrows, Home and End move; a pick reads the space out in a polite live region | Forty tab stops per page would bury the action |
| Scenes play over the board | Scene spaces show their title and a "Read" button (Skip next to it); rests, Torn Pages, key objects and the tease show their words in place with one button | Focus never jumps into a dialog unasked; every scene is one press away |
| After a knockout: the Outtake scene | An Outtake card, then "Back to the last checkpoint"; encounters have no defeat beats to play | Nothing to show yet that is not a draft |
| Bouts: Fight, or (Ladder) auto-battle | Fight only | `autoBattle` moves to `app/auto-battle.ts` in M3 |
| Act elite corner: two Witnesses | The run fighter, then two picked from the page's fighter, the previous page's and the Witnesses met; when fewer than two are met, any owned fighter | Act I has nobody met yet; the player is asked rather than given a fixed fighter |
| Witness `ally_intro` line | Shown as a toast when the Witness is called (seeded from their voice file) | Text only, no new screen |
| Side testimonies after the act is filed | A replay run on that page with `onePage: true`: `finishPage` files the page on the act's map and ends the run (decision 220) | "A one-page run" without a new run kind |
| `DetailModal` | Focus now returns to the button that opened it (the opener is read while rendering; before, the close button's autoFocus was taken for it and focus fell to the page) | Found by the browser check; fixes every paper modal |
| Verification pass (decision 219) | A second browser check (390/1360, light/dark, reduced motion on/off) found two gaps, now fixed: the hero's "Campaigns" breadcrumb was a 14 px target (now 44 px, same look); and when a scene closed after the button that opened it had gone (the act opener, played as the fighter pick gives way to the board), focus fell to the page body, so it now goes to the waiting screen's heading. Also checked: encounter and Senior Carbon launch with the run's HP (18/25 in, 25+5 for the elite), the act elite launches a one-stage Boss Blitz with a corner of three, arrow keys walk the board | AGENTS.md: 44 px targets, meaningful focus |
| Carbons' words (review fixes, decision 220) | A Carbon bout's event carries `carbon: true`; `matchBanterMode` (`app/result/match-events.ts`) makes it "carbon", which `app/mat/banter.ts` and `app/mat/banter-runtime.ts` treat as scripted: silent before, during and after the bout, legacy taunts included. The board shows the slip and `carbons.invoiceLine` from the data | story-mode.md §5.6: a Carbon copies the card, never the voice; its only words are its invoice |
| Act map for a locked act (decision 220) | Only the numeral, title, question, a locked door and the count of testimonies; no opener, board name, page titles, interludes or ruling. "Next" is shown only in an open act or one with its ruling due; an interlude not reached reads "A scene between pages" | BIBLE §4.1-4.2: what the player knows after each act |
| Which screen an act shows (decision 220) | `actScreen` in `app/story-act-screen.ts` (pure, tested): locked, board, outtake, report, elsewhere, ruling, start (begin, replay, one-page); one small component per screen | One place for the branch order; the report used to hide the replay |
| Replaying a filed act (decision 220) | The run report offers "Replay Act N", which opens the start screen; a side testimony after its act is filed is a `onePage` run that `finishPage` files on the map and ends | Roguelike item 9; the one-page rule lives in `app/story-mode.ts`, not the page |
| Safe lanes (decision 220) | `buildPage` turns a safe-lane fight into the Dummy when the lane has no rest, and caps safe fights at the risky lane's fights minus one, from a generator of its own | Roguelike item 5: "rest, Thursday Dinner, fewer fights" |
| Tests | `tests/story-mode-ui.test.mjs`: the order drift, Facts, scenes, bout results, a real one-stage Boss Blitz session with the run's HP that restores from its save, and every act played to its ruling by the board's calls on both paths and both lengths; the review fixes (Carbon banter, the act screen, the one-page run, the Witness call state, the safe lane over 200 seeds); `tests/boss-blitz-engine.test.mjs` (stage plans); `tests/shell/site-routing.test.mjs` (`#campaigns/story`) | The plan's §4.6 checks, as tests where they can run in Node |

## 5. M3: finale and polish

### 5.1 The Renewal Hearing (`app/story-hearing.tsx`; logic in `app/story-mode.ts`)

- Unlocks when Act VI is filed and Five Exhibits has played. The Board sits; Clipwell's five claims (data `finale.claims`)
  come one at a time as Minutes boxes (his lines as transcript-style dialogue, never capitals).
- After each claim: "Present an exhibit" opens the Corkboard in **present mode** (a `listbox` of every Corkboard item, the
  five exhibits among them; arrow keys, Enter to present, Escape to cancel). `presentExhibit(save, claimId, corkId)`
  returns `{ correct, line }`: wrong costs nothing, shows the dry line ("That is a lid." for the lid) and allows another
  try; right shows the one-sentence ruling (and Lin's line on the diary claim) and records it in `finale.presented`.
- After five: Clipwell's "Every invoice was technically authorized" and the contest of the Recruit's record (line 6).

### 5.2 The final bout

`eliteSetup` with `finale.boss` (Director Clipwell and the Three Staplers of Doom, DDB-BPR-CORE-005, `mini-boss`
stage, encounter phases Enrollment, Late Fees, Termination Notice on the shared Arsenal), the Act VI run's HP and deck,
and a corner the player chooses from Witnesses (§5.7 "a chosen corner"). Event id `story-mode:finale:<attempt>`; a loss
is an Outtake and a retry from the hearing's end (the claims stay presented). Victory: line 6 struck, Interim Ruling 6
*Renewal*, Clauses 9 and 12 struck, Karen returns the second-best pen, Ida Holloway signs (her line as the final box),
`finale.bossWon`.

Add the small presentation piece the encounter contract left for later (`docs/boss-encounter-contract.md`, "Events the
mat can show"): an intent strip on the mat for `boss-intent` and a phase card for `boss-phase`, read from game events in
`app/mat/match-table.tsx` (presentation only, not `app/play/play-setup.tsx`), so telegraphs are visible for act elites and the
finale; reduced motion shows them without the slide.

### 5.3 Coda and post-credits

`app/story-coda.tsx`: four images with one line each (roofers on the roof, Ducktape folding the tarp, Ida in the empty
chair, mustard on the side), built as paper compositions from existing art and CSS primitives; new illustrations are an
owner/art question and the component takes optional image URLs from data. The coda's Thursday Dinner line, then the
post-credits boxes (§5.7 list, Foldwell and Leasehold as cameos only), then the Board's full ruling as an unlockable
document (`finale.fullRuling`, extracted from BIBLE EVT-28 in this milestone, with the side testimonies' annex lines).
Claims Cleared reaches 0.

### 5.4 The Night Book (`app/story-night-book.tsx`, `#campaigns/story/night-book`)

- Every scene seen in Story Mode (`nightBook.seenScenes`: act openers, teases, bridges, special events, rulings, dinners,
  the hearing, coda) listed by act, replayable in `StoryScene`; chapter scenes link to the campaign sheet's existing
  "Watch the scenes".
- **Outtakes**: every defeat scene seen, replayable, with a count.
- Flags with their callback lines (once written); the borrowed-pen tally.
- Callbacks fire on the board from flags (`callbacks` bank, non-draft only), at most one per page.

### 5.5 Findability and polish

- Home: `app/today/today-checklist.tsx` gains "Continue Story Mode" (from `storyModeStatus().active`) above the campaign row,
  or "Story Mode: the whole story, one board" when none is active and the Fundamentals is passed.
- Play: the specials list in `app/play/play-setup.tsx` (~line 3038, presentation data only) gains a Story Mode card; "Or jump
  to" lists it.
- The Campaigns home's Story Mode card shows the finale state when done ("Renewed. Ida Holloway signed.").
- Optional, if the sitting allows: extract `autoBattle` to `app/auto-battle.ts` and offer auto-battle for ordinary
  encounters (never chapters, elites or the finale), with the Ladder's reel and pay rule.
- `docs/owner-decisions.md` row for M3; `docs/story-mode-roguelike.md` gets a one-line pointer to this plan.

### 5.6 Verification

As 4.6, plus: a seeded save at the hearing, five presents (one wrong first) by keyboard and by touch, the finale launch
(Boss Blitz single stage, corner of three, carried HP), the coda in both themes with reduced motion, the Night Book
replays an Outtake, Home and Play show Story Mode.

### 5.7 As built (M3, Dec 6): where the build differs from 5.1-5.6, and why

M3 shipped as planned (decision 221): the Renewal Hearing, the final bout, the coda and post-credits, the Board's full
ruling, the Night Book, the mat's Boss telegraph and Story Mode on Home and Play. These are the deviations and additions.

| Plan said | Built | Why |
|---|---|---|
| Hearing logic in `app/story-mode.ts` | `app/story-finale.ts` (pure), re-exported by `app/story-mode.ts`; the Night Book's contents in `app/story-night-book-list.ts` (pure); the commit-and-toast helper moved to `app/story-commit.ts` and the run fighter pick to `app/story-fighter-pick.tsx` so the hearing shares them | One reason to change per module (the M1 split pattern); Node tests drive the hearing and the Night Book without React |
| "Unlocks when Act VI is filed" (but M2 filed ruling 6 at Act VI's end) | Data `finale.act`, `finale.ruling` and `finale.opensAfter`. `fileRuling` for the finale's ruling files the act and keeps its run as `StoryProgress.finale.kit` (fighter, printing, HP, deck, Desk Items), but does not file the ruling: the final bout does. Act VI's end reads "The Board will sit", its run report leads to the hearing, and its map ends at a "Renewal Hearing" stop. An M2 save that filed ruling 6 early has it dropped on load until the bout is won | Ruling 6 strikes record line 6, which belongs to the finale (§2, §5.7) |
| The hearing's route | `#campaigns/story/hearing` and `#campaigns/story/night-book` (`SiteRoute` `story.view`) | One address each, so Home, Play, the Campaigns card and the verdict can link straight to them |
| Five exhibits on the Corkboard | Five Exhibits (`se-five-exhibits`) now `awards` all five exhibits, so the evidence folder is complete whatever order the pages were played in | Its own words: "the five exhibits are pinned in a row, ready to present" |
| Present mode | A `listbox` in the shared paper modal over every pinned Corkboard item (arrow keys, Home, End, Enter; a tap selects and "Present" presents; Escape cancels and focus returns to "Present an exhibit"). A wrong exhibit's line shows in the modal and it stays open for another try; the dry line for non-lid exhibits is still `draft`, so those show only "The claim stands" in plain UI words. The right one closes it and the ruling takes the screen (focus on its heading); "The Minutes" column lists the five claims as they are answered | No narrator words are invented (P-8) |
| Retry from the hearing's end | Every attempt starts from the kept kit (no Spare Uniform at the hearing); the attempt number is the count of finale Outtakes (`finale:<n>`), so no new counter. With no kit kept (a save from before M3 whose run is gone) the hearing asks for a fighter and starts fresh | Story is never lost and the hearing is never blocked |
| Final bout corner | The kit's fighter plus two picked from every Witness met (`witnessesAvailable`), Witnesses who helped on the board pre-selected; launched through `launchElite` at the finale act's difficulty; the verdict files it (`recordFinaleBout`) and leads back to the hearing | One launch path for every Boss Blitz in Story Mode |
| Intent strip and phase card | `app/mat/boss-telegraph-state.ts` (pure, reads `encounterState` and `encounter()` from the engine) and `app/mat/boss-telegraph.tsx`, on the desktop mat above the combat stage and on the phone mat in the row above the Boss's strip (landscape phones: the foot of the arena); the phase card slides in for each phase after the first and fades only with reduced motion | Presentation only; `app/play/play-setup.tsx` untouched apart from the specials list |
| Coda images | Paper compositions drawn in SVG from theme tokens (no new art); a coda panel's optional `src` in the data replaces its drawing. The narrator's line under each image is still `draft`, so each shows its caption | New illustrations and coda lines are owner/art and writing questions |
| `finale.fullRuling` from BIBLE EVT-28 | Extracted verbatim: the five exhibits, how exhibit 4 was admitted, the six findings and the orders; the annex lists the precedents of the side testimonies the player has finished. `story:check` validates its shape and tone; a test compares it with the bible | "Holds the six findings exactly as BIBLE EVT-28 sets them out" |
| Night Book: every scene seen | Act openers are now marked seen; a Torn Page and a Thursday Dinner record what they showed (`<page>:torn-page:<id>`, `<page>:dinner:dinner-<n>`), so the replay is exact; older ids that did not record it are left out, never guessed. Teases and bridges replay with the dossier's `campaign.storyMode` words when present. Rulings filed are listed in the Minutes register | The replay shows what the player read |
| Borrowed-pen tally | `nightBook.tally`: every flag is counted each time it is noted (set once, tallied always) | One generic counter |
| Callbacks on the board | `StoryRun.callbacks` (page to flag): when the peg lands, a noted flag with a written line is picked from the run's seed, at most one a page and each flag once a run; it arrives as a "The Night Book" toast | "At most one per page", seeded, never a draft |
| Home row | "Continue Story Mode", "Story Mode: the Renewal Hearing" while it sits, or "Story Mode" once The Fundamentals is passed; nothing once renewed. Reads the status record and `content/fundamentals.json` only | Home stays free of Story Mode's data |
| Optional `autoBattle` extraction | Not done | Optional in the plan; encounters stay "Fight" only |
| Tests | `tests/story-mode-finale.test.mjs` (the act's end, presents, a real one-stage Boss Blitz session with the kept HP and the telegraph read from it, loss and win, the save, the Night Book, callbacks, the tally); the act-to-ruling test now expects Act VI to call the hearing; routing and `story:check` negatives for the new rules | §5.6's checks, as tests where they can run in Node; the browser pass covered the rest |

## 6. Risks and open questions

| Risk / question | Plan |
|---|---|
| Rewritten campaign scripts land mid-build (other workflow) | Story Mode reads dossiers at runtime and only uses `campaign.storyMode` if present; the check compares against the dossiers on disk, so a refreshed `app/data/living-dojo` is picked up without code changes |
| Writing gaps (Dummy lines, board narration, incidents, Torn Pages, elite telegraphs, Desk Item flavour) | `draft` flag, never dealt; check prints counts; owner/story workflow fills data |
| Boss Blitz needs a corner of three | `cornerFor` fills it; only the run fighter carries run HP |
| Second Printing and Boss Blitz | P-4 keeps a run on one printing; revisit when `dojo-drama` joins `secondPrintingModes` |
| Board length vs. reveal budget (§5.1 overflow boxes) | `buildPage` accepts per-node overflow boxes from the dossier when the rewritten scripts provide them (Torn Page or Dinner spaces on Standard, the ending scene on Short); none today |
| Owner questions | P-1 run fighter; P-3 page elites; act elite pages; Desk Item list and the pen (P-7); coda art |

## 7. Out of scope for v1

New cards or rules; voice or audio; online play; selling or carrying run power outside Story Mode (roguelike item 10);
rewriting campaign scripts; Second Printing flourishes (§7 table) beyond the hook point (`scenesFor` can take an
engine-event flourish later, never firing for a mechanic that is not runnable).
