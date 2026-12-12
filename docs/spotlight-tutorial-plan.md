# Spotlight tours and the first-match tutorial

Status: built on branch `spotlight-tutorial` (Dec 11). Part 9 lists where the build differs from the first draft of this
plan and why. Owner request (Dec 11):

> "can we have a first match tutorial thingie? Like where it blurs out everything and focuses the screen on what you
> need to tap or click and you advance step by step through an action explaining the gameplay?"

> "we should do like we are doing with the tutorial and make a how-to build in the Forge that takes you through
> step-by-step how to do it."

This plan covers two things: a **tour engine** that any screen can use (the first match now, the Forge later), and the
**first-match tutorial** written for it. The Fundamentals stays as it is: optional, separate, untouched.

---

## Part 1. For Tommy: what a new player sees

### The short version

A brand-new player opens the app. Home already invites them to Orientation Day. They press **Start Orientation Day**
(or they open Quick Duel for the first time and are asked "First match? Want a guide?"). A real match starts: Sensei
Ducktape against the Crash Test Dummy.

The screen dims and softly blurs. One thing stays bright: the part of the mat they need to look at or tap, with a brass
outline around it. A small paper note from Coach Karen sits next to it with one or two short sentences. Under the note
are progress dots ("Step 3 of 13") and a **Skip tour** button.

When the step asks them to do something, only that thing works: tapping it moves the tour on. When the step only
explains, they press **Next**. Thirteen short steps take them through one full round and a knockout. It takes about two
minutes. Then they get the Certificate of Orientation, as today.

They can Skip at any moment. The match keeps going and they finish it on their own. Settings, Play tab, has **Guided
tours: Show me again** to replay it any time.

### The steps

The player sees 13 of these 14 steps (step 13 appears only if they blocked in step 12; step 14 only if the Dummy is
still standing).

| # | Lights up | What Coach Karen says (draft) | Moves on when |
|---|---|---|---|
| 1 | Both fighter bars | "That's you on the left: 25 HP. The Dummy has 8. Knock it to 0 and you win." | Next |
| 2 | The main dock button | "Every turn starts with Initiate. Nothing to set up yet: press **Proceed to Yell**." | They press it (Initiate → Yell) |
| 3 | Basic Shin Kick in the hand | "This is your hand. Tap **Basic Shin Kick** once. It stands up so you can read it." | The card stands up |
| 4 | The standing card | "Tap it again to throw it. The tag shows the damage before you commit." | The Attack lands |
| 5 | The clash result | "Card 2 + your ATK 2 − the Dummy's DEF 1 = **3 damage**. 8 → 5." (real numbers from the match) | Next |
| 6 | Wild Swing | "Attacks strike High, Mid or Low. Wild Swing can go anywhere: throw it and pick a zone." | The Attack lands |
| 7 | Low Guard | "Spare Defense? **Practice** it: it turns into Focus, the money you spend in the Market." | Practice is done |
| 8 | The dock button | "Done fighting this turn. Press **Ascend** to go shopping." | Ascend opens |
| 9 | Certified Palm Stamp in the Market | "You have 4 Focus. Buy **Certified Palm Stamp**. Bought cards join your discard pile and come back when your deck reshuffles." | The purchase is made |
| 10 | Belt and XP meter | "Every Attack and Defense earns XP. Fill the meter and you earn your next Belt here in Ascend." | Next |
| 11 | Finish turn | "Press **Finish turn**. You draw a fresh hand of seven for the next fight." | The turn ends |
| 12 | The incoming Attack and the answers | "The Dummy swings **High**. Block with **High Guard** (0 damage) or **Take the hit** (−2 HP). Either is fine." | They block or take the hit |
| 13 | The Attacks in hand (only after a block) | "You blocked, so you may strike straight back once. Counter with Basic Shin Kick!" | Counter or decline |
| 14 | The dock, then the hand | "Your turn again. Finish it: throw an Attack." | The Dummy is knocked out |

The Certificate of Orientation follows, then the normal result screen.

### Three key steps on a phone (390 × 844)

Step 3, choosing a card. Everything above the hand is dimmed and blurred; only Basic Shin Kick is bright.

```
┌──────────────────────────────────────┐
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│  score bar (dimmed)
│░░ SENSEI 25/25 ░░░░░░░ DUMMY 8/8 ░░░░│  fighters (dimmed)
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│
│ ┌──────────────────────────────────┐ │
│ │ [Karen] Your hand                 │ │  Coach Karen's note
│ │ Tap Basic Shin Kick once. It      │ │  (above the target,
│ │ stands up so you can read it.     │ │   16px side gutters)
│ │ ● ● ◉ ○ ○ ○ ○ ○ ○ ○ ○ ○ ○  3 / 13  │ │
│ │                       [Skip tour] │ │
│ └──────────────────────────────▼───┘ │
│░░░░░░░░░░░░░░░╔══════╗░░░░░░░░░░░░░░│
│░░░ card ░ card║ SHIN ║card ░ card ░░░│  the hand: one card lit,
│░░░░░░░░░░░░░░░║ KICK ║░░░░░░░░░░░░░░│  brass outline
│░░░░░░░░░░░░░░░╚══════╝░░░░░░░░░░░░░░│
│░░░░░░░░[ Proceed to Ascend ]░░░░░░░░░│  dock (dimmed, not tappable)
└──────────────────────────────────────┘
```

Step 9, buying in the Market. The Ascend sheet is open; the note sits inside the sheet, above the card it means.

```
┌──────────────────────────────────────┐
│░░░░░░░░░░░ (mat, dimmed) ░░░░░░░░░░░░│
│┌────────────────────────────────────┐│
││ ASCEND · Market         ◆ 5 FOCUS ││  Focus stays readable
││░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░││
││ ┌────────────────────────────────┐ ││
││ │ [Karen] Buy a card              │ ││
││ │ You have 4 Focus. Buy Certified │ ││
││ │ Punch. Bought cards join your   │ ││
││ │ deck and come back later.       │ ││
││ │ ● ● ● ● ● ● ● ● ◉ ○ ○ ○ ○  9/13  │ ││
││ └─────────────────▼──────────────┘ ││
││░░ Palm ░ Head ░╔═════════╗░ Kunai ░││
││░░ Stamp░ Tilt ░║ DOUBLE  ║░  5   ░░││
││░░  4  ░░  4  ░░║ PUNCH 5 ║░░░░░░░░░││
││░░░░░░░░░░░░░░░╚═════════╝░░░░░░░░░││
││░░░░░░░░░░[ Finish turn ]░░░░░░░░░░░││
│└────────────────────────────────────┘│
└──────────────────────────────────────┘
```

Step 12, the Dummy's strike. Two things are lit: High Guard in the hand and the Take the hit button, each with what it
costs. This is the step that answers the UX review's "Take the hit is unclear".

```
┌──────────────────────────────────────┐
│░░ SENSEI 25/25 ░░░░░░░ DUMMY 5/8 ░░░░│
│░░░░░░░░░░╔═══════════════════╗░░░░░░░│
│░░░░░░░░░░║ INCOMING · HIGH   ║░░░░░░░│  the incoming Attack, lit
│░░░░░░░░░░║ Basic Jab  6 power║░░░░░░░│
│░░░░░░░░░░╚═══════════════════╝░░░░░░░│
│ ┌──────────────────────────────────┐ │
│ │ [Karen] Incoming!                 │ │
│ │ The Dummy swings High. Block with │ │
│ │ High Guard (0 damage) or Take the │ │
│ │ hit (−2 HP). Either is fine.      │ │
│ │ ● ● ● ● ● ● ● ● ● ● ● ◉ ○  12/13  │ │
│ └──────────────────────────────────┘ │
│░░░░░ card ░░╔══════╗░░ card ░░░░░░░░░│
│░░░░░░░░░░░░░║ HIGH ║ ← blocks: 0 dmg │  High Guard, lit
│░░░░░░░░░░░░░║ GUARD║░░░░░░░░░░░░░░░░│
│░░░░░░░░░░░░░╚══════╝░░░░░░░░░░░░░░░░│
│      ╔═══════════════════════╗       │
│      ║ Take the hit · −2 HP  ║       │  Take the hit, lit
│      ╚═══════════════════════╝       │
└──────────────────────────────────────┘
```

### What it is not

- Not forced. Skip works on every step, and "Play normally" on the offer is remembered.
- Never in shared modes: Fight a Friend, pass-and-play, Postcard Duels, online, or any seat another person plays.
- No Auto button (decision 249: Orientation Day has no Auto).
- Not The Fundamentals. That stays as it is and stays optional.
- No new rules. The match is the real engine; the tour only points and waits.

---

## Part 2. Decisions this plan makes (owner may overrule)

1. **The spotlight tour becomes Orientation Day.** Orientation Day already is "the guided first match" (decision 107):
   a seeded Quick Duel, a Certificate, a save record, a Home invitation and a Quick Start button. The tour replaces its
   15 floating Coach Karen notes; everything else stays (name, Certificate, Merit paid once, the
   `paper-fu-orientation-v1` record, so nobody who finished it is asked again). Two tutorials for the same first match
   would compete.
2. **A tutorial Dummy, by data.** A dry run on today's Orientation table (seed 5, stock Crash Test Dummy, DEF 4)
   showed that a starter Attack does **0 damage**: Basic Shin Kick is 2 + ATK 2 = 4 against DEF 4. A first match where
   your first hit is "Blocked" teaches the wrong lesson. The tutorial uses an Orientation-model Dummy built the same way
   as The Fundamentals' exam fighters (an exam-only fighter card from data, no powers): **8 HP, ATK 4, DEF 1, Speed 1**.
   With these numbers the dry run gave: Shin Kick 3 damage, Wild Swing 2, 4 Focus in the first Ascend (see Part 9 for the
   Market pick; the first draft said 5 Focus and Double
   Punch), and a Dummy Jab that costs 2 HP if you take the hit and 0 if you block with High Guard. The numbers live in
   the tour's data file and a test locks them.
3. **Escape pauses, Skip ends.** Escape (and a "Pause" link) gives the mat back and leaves a "Resume tour" chip. Skip
   ends the tour for good (until "Show me again"). An accidental key press must not throw the tutorial away.
4. **"Take the hit" gets taught, not renamed here.** Step 12 shows what each answer costs. Renaming the dock button (for
   example "Take the hit · −2 HP" everywhere) is a mat change and belongs to the mat team; this plan flags it.

---

## Part 3. The tour engine

### 3.1 Tours are data

Each tour is one file in `content/tours/`, checked by `content/tours/tour.schema.json`:

```json
{
  "id": "first-match",
  "version": 1,
  "surface": "mat",
  "title": "Orientation Day",
  "guide": { "name": "Coach Karen", "art": "Coach Karen" },
  "match": { "...": "see Part 4" },
  "steps": [
    {
      "id": "choose-card",
      "title": "Your hand",
      "text": "Tap Basic Shin Kick once. It stands up so you can read it.",
      "target": { "tour": "hand-card", "card": "DDB-STA-CORE-004" },
      "advance": { "when": { "fact": "standingCard", "is": "DDB-STA-CORE-004" } }
    },
    {
      "id": "damage",
      "title": "How damage works",
      "text": "Card {lastAttack.card} + your ATK {lastAttack.atk} − the Dummy's DEF {lastAttack.def} = {lastAttack.damage} damage.",
      "target": { "tour": "clash-result" },
      "advance": "next"
    },
    {
      "id": "counter",
      "title": "Strike back",
      "text": "You blocked, so you may strike straight back once. Counter with Basic Shin Kick!",
      "showIf": { "fact": "pendingKind", "is": "reversal" },
      "target": [{ "tour": "hand-card", "card": "DDB-STA-CORE-004" }, { "tour": "dock-secondary" }],
      "advance": { "when": { "not": { "fact": "pendingKind", "is": "reversal" } } }
    }
  ]
}
```

A step has:

| Field | Meaning |
|---|---|
| `id`, `title`, `text` | Short copy. `{fact.path}` placeholders are filled from live facts, so numbers are the match's real numbers. |
| `brief` | Optional: the step's action in one short line, shown when the note has to fold to a strip (a card standing up on a phone). |
| `target` | One or more `{ "tour": "<data-tour id>" }`, optionally narrowed by `"card": "<catalog id>"`, and lit only while its `"when"` condition holds. Several targets mean "any of these". No target means a centred note. |
| `advance` | `"next"` (an explain step: a Next button) or `{ "when": <condition> }` (a do step: moves on when the condition holds). |
| `waitFor` | Optional condition the step waits for before it appears (for example "the Dummy's Attack is on the mat"). While waiting, the overlay steps aside and shows only a small "Watch the Dummy…" chip. |
| `showIf` | Optional: the step is skipped when this does not hold (branches such as step 13). |
| `optional`, `branch` | An optional step is counted only once reached. Steps sharing a `branch` (the two endings) take one slot in "Step n of m". |

Conditions are a tiny, closed vocabulary: `{ "fact": f, "is": v }`, `{ "fact": f, "atLeast": n }`,
`{ "all": [...] }`, `{ "any": [...] }`, `{ "not": c }`. Facts come from a **fact provider** for the tour's surface. The
mat's provider (`app/learn/tour/mat-tour-facts.ts`, pure and tested) reads the engine session and the mat's view state:
`phase`, `round`, `over`, `winner` (`"me"`, `"them"` or null), `pendingKind`, `standingCard` (catalog ID),
`deskOpen`, `attacksThisTurn`, `practiced`, `focus`, `purchases`, `xp`, `hp.me`, `hp.them`, `lastAttack.*`. It extends
today's `orientationFacts`. Cards are only ever named by the tour file; code never branches on a card ID.

### 3.2 Targets: `data-tour` hooks

The mat gets presentation-only attributes: `data-tour="hud-self"`, `"hud-opponent"`, `"hand-card"` (with the existing
`data-card-id` plus `data-tour-card="<catalog id>"`), `"standing-card"`, `"clash-result"`, `"incoming"`,
`"dock-primary"`, `"dock-secondary"`, `"belt"`, `"market-card"`, `"desk-finish"`. Phone mat, desktop table and the
Ascend desk use the same ids, so one tour file covers every layout. A unit test lists the ids each tour uses and checks
that the mat renders them (a renamed hook fails the build, not the player).

### 3.3 Skip, pause and resume

- **Skip tour** (every step): the tour ends, its status becomes `skipped`, the match continues normally.
- **Escape / Pause**: overlay off, page live, a "Resume tour" chip in the corner. Resume returns to the step that
  matches the current state.
- **Catching up**: if the state moves past a step (for example the player resumed after acting on their own), the
  engine skips forward to the first step whose `showIf` holds and whose `advance` has not already happened. If no step
  fits, the tour ends politely ("You've got it from here").
- **Leaving and coming back**: the match is already saved (`ddb-engine-duel`); the tour saves its step id. Reopening the
  match resumes the tour at that step, or catches up.

### 3.4 Saved progress (decision 247)

One new record, `paper-fu-tours-v1`, policy `progress`, listed in `app/platform/save-manifest.ts`, read and written only through
`saveStorage` in `app/platform/save-store.ts`:

```json
{ "first-match": { "status": "in-progress", "version": 1, "step": "choose-card" },
  "forge-first-card": { "status": "completed", "version": 1 } }
```

`status` is `unseen` (no entry), `offered-declined`, `in-progress`, `skipped` or `completed`. A newer tour `version`
does not re-offer a completed tour; it only changes what "Show me again" plays. Completing or skipping `first-match`
also writes the existing `paper-fu-orientation-v1` record, so Home's invitation and old saves stay consistent. The
parser treats anything malformed as "unseen" (saves are data from storage).

### 3.5 Settings: "Show me again"

Settings (behind the Field Agent menu, no new standalone button) → **Play** tab → a **Guided tours** section: one row
per tour with its status and a **Show me again** button. For `first-match` it starts a fresh Orientation Day match with
the tour on. When the Forge tour lands it appears here too, with no Settings code change (the list comes from the tour
files).

---

## Part 4. The overlay

`app/learn/tour/spotlight-overlay.tsx` + `app/learn/tour/spotlight.css`. Presentation only; it never calls the engine.

### 4.1 Look (both themes, co-equal)

- **Scrim:** the page dims and blurs (`backdrop-filter: blur(3px)`) everywhere except a cut-out around the target.
  Tokens in `app/ui/globals.css`: `--tour-scrim` (light: ink-blue at about 55%; dark: near-black at about 68%, so the
  cut-out still reads against dark paper), `--tour-ring` (brass), `--tour-ring-offset`. Under
  `prefers-reduced-transparency` the blur goes and the scrim is solid.
- **Spotlight ring:** a clipped-corner brass outline with the offset paper shadow, 8px larger than the target. No
  green. Its corners follow the Paper-Fu clipped-corner primitive.
- **The note:** a paper card with tape, Coach Karen's portrait, the title, one or two sentences, progress dots,
  Next (explain steps), Pause and Skip tour. It is owned by the overlay and moves with it.
- **Progress dots:** one dot per step the player will see (a skipped `showIf` step drops out), the current one stamped.
  The dots are `aria-hidden`; the text "Step 3 of 13" is what screen readers hear.

### 4.2 Geometry and placement

- The cut-out follows `getBoundingClientRect()` of the target(s); several targets get one ring each.
- It repositions on `ResizeObserver` (target and page), `scroll` (capture, every scroller), `visualViewport`
  resize and scroll (pinch zoom, on-screen keyboard), `orientationchange`, and a `MutationObserver` on the mat (the hand
  re-renders its cards). Updates are coalesced into one `requestAnimationFrame`.
- A target outside the viewport is scrolled into view (`block: "nearest"`; instant under reduced motion).
- **Phone first (390 × 844, 360 × 780, 430 × 932):** the note spans the width with 16px gutters and sits above or
  below the target, whichever side has more room. It never covers the target or the lit dock button; when neither
  side fits (a tall card on 360 × 780), it collapses to a one-line strip with a "More" toggle.
- **Tablet and desktop:** the note sits beside the target with a pointer, inside the viewport.
- The commentary chyron and the fight log button are hidden while a tour step is up (today's Orientation already hides
  the chyron under a note). This also covers the UX review's "the fight log can cover the primary action" for the
  tutorial; the general fix stays with the mat team.

### 4.3 Only the target works

- **Pointer:** four transparent shield panels around the cut-out catch taps on the dimmed page. The cut-out has no
  shield, so the real button underneath gets the real tap.
- **Keyboard and screen readers:** the page around the target is made `inert`. Because `inert` covers a whole subtree,
  the overlay walks from the target up to `<body>` and sets `inert` on every *sibling* at each level (the technique
  modal libraries use), then restores exactly what it changed. The note lives in a portal outside the inert parts.
- **Native dialogs:** the phone Ascend desk is a modal `<dialog>` (top layer; the rest of the page is already inert).
  When the target is inside an open dialog, the note and shields are portalled into that dialog, so they stack above
  it and stay reachable.
- Explain steps (no action) lock nothing beyond the dimming: Next is the only control besides Pause and Skip.

### 4.4 Keyboard, focus, screen readers

- On every step, focus moves to the spotlighted control (do steps) or to the note's heading, then Next (explain steps).
  Tab cycles through the lit target(s) and the note's buttons only. Enter or Space activates as usual. Escape pauses.
- Focus leaving the tour (pause, skip, end) returns to where it was, or to the mat's primary dock button.
- Each step is announced once through a polite live region: "Step 3 of 13. Your hand. Tap Basic Shin Kick once…".
  The target gets `aria-describedby` pointing at the note text, so a screen reader hears the instruction on the
  control itself.
- The mat's own semantics (hand buttons with `aria-pressed`, the dock's labels) are untouched.

### 4.5 Motion

- Default: the ring glides to the next target (180 ms) and breathes once when it arrives; the note fades in.
- `prefers-reduced-motion` and the site's "Quiet technique" setting: no pulsing, no glide, no fade. The ring and note
  jump to their new place instantly.
- Paper Foley's "tick" plays on a new step (already used by Orientation notes); haptics only as a guarded extra.

### 4.6 Touch targets

The tour adds no control smaller than 44 × 44 px. Next, Pause, Skip and "Resume tour" are 44px tall. Card targets
keep their own size; the ring adds visual weight, not hit area.

---

## Part 5. The first-match script

### 5.1 The match, as data

The `match` block of `content/tours/first-match.json` holds everything that today sits in the `ORIENTATION` constant in
`app/learn/orientation.ts` (which then reads from the file):

- fighter Sensei Ducktape, seed 5, difficulty `student`, table: no Tempo, no Locations, balanced Market, no house rules,
  no Care Package, event kind `orientation` (already registered: pays once, `auto: false`);
- the Orientation-model Dummy (Part 2, decision 2) as an exam-only fighter card, built with the same helper The
  Fundamentals uses;
- a `position` (engine/positions.mjs, already used by Kata Problems and The Fundamentals) that stacks the draws:
  the player's hand after the first Hide holds High Guard and Basic Shin Kick; the Dummy's opening hand holds Basic
  Jab as its only Attack, and its next draws hold no Low Defense, so the Dummy cannot block the finishing kick.

The engine plays all of it: seeded RNG, the Student bot for the Dummy, the normal rules. Nothing in the UI decides an
outcome. The "script" is the stacked deck plus a deterministic bot, and a test proves the line works.

### 5.2 The test that keeps it honest

`tests/learn/first-match-tour.test.mjs` plays the tour through `EngineSession` with no browser:

- **Golden line:** follow every do step's target in order; assert each step's `waitFor`/`advance` condition becomes
  true, the damage numbers the copy promises (3, 2, 4 Focus, −2 or 0), and a win by step 13 or 14.
- **Off-script lines:** take the hit instead of blocking; decline the Reversal; pick each zone for Wild Swing; Skip at
  every step and let a baseline policy finish. Each must end the match and never leave a step waiting on a state that
  cannot come.
- **Schema and hooks:** every tour file validates; every `card` it names exists in the printing the edition policy
  deals for Orientation Day; every `data-tour` id it uses is in the mat's hook list.

If an engine or bot change ever breaks the script, this test fails before a player sees it.

### 5.3 When it is offered

- **First launch for a new player:** Home's existing Orientation band ("Start Orientation Day" / "I know the drill"),
  unchanged, now starting the spotlight tour.
- **First visit to Quick Duel** (when `first-match` is `unseen` and Orientation is not completed): a small sheet before
  setup: "First match? Take the 2-minute guided match / Play normally". "Play normally" stores `offered-declined`;
  it is not asked again on this device.
- **Settings → Play → Guided tours → Show me again**, any time.
- **Never** in Daily Bout, Kata Problems, The Fundamentals, Story Mode, Fight a Friend, pass-and-play, Postcard Duels,
  online, or any table where another person sits. Never forced; never blocks navigation.
- **Mode unlocks:** a brand-new level-1 player must be able to start it. The tutorial launches its own `orientation`
  event and does not depend on Quick Duel being unlocked. The platform team's gate list should treat the
  `orientation` event as always open (this plan asks for that; it does not edit their gates).

---

## Part 6. How the Forge tour plugs in later

The Forge layout study will supply `content/tours/forge-first-card.json` with `"surface": "forge"`. What it needs:

1. `data-tour` attributes on the Forge's controls (owned by the Forge team, presentation only).
2. A fact provider `app/learn/tour/forge-tour-facts.ts` (pure) that reads the Forge draft: `step`, `poseChosen`,
   `nameFilled`, `effectCount`, `saved`, and so on, registered under the `forge` surface.
3. A row in Settings → Guided tours appears on its own from the tour file.

No overlay, progress, Settings or save code changes. The same test helpers check its schema and hooks. The tour engine
deliberately has no mat-specific code outside `mat-tour-facts.ts` and the `match` block.

**As built (Dec 11, branch `forge-layout`):** the Forge's tour is `content/tours/forge-first-card.json` with
`app/learn/tour/forge-tour-facts.ts`, wired by `app/forge/forge-how-to.tsx`; docs/card-forge-v6-plan.md has the details. It needed a
few generic engine additions, each tested in `tests/learn/tour-script.test.mjs`: targets narrowed by `value`
(`data-tour-value`), `nextLabel` on an explain step, Next on the last step (or the last of its ending's branch)
completing the tour, `guide` as a list of guides who take turns one per run (`guideFor`, the run count `runs` in
`paper-fu-tours-v1`, `startTour`), a guide's own words per step (`say`) and outro, an `offer` block for a surface's
one-time offer, `useTour`'s `run` (a restart while the surface is open) and facts that may read whether the run is
going, the chip's `chipPlace="bottom"`, the guide's name under the portrait, and a read-only target below the fold
scrolled into view.

The first-match tour (both printings' files) no longer has Coach Karen (owner, Dec 12: "Please change from Coach
Karen"). Like the Forge's how-to, its guides are The Fundamentals' trainers, Alice, Bob, the Dummy and Formless, taking
turns one per run (the run count from `startTour` in `launchOrientation`), each with their own words for the welcome,
both endings (`counter`, `finish-it`) and the closing note, and with their examiner portrait. The Play page's one-time
offer says "a trainer from The Fundamentals". The drafts above that name Coach Karen are the original study.

---

## Part 7. Files and build stages

| Stage | Files | Done when |
|---|---|---|
| 1. Tour engine (pure) | `app/learn/tour/tour-script.ts` (parse, validate, conditions, placeholders, next step, catch-up), `app/learn/tour/tour-progress.ts` (adapter record), `content/tours/tour.schema.json`, save-manifest entry | Unit tests pass |
| 2. Mat facts and the match | `app/learn/tour/mat-tour-facts.ts`, `content/tours/first-match.json`, `app/learn/orientation.ts` reads its match block | Golden and off-script tests pass |
| 3. Overlay | `app/learn/tour/spotlight-overlay.tsx`, `app/learn/tour/use-tour.ts`, `app/learn/tour/spotlight.css`, tokens in `app/ui/globals.css` | Keyboard, reader and reduced-motion checks |
| 4. Mat hooks | `data-tour` attributes in `app/mat/phone-mat.tsx`, `app/mat/match-table.tsx`, `app/mat/mat-parts.tsx` and the Ascend desk; the floating Orientation notes retire (the Certificate stays) | Hook test passes; no behaviour change outside the tour |
| 5. Offers and Settings | Home band, Quick Duel first-visit sheet, Settings → Play → Guided tours | Offer rules tested |
| 6. Browser checks | Playwright at 390 × 844, 360 × 780, 430 × 932, a tablet and a desktop, light and dark, reduced motion on and off, every step | Screenshots reviewed, `npm test` and `npm run build` pass |

Each function does one thing; conditions are data, not callbacks; the overlay knows nothing about the game, and the
fact provider knows nothing about the overlay.

---

## Part 8. Risks

- **Bot drift.** A future Student bot change could make the Dummy play differently. The golden-line test catches it;
  the fix is in the tour's data (stack a different hand), not in code.
- **Hook drift.** A mat redesign could drop a `data-tour` id. The hook test catches it.
- **Blur cost on old phones.** `backdrop-filter` is dropped under reduced transparency and when the device reports low
  memory; the solid scrim still works.
- **Second Printing.** Card targets are catalog IDs in one printing. A Second Printing first match is a second tour
  file, not a code change.

---

## Part 9. As built (Dec 11)

What shipped on the branch, and where it differs from the draft above.

### Files

| Part | Files |
|---|---|
| Tour data | `content/tours/first-match.json` (14 steps and the `match` block), `content/tours/tour.schema.json` |
| Engine (pure) | `app/learn/tour/tour-script.ts` (check a tour file, conditions, `{fact}` copy, which step applies, catching up, progress), `app/learn/tour/tour-runner.ts` (one run: Next, Pause, Resume, Skip, Finish, saves), `app/learn/tour/tour-progress.ts` (the `paper-fu-tours-v1` record), `app/learn/tour/tours.ts` (the registry), `app/learn/tour/spotlight-geometry.ts` (cut-outs, note placement) |
| Mat | `app/learn/tour/mat-tour-facts.ts` (the mat's facts), `app/learn/tour/first-match.ts` (the match block, the Orientation Dummy), `data-tour` hooks in `app/mat/phone-mat.tsx`, `app/mat/match-table.tsx` and `app/mat/mat-parts.tsx` |
| Overlay | `app/learn/tour/spotlight-overlay.tsx`, `app/learn/tour/page-inert.ts` (inert around the lit controls, `aria-describedby`, the open modal), `app/learn/tour/use-tour.ts`, `app/learn/tour/spotlight.css`, `--pf-tour-*` tokens in `app/ui/globals.css` (both themes) |
| Offers | `app/learn/tour/guided-tours.tsx` (Settings → Play → Guided tours, and the Play page's one-time "First match?" sheet), `app/learn/tour/tour-starters.ts` |
| Orientation Day | `app/learn/orientation.ts` reads the match block; `app/learn/orientation-launch.ts` starts the tour with every launch; the floating Officer notes are gone and `app/learn/orientation-diploma.tsx` keeps the Certificate; `app/mat/plain-fighter.ts` builds the Orientation Dummy and The Fundamentals' examiners alike |
| Tests | `tests/learn/tour-script.test.mjs`, `tests/learn/first-match-tour.test.mjs`, `tests/learn/orientation.test.mjs` (rewritten) |

### Differences from the draft

1. **The first purchase is Certified Palm Stamp (4 Focus), not Double Punch (5).** The real line earns 1 Focus for the
   Shin Kick, 2 for Wild Swing and 1 for Practice: 4 Focus. Reaching 5 would need a fourth lesson (cashing in Junk) or a
   gift of Focus in the position; a plain 4-cost Attack keeps the round honest and short. Locked by
   `match.expect.firstAscendFocus`.
2. **The Dummy cannot block at all.** Instead of stacking the Dummy's draws, the position removes its four Defense cards
   (`remove`). With ATK 4, DEF 1 and no Defenses every Attack lands for its full preview, so "finish it" can never stall,
   whatever the player throws. The player's second hand is stacked as planned (High Guard and Basic Shin Kick on top).
3. **Hooks.** The dock's buttons carry `data-tour="dock-<button id>"` (`dock-to-yell`, `dock-to-ascend`, `dock-use`,
   `dock-decline`, `dock-finish`, ...), the Ascend steps `desk-tab-<step>`, and a dialog choice `choice-<kind>` (the
   zone choice is `choice-attack-zone`). Cards carry `data-tour-card` (catalog id) and `data-tour-kind` (attack, defense,
   ...), so a step can light "any Attack in hand". The desktop hand's selected card is both `hand-card` and
   `standing-card`. A test reads the mat's source and fails when a hook the tour uses is gone.
4. **Conditions gained `has`** (a list fact holds a value: "Wild Swing is still in hand") and `atMost`. Targets gained
   `look: true`: lit to read, not to press (the fighter bars, the clash result, the incoming strike, the Belt tab).
5. **Overlapping cut-outs merge**, because with an even-odd fill two holes over the same spot fill each other in. While a
   modal dialog is open (the phone's Ascend desk) only targets inside it are lit, and the overlay lives inside it.
6. **Placement** looks for the roomiest free band above, between or below the lit controls, so step 12 (the incoming
   strike at the top, the answers at the bottom) puts the note over the arena between them, as in the wireframe.
7. **Progress** reads "Step n of 13": the two endings ("Strike back", "Finish it") share one slot, so a player who blocks
   sees 13 of 13 at the counter, one who takes the hit sees 13 of 13 at "Finish it", and one who declines the counter
   sees 13 of 13 twice rather than a jump to 14. Every step every player sees counts before the current one, reached or
   not, so a reloaded tour keeps its number.
8. **Every Orientation Day launch is guided.** Home's band, Quick Start and "Show me again" all start the tour from step 1;
   a rematch from the result screen plays without it. Skipping files Orientation Day like "I know the drill".
9. **Look-only targets are found as the player sees them.** `inert` also takes an element out of hit testing, so a
   control lit only to read (the fighter bars, the incoming strike, the clash result) vanished from the spotlight once
   the page around it went inert. `withoutTourInert` (app/learn/tour/page-inert.ts) lifts only what the tour made inert, for
   the length of one synchronous hit test, and only for a target inside that part of the page.
10. **The rings follow moving controls.** Besides the resize, scroll, mutation and transition events, a 250 ms heartbeat
   re-measures, because a fanned card can settle (its `:has()` lift) without any event the page reports. An unchanged
   measurement renders nothing.

### Review fixes (Dec 11, a new player's pass)

11. **A folded note still says what to press.** On a 390 × 844 phone every "tap it again" step (throw, Wild Swing,
   Practice, block, counter, finish) has no band tall enough beside the standing card, so the note folds to a strip,
   which used to hide the very instruction the step exists to teach behind "More". Each such step now has a `brief`
   shown in the strip; a test fails if a step that lights a standing card has none.
12. **No ring on an empty slot.** A card that stands up leaves its hand slot at opacity 0; the tour no longer lights (or
   keeps focus on) a see-through control, so focus moves to the standing card and Enter throws it.
13. **Phone on its side.** With no tall band but a free column beside the targets (844 × 390), the note narrows into
   that column with its full words instead of folding over the card's name.
14. **Step targets can wait for their moment** (`when`): "Finish it" lights Proceed in Initiate and the Attacks only
   once Yell starts, never a card that cannot be played yet.

### Browser checks (Dec 11)

Built with `npx vite build`, served with `vite preview`, driven by Playwright through every step to the Certificate:
390 × 844 (light; dark with reduced motion and keyboard only), 360 × 780 light, 430 × 932 dark, 820 × 1180 tablet (light;
dark with reduced motion) and 1440 × 900 desktop (light; dark keyboard only). On every step: the lit controls carry a
ring, the note never covers a lit control and stays inside the viewport, the tour's buttons are at least 44px, focus is
on the lit control (do steps) or the note's heading (explain steps), the rest of the page is inert, and the save ends
`completed`. Also checked in both themes: Escape pauses (the page is live, nothing inert, focus back on the dock),
playing on and resuming catches up, a reload mid-tour resumes at the saved step, Skip files `skipped` and Orientation Day
and leaves no Auto button, Settings → Play → Guided tours shows the status and "Show me again" restarts at step 1, and
the Play page's one-time offer appears once and is remembered after "Play normally".

**Fixed here, for the platform team to keep:** the production service worker reloads the page on its first
`controllerchange` (src/main.tsx). A brand-new player who presses Start Orientation Day within the first second or so
loses the launch: the reload lands on the Play setup because the launch was already taken and the duel not yet saved.
The browser checks above ran with service workers blocked for that reason. Any first-visit launch is affected, not only
the tutorial. src/main.tsx now reloads for a new worker only when an older worker already served the page, so a
first visit keeps what the player just started.

