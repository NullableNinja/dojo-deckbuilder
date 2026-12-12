# Card Forge v5 plan

Lead designer's plan, 2026-12-11. Worktree `forge-v5` from `origin/main` at `6ba318c`. It covers the Card Forge and
the permanent upgrades Gold Stars buy. Story Mode v2 (which grants the Stamps), saves and accounts, mode
unlocks and navigation belong to other teams and are not touched here.

## For the owner, in plain English

**What works today.** The Forge is in good shape. On a phone it already looks like the approved mockup: the
original card and the forged preview side by side, Attack Power and Focus Cost shown as "3 → 4", and a big Save
button docked at the bottom. Cards save to an unlimited binder, the Forge Five join the Market in your own matches,
and nothing broke in any of the 12 phone and desktop checks (light and dark, new and veteran players): no errors,
no sideways scrolling, every control at least 44 px.

**What the new poses mean.** All 172 poses from the new library are already in the Forge: Alice 45, Bob 45, the
Formless 45 and the Dummy 37. Every pose file is listed and every listed pose has its file. What lets them down is
the picker: one plain drop-down of 45 names in alphabetical order, with no pictures, no groups and no search. So
"Rising palm-heel strike" is only a name you have to guess from. The Forge also calls two of them by different names
than the rest of the game ("The form" and "The paper dummy" against "Formless" and "The Dummy" in The Fundamentals).
v5 replaces the drop-down with a picture grid you can search and filter (Strikes, Kicks, Guards, Hits, Down and up,
Poses), shows small thumbnails that load only when you open a character, and uses the game's names.

**What is fragile.**
1. **Drafts are lost.** An unsaved card lives only in that browser tab. Close the tab, or let the phone close it for
   you, and it is gone. In all 12 checks, a second tab opened on a blank card instead of the draft. v5 saves the draft
   on the device as you work and offers it back ("Pick up where you left off?").
2. **Save sits above the card on a computer, and nothing says what the card will do.** On a wide screen "Save to my
   binder" is the first thing above the preview, before you have built anything. Neither the phone nor the computer
   says, before you save, whether the card can join your Market. v5 puts Save under the builder and the preview on
   every screen, with one status line under it: "This card can join your Market (slot 1 of 1 used)".
3. **The change summary shows only two numbers.** The phone compares Attack Power and Focus Cost. Change the zone, the
   type or an effect and the summary does not say so. A computer shows no comparison at all. v5 lists every change
   and its effect on the price, on both.
4. **The Forge Five sit out the Second Printing.** Anyone who picks the Second Printing for their own matches loses
   their forged cards there, and only the Play setup says so. This plan does not change it (the engine work belongs to
   the Second Printing backlog), but the Forge will say it next to the Market line.

**What Gold Stars buy.** A Stamp is rare: you will earn a handful over the whole game. It buys one of two
things.
- **A Field Commendation for one fighter** (Shape 1 of the proposal). Spending one Stamp opens that fighter's
  commendation, and you pick one upgrade: **Conditioning** (+1 max HP), **Fast-tracked** (the fighter's Green Belt
  ability from the first turn), or **Second Wind** (once per game, at half HP or less, heal 1) for the 20 fighters
  without a Green Belt ability. You can change the pick for free between matches. One per fighter, never stacked.
- **A refinement of a card you own** (your "enhance a favourite card"). One Stamp refines one Market card for good:
  +1 Attack Power on an Attack, or +1 Guard on a Defense. Only your own copies are refined, and only in your own
  matches; the card shows a small brass "Refined" mark. Starter cards cannot be refined: in the proposal's
  measurements a starter card with +1 Attack Power was worth about three extra HP, three times the size limit.

**How big.** Every upgrade must stay within the proposal's limit: about one HP, no more than **+3.5 win-rate points**
on either printing. The new probe (`scripts/probes/forge-upgrade-probe.mjs`, 2,000 seeded duels per printing) measured each
upgrade; the numbers are in "Measured" below. In short:
- +1 max HP: about +2.6 points. Fits.
- Second Wind as the proposal wrote it (heal 2) measured about +5 points, too big. Healing 1 instead measured about
  +2.3. Fits, so the plan uses heal 1.
- A refined card that merely waits in the Market is almost never seen (bought in about 1 match in 100), so it does
  nothing. Placed once in your opening Market row, the way the Forge Five are placed, it measured +3.5 (First
  Printing) and +2.1 (Second): right at the limit, so it is re-measured with more duels before it ships, with a
  smaller fallback ready.

**Fair.** Upgrades count only in your own matches against the computer: the same list as the Forge Five (Quick Duel
and the Play formats, Personnel sparring, Story Mode chapters, the Corporate Ladder, the Job Board). Never in the
Daily Bout, Weekly Incident, Quarterly Review, Case Files, Kata Problems, Orientation Day, the Fundamentals, the
Forge's test bench, or friend and online duels. The computer's fighters never carry one. A Play setup switch, "My
upgrades", turns them off for a printed-stat match.

**Where Stamps come from until Story Mode v2 ships.** Story Mode v2 will grant Stamps when a chapter or an arc is
completed (another team, through data). Until then, and afterwards too, the Clearance Level track grants one Stamp at
Levels 8, 12, 16, 22, 26 and 30 (six in all), and players already past a level get its Stamp when they next open the
game.

**Decision for you.** Build it in three steps: (A1) poses and drafts, (A2) the builder's summary, Save placement and
Market line, (B) Stamps, Fighter Upgrades and refinement. The questions at the end are the ones only you can answer.

## Audit: what was checked

Played as a new player (empty binder) and a veteran (eight saved designs, one starred) on iPhone 13 (390 × 844),
a small phone (360 × 780), a large phone (430 × 932) and desktop (1440 × 900), light and dark, against a production
build (`npx vite build`, `vite preview`), with Playwright and Chromium. Screenshots were taken under the session's
scratchpad (`forge5-shots/audit/`) and removed after the review. Code read: `app/card-forge*.ts(x)`, `app/forge-*.ts(x)`,
`engine/custom-cards.mjs`, `content/card-forge.json`, `app/forge/forge-assets.ts`, `app/mat/fighter-sprites.ts`,
`app/mat/examiner-actors.ts` and the actor manifest.

### What works

| Area | Evidence |
|---|---|
| Phone layout matches the mockup | Rules page: "Original" and "Forged preview" side by side, "Attack Power 3 → 3" and "Focus Cost 5 → 5", the 1–5 power control, the docked "Save to binder" above the thumb bar. |
| No errors, no overflow | 0 page errors and 0 px horizontal overflow in all 12 contexts. |
| Targets | The pose select, stage presets, Undo/Redo and dock buttons are 44 px or taller on phones. |
| The engine guards the rules | `cleanDesign` clamps every design to the menu on every read (binder, share code, old saves), and `customCardProblems` refuses any spec outside the menu before a match is built. A stored design cannot reach a match broken. |
| Pictures stay small | Uploaded pictures move to IndexedDB; the binder text is about 1 KB a design. |
| Art loads on demand | The 172 pose files are bundled as URLs only. Opening the Forge fetched 4 images (196 KB); the veteran's binder 6 (253 KB). Opening the Art page fetched nothing new. |

### Which poses exist and which the Forge can use

| Set | Where | Count | In the Forge? |
|---|---|---|---|
| Alice | `app/assets/forge/actors-runtime/alice/` | 45 | Yes, all 45 (chip "Alice · 45 poses") |
| Bob | `…/bob/` | 45 | Yes, all 45 |
| Formless | `…/form/` (manifest name "Anonymous form") | 45 | Yes, all 45, but labelled "The form" |
| Dummy | `…/dummy/` (manifest name "Paper dummy") | 37 | Yes, all 37, but labelled "The paper dummy" |
| Fighter sprite packs (wave 1 to 8) | `app/assets/fighters/<fighter>/sprites/` | 927 files across 33 fighters, about 135 KB each | No. They are the mat's sprites. Each is about four times the size of a Forge runtime pose, and none has a measured opaque box, so they are not ready to be card art. |

The manifest (`app/assets/forge/actors-runtime/manifest.json`, written by `scripts/build-forge-props.py`, registered in
`57be805`) lists 172 poses; every listed pose has a file and every file is listed. The same files also draw The
Fundamentals' examiners on the mat (`app/mat/examiner-actors.ts`), so renaming files would break the mat: v5 renames only
display names.

### What is fragile

| # | Finding | Where | Seen |
|---|---|---|---|
| F1 | Unsaved drafts live in `sessionStorage`: a new tab, a closed tab or a phone that unloads the tab loses them. An uploaded picture (up to 400 KB as text) rides in the same `sessionStorage` entry and can make the write fail silently. | `app/forge/card-forge-page.tsx` `DRAFT_KEY`, `keepDraft` | 12 of 12 contexts: the second tab opened a blank card. |
| F2 | The pose picker is a native `<select>` of 45 names, ordered by file name, ungrouped, without pictures or search. The Dummy's names ("Corkscrew torso compression") need a picture to mean anything. | `app/forge/forge-art-desk.tsx` | All contexts. |
| F3 | Display names disagree with the game: "The form", "The paper dummy" (Forge) against "Formless", "The Dummy" (The Fundamentals). | `FALLBACK_NAMES` in `app/forge/forge-assets.ts` | All contexts. |
| F4 | On desktop, "Save to my binder" is the first thing in the preview column, above the card and before the builder. | `card-forge-page.tsx`, `.forge-preview-act` | Desktop light and dark. |
| F5 | No Market status before saving. The slots line appears only once a design is saved ("Forge slots 0 of 1"), and never says "can join your Market". | `dockSlots` is null until `savedEntry` | All new-player contexts. |
| F6 | The comparison lists Attack Power and Focus Cost only. Kind, zone, effect and amount changes are not listed; desktop has no comparison. | `ForgeComparison` (phone only) | Phone and desktop. |
| F7 | A menu change re-prices or drops effects on saved cards silently (`cleanDesign` clamps without telling). Safe, but a Forge Five card can change under the player. | `cleanDesign` | Code. |
| F8 | The Forge Five sit out Second Printing matches; only the Play setup says so. | `forgeFiveSitsOut` | Code. |
| F9 | The test bench picks its opponent with `Math.random` (outside the engine; the match itself is seeded). Harmless, noted for determinism reviews. | `launchForgeMatch` | Code. |

### Against the mockup (`future-06-forge.png`)

| Mockup | Today on a phone | Today on a computer | v5 |
|---|---|---|---|
| Original and Forged preview side by side | Yes | No (one live preview) | Both |
| "Power 2 → 3", "Cost 3 → 4" tiles | Yes, two tiles | No | A change list under the tiles, every change with its price |
| "Practice only" stamp | No | No | The Market line and its brass or ink stamp ("Joins your Market", "Test bench only") |
| Save to binder at the bottom, under the builder | Yes (dock) | No (top of preview) | Yes, both |
| Refining a printed card (the mockup shows a printed card, "Lanyard Hook Kick") | No | No | Part B, card refinement |

## Part A: poses and robustness

### A1. Every pose usable and searchable

- **A pose sheet.** Selecting a character layer opens "Pose" as a button showing the current pose's thumbnail and
  name. It opens a sheet (a bottom sheet on phones, a popover on wider screens) with:
  - a search field (matches the pose name and synonyms, "kick" finds "Low sweep kick", "Front kick", "Heel-drop
    chamber");
  - filter chips by family: Strikes, Kicks, Guards, Hits, Down and up, Poses (families are data in the manifest,
    added by `scripts/build-forge-props.py`, never worked out from a name in code);
  - a grid of thumbnails, 3 across at 360 px and 4 at 430 px, each a 44 px or larger target with the pose name as its
    accessible name; arrow keys move through the grid (one Tab stop), Enter picks, Escape closes and focus returns to
    the Pose button.
- **The game's names.** The manifest's `name` becomes the source for every display name: "Alice", "Bob",
  "Formless", "The Dummy". `FALLBACK_NAMES` goes.
- **Every pose reachable by test.** A unit test reads the manifest and the bundle glob and fails if any pose has no
  file, any file is unlisted, or any pose has no family. A Playwright check places every one of the 172 poses through
  the sheet and checks its image loads.
- **Older designs.** A pose that is no longer in the library falls back to the character's ready stance, as today, and
  the layer list says "pose retired" so the player knows why.
- **The fighter sprite packs** stay out of the Forge in v5 (see the owner question): they would need runtime copies
  at about 30 KB and measured boxes first.

### A2. Drafts autosaved and recoverable

- The draft moves from `sessionStorage` to `localStorage` (`paper-fu-forge-draft-v2`), written at most every 500 ms
  while editing, with its uploaded picture in IndexedDB under `forge-draft-picture` (the binder's store), never inline.
- On opening the Forge with a draft that differs from both a blank card and the binder design it came from, a
  one-line banner offers "Pick up where you left off: <name>, <time>" with **Resume** and **Start fresh**; Resume is
  the default focus. Start fresh keeps the old draft for one Undo.
- Saving clears the draft. Opening a share link never overwrites a draft without asking.
- Storage blocked (a private window): the Forge says "Drafts are not kept in this window" once, and nothing else
  changes.

### A3. Validation that never lets a broken card reach a match

The engine already refuses a bad spec; v5 makes the refusal visible and the path to a match total:
- One function, `forgeReadiness(design)`, returns `ready` or the reasons (from `customCardProblems` plus a design
  check for missing art), and every path that sends a forged card to a table goes through it: the Forge Five hand,
  the test bench and the Ladder's run copy. A design that is not ready sits out with its reason on its binder card,
  instead of reaching `applyCustomCards` and throwing.
- When `cleanDesign` changes a saved card (a menu update clamped an amount or dropped an effect), the binder card
  shows "Updated by the Forge: Draw cards 3 → 2, cost 4 → 3" until opened. The binder keeps a `menuRevision` so this
  is said once.
- A property test builds 2,000 seeded random designs (and random JSON) through `cleanDesign` → `specOf` →
  `buildCustomCard` and expects no throw, and replays a Market match with five of them.

### A4. The builder: before and after, change and cost summary

- The comparison (Original and Forged preview) shows on every width: side by side on phones, under the live preview on
  wider screens.
- Under the two tiles, a change list written from the two designs: "Zone High → Low (−0.5)", "Effect added: Weaken
  ×1 (+0.5)", "Attack Power 3 → 4 (+1)", "Cost 4 → 5". Each line comes from `customCardCostParts`, so the list and the
  cost slip always agree. Unchanged designs say "No changes yet".
- Colour is never the only signal: arrows and +/− signs carry the direction; ember marks a rise, ink a fall; no green.

### A5. Save below the builder, with the Market line

- Desktop: the preview column becomes card, change list, then **Save to my binder**, then the Market line. Phones keep
  the dock (it is already below the builder) and gain the Market line above the button.
- The Market line is written by one function, `marketLine(design, binder, slots, printing)`:
  - "This card can join your Market (slot 1 of 1 used)" when it is ready and a slot is open or swappable;
  - "In your Market: Forge Five slot 2" once starred;
  - "Test bench only: Second Printing matches leave forged cards out" when the player's printing is the Second;
  - "Fix this first: <reason>" when `forgeReadiness` refuses it.
  It is an `aria-describedby` of the Save button, so a screen reader hears it with the button.

### A6. Performance budget for the pose library on a phone

Measured today: the Forge's first screen fetches 4 images (196 KB); the 172 poses are about 5.4 MB in all
(30 KB a pose, 1536 × 1152 WebP).

| Budget | Limit |
|---|---|
| Forge first screen (fresh player) | ≤ 300 KB of images, unchanged from today |
| Opening the pose sheet for one character | ≤ 200 KB: 45 thumbnails at 192 × 144 WebP (about 3 to 4 KB each), lazy below the fold |
| One placed pose | one full runtime file, ≤ 60 KB |
| Pose sheet open to first thumbnails painted | ≤ 300 ms on a mid phone (Playwright, 4× CPU slowdown, Fast 4G) |
| Bundle | No pose image inlined; the manifest stays JSON (36 KB); the thumbnails are files, not a sprite sheet, so the cache keeps what was seen |

Thumbnails are generated by `scripts/build-forge-props.py` beside the runtime copies (`actors-thumbs/`), from the
same masters, and checked by the same manifest test.

## Part B: permanent upgrades paid in Gold Stars

### The material

- One `forgeMaterial`, id `gold-star`, name "Gold Star". It is a counter in the career state
  (`stamps: { earned, spent }`), with each spend recorded (`{ kind, target, option, at }`), so a save can be checked
  and a refund given if an upgrade is retired.
- Shown in the Forge (a brass stamp counter on a new **Workshop** page next to Rules, Art, Play, Binder) and on the
  Clearance Level track.
- Brass certification primitive (`--pf-brass*`) on paper in light mode, brass on ink in dark mode; never green.

### B1. Fighter Upgrades (Shape 1)

A **Fighter Upgrades** screen per fighter, reached from the Workshop page and from the fighter's Personnel File.

- **Locked:** "Field Commendation: spend 1 Gold Star to open (you have 2)". The button is disabled with a
  reason when you have none.
- **Open:** three option cards as a radio group (each a 44 px or larger target with its effect in one line):
  Conditioning, and Fast-tracked or Second Wind (whichever the fighter can take; the other is not shown).
  **File the commendation** applies the pick; you can change it between matches for free. A match in progress keeps
  the pick it started with (it is recorded in the setup).
- **Who can take what** is decided from the fighter's printed data (whether it has a Belt-gated ability), never from
  its ID or name.
- On the mat: HP shows 26/26 with Conditioning; the fighter plate adds "Field Commendation: Second Wind"; the Loadout
  dialog lists "Max HP 25 + 1 (Field Commendation)".

### B2. Card refinement

- **Which cards:** Market Attacks and Defenses the player owns (collection), in either printing. Never starter
  cards, Bad Habits, Locations, bosses or forged cards (forged cards are already priced by the Forge).
- **What it does:** one refinement per card, ever: +1 Attack Power (Attacks) or +1 Guard (Defenses). The printed Focus
  cost stays: the Stamp is the price. The Forge's before/after builder shows it exactly like the mockup
  (Original / Refined preview, "Power 2 → 3", "Cost 3 → 3, paid with a Stamp").
- **Where it counts:** only the owner's copies, only in matches on the fairness list. The opponent who buys the same
  card gets the printed card.
- **Being seen:** a refined card on its own is almost never met (see Measured: bought in about 1 match in 100), so
  each refined card is also placed once in the owner's opening Market row, the way a Forge Five card is. Refined cards
  and the Forge Five share the five Forge slots, so a match carries at most five player-made or player-refined cards
  in its Market. (Owner question 3 offers the alternative.)
- **Undo:** a refinement can be returned within the same visit for the Stamp back; after that it is permanent.

### B3. Data files

`content/fighter-upgrades.json` (new), validated by a schema and a test, read by the app and handed to the engine:

```json
{
  "material": { "id": "gold-star", "name": "Gold Star" },
  "sizeLimit": { "winRatePoints": 3.5, "probe": "scripts/probes/forge-upgrade-probe.mjs" },
  "fighterCommendation": {
    "price": 1,
    "options": [
      { "id": "conditioning", "label": "Conditioning", "effect": { "kind": "maxHp", "amount": 1 } },
      { "id": "fast-tracked", "label": "Fast-tracked", "requires": "beltAbility", "effect": { "kind": "beltAbilityFromStart" } },
      { "id": "second-wind", "label": "Second Wind", "requires": "noBeltAbility",
        "effect": { "kind": "ability", "trigger": "startOfTurn", "condition": "hpAtOrBelowHalfMax",
                    "action": "heal", "amount": 1, "limit": { "per": "game", "count": 1 } } }
    ]
  },
  "cardRefinement": {
    "price": 1, "perCard": 1,
    "eligible": { "decks": "market", "subtypes": ["Attack", "Defense"] },
    "options": [
      { "id": "power", "subtype": "Attack", "stat": "Attack Power", "amount": 1 },
      { "id": "guard", "subtype": "Defense", "stat": "Guard", "amount": 1 }
    ],
    "openingRow": true
  },
  "sources": [{ "kind": "clearance-level", "levels": [8, 12, 16, 22, 26, 30] }, { "kind": "story-mode", "note": "granted by Story Mode v2 data" }]
}
```

`content/packs.json` gets a `gold-star` reward kind at those six levels, the same way `forge-slot` was added.
Story Mode v2 grants Stamps with the same reward kind in its own data.

### B4. How the engine receives upgrades (no ID branching)

- A new table option, `seatUpgrades`, beside `customCards` in `engine/table-options.mjs`: a list per seat,
  `[{ seat: 0, fighter: { kind: "maxHp", amount: 1 } , refinements: [{ catalogId, stat, amount }] }]`. It is checked
  against `fighter-upgrades.json` (passed in as data, like the Forge menu): a kind not in the file, an amount over
  its bound, more than five refinements or a refinement of a non-Market card is refused, never guessed.
- The engine applies them when a player is made and when a card instance is created for that seat:
  `maxHp` adds to HP; `beltAbilityFromStart` registers the Belt-gated ability from the first turn through the existing
  `characterAbilityUnlocked` path; `ability` runs through the existing effect-program vocabulary (`startOfTurn`,
  `hpAtOrBelowHalfMax`, `heal`, a per-game limit), so Second Wind is data, not a new resolver; a refinement adds its
  amount to the stat on that seat's instances of the named card (the catalog ID is data from the table, exactly as
  `customCards` names its cards). The opening-row placement reuses `openingRowGuarantees`.
- A table without `seatUpgrades` deals exactly as today, so engine fingerprints and every saved replay are unchanged
  (a golden test proves it). The option is recorded in the setup, so saves, replays and postcards rebuild exactly.
- **The fairness rule in one place.** The app's host (`withUpgrades(activity, table, profile)`, next to
  `withForgeFive`) reads the Forge Five's `forgeFive.activities` and `forgeFive.excluded` lists, never a second copy.
  It adds upgrades only for the human seat, never on an event launch or a resume, never for the computer, and not when
  the Play setup's "My upgrades" switch is off. A test walks every activity and every event kind.

### B5. Measured

`node scripts/probes/forge-upgrade-probe.mjs 2000 both` (Certified bot in both seats, the upgraded seat alternating by seed,
paired against the same seeds without the upgrade, 95% interval). The refinable card is a seeded pick from each
printing's Common Market Attacks costing 3 or 4 Focus. Everything is seeded: the second run's baselines matched the
first run's exactly (48.3% and 48.2%).

| Upgrade | First Printing | Second Printing | Within +3.5? |
|---|---|---|---|
| Conditioning: +1 max HP | **+2.6 ± 0.7** (53 turned to wins, 0 to losses) | **+2.7 ± 0.7** (54 / 0) | Yes |
| Second Wind as proposed: once per game, heal 2 at half HP or less | +4.6 ± 0.9 (92 / 0) | +5.1 ± 1.1 (114 / 13) | **No** |
| Second Wind, trimmed: heal 1 | **+2.2 ± 0.6** (44 / 0) | **+2.4 ± 0.7** (53 / 5) | Yes |
| One refined Market Attack (+1 Attack Power), not placed | −0.1 ± 0.1 | −0.1 ± 0.1 | Yes, but invisible |
| One refined Market Attack, 1 Focus cheaper for its owner, not placed | +0.1 ± 0.2 | +0.3 ± 0.2 | Yes, but invisible |
| Control: the same card placed once in the opening row, not refined | +1.7 ± 2.3 | +0.2 ± 2.3 | (placement alone) |
| **One refined Market Attack (+1 Attack Power), placed in the opening row** | **+3.5 ± 2.3** | **+2.1 ± 2.3** | At the limit (First Printing) |
| Ceiling: +1 max HP and three refined Market Attacks, not placed | +2.8 ± 0.7 | +2.8 ± 0.7 | Yes |
| Fast-tracked (proposal, 21 fighters with a Green Belt ability) | +2.0 ± 1.6 | +0.9 ± 1.7 | Yes |

Baseline win rate of the upgraded seat: 48.3% (First Printing) and 48.2% (Second). Refinable pool: 17 Common Market
Attacks at 3 or 4 Focus in the First Printing, 66 in the Second. 2,000 seeds took about 18 minutes per printing for
the seven upgrades; the trimmed Second Wind was a second run on the same seeds (`only=second-wind-1`). Fast-tracked is
the proposal's measurement, not re-run.

What the numbers say:

- **Conditioning fits**, and matches the proposal's numbers to a tenth of a point, which checks the probe.
- **Second Wind as proposed is too big** (+4.6 and +5.1): 78% of matches reach half HP, so it nearly always fires,
  and 2 HP at that moment is worth more than 2 HP at the start. **Trimmed to heal 1, it fits** (+2.2 and +2.4). The
  plan uses heal 1. Owner question 7 asks whether you prefer that or a stricter trigger.
- **A refined card left to chance does nothing.** The upgraded seat bought its one refined card in about 1 match in
  100 (300-seed check: 1%; any of three: 2%), so the refinement never shows. That is fair but pointless.
- **Placed once in the opening row, a refinement is felt and stays near the limit.** Placed and refined measured
  +3.5 and +2.1; the same placement without the refinement measured +1.7 and +0.2, so the refinement's own share is
  about +1.8 to +1.9 points. Placement reshuffles the Market, so these two rows are noisy (±2.3); before B2 ships it is
  re-run at 6,000 seeds, and if the First Printing's placed-and-refined row stays above +3.5 the refinement is trimmed
  to the owner's copies costing 1 Focus less (measured unplaced at about +0.1 to +0.3) instead of +1 power.
- **Stacking is bounded by design.** One fighter commendation (at most +2.7) and refined cards sharing the five Forge
  slots. The worst stack a player could build (a commendation and five placed refinements) has not been measured; B2
  measures it and caps refined cards per match at whatever keeps it within +3.5 more than the commendation alone,
  with two as the starting cap.

## Build order

| Step | What | Done when |
|---|---|---|
| A1 | Pose sheet, game names, manifest families and thumbnails, the 172-pose test | Every pose placed through the sheet on 360, 390 and 430 px, light and dark, keyboard only and touch only |
| A2 | Draft autosave and Resume banner | A draft survives a closed tab and a reload in all 12 contexts |
| A3 | `forgeReadiness`, the "Updated by the Forge" note, the property test | 2,000 random designs never throw; a broken stored design sits out with its reason |
| A4–A5 | Change list on every width, Save below the builder, the Market line | The mockup's order on phone and desktop; the line read with the button by a screen reader |
| A6 | Performance budget checks in Playwright | Budgets above met under throttling |
| B1 | Stamps in the career, Clearance Level grants, Fighter Upgrades screen, `seatUpgrades` for `maxHp`, `beltAbilityFromStart`, `ability` | Golden fingerprints unchanged; fairness test walks every activity; probe within the limit |
| B2 | Card refinement in the Workshop, opening-row placement, shared Forge slots | Probe within the limit on both printings |

Each step runs `npm test` and `npm run build`, checks light and dark on 390 × 844, 360 × 780, 430 × 932, tablet and
desktop, keyboard and focus, reduced motion (the Stamp press simply appears), and adds an entry to
`docs/owner-decisions.md` through the owner.

## Questions for the owner

1. **Refinement price:** should a refined card keep its printed Focus cost (the Stamp pays, as planned) or cost more,
   as the mockup shows ("Cost 3 → 4")? Costing more makes a refinement a sidegrade rather than an upgrade.
2. **How many Stamps:** six from the Clearance Level track (Levels 8, 12, 16, 22, 26, 30) plus whatever Story Mode
   v2 grants. Is that rare enough, or too rare for 41 fighters and a favourite card or two?
3. **Refined cards in the Market:** share the five Forge slots with the Forge Five (planned), or get their own slots?
4. **Fighter sprite packs in the Forge:** the 33 fighters' 32-pose mat sprites (927 files) are not in the Forge.
   Should v6 bring them in as card art (they need lighter copies and measured boxes first)?
5. **One commendation or more:** Shape 1 allows one upgrade per fighter. Should a second Stamp on the same fighter
   ever do anything (it would need to fit the same +3.5 limit in total)?
6. **Story Mode board runs:** count upgrades there (they are earned there), although the Forge Five sit those runs
   out today?
7. **Second Wind:** the proposal's "heal 2" measured about +5 points, over the limit. Is "heal 1" right, or would you
   rather keep heal 2 with a stricter trigger (a third of HP or less, not yet measured)?

## Part B as built (2026-12-11)

**In plain English.** Gold Stars work. The Forge has a fifth page, **Workshop**, with a brass Stamp counter
and its receipts, **Fighter Upgrades** for any fighter (also reached from the fighter's Personnel File), and **Refine
a card**. A filed upgrade shows on the mat: 26/26 HP with Conditioning, the fighter plate's "Field Commendation" line,
the Loadout's "Max HP 26: Fighter 25, Field Commendation · Conditioning +1", a "Field Commendation: … heals 1" line in
the log when Second Wind fires, and a brass "Ref +1" mark on a refined card in hand. The Play setup's Table tab has a
"My upgrades" switch for a printed-stat match. Two changes from the plan, both from the measurements: **one refined
card a match**, not two, and refinement is **First Printing cards only** for now.

### What changed from the plan, and why

| Plan | Built | Why |
|---|---|---|
| Refined cards per match: start at two | **One** (`cardRefinement.maxPerMatch: 1`); the player picks which ("Play this one instead") | Conditioning and two placed refinements measured +6.5 on both printings (6,000 seeds), +3.9 over Conditioning alone: over the +3.5 rule. With one: +3.4 (First) and +2.8 (Second) over Conditioning alone, within the rule; the First Printing is close to it. |
| Refinement re-run at 6,000 seeds before shipping | Done | +1 Attack Power placed: +2.1 ± 1.3 (First) and +2.0 ± 1.3 (Second). The earlier +3.5 was noise (±2.3). No fallback needed. |
| +1 Guard on a Defense | Measured | +1.8 ± 1.4 (First), +1.0 ± 1.3 (Second). |
| Refine cards "in either printing" | First Printing cards only | The Workshop cannot yet tell which Second Printing cards run on the mat. A Second Printing table carries the commendation but no refinements; the Play setup and the Workshop both say so. |
| Second Wind "through the existing effect-program vocabulary" | A small data vocabulary in `engine/seat-upgrades.mjs` (`startOfTurn`, `hpAtOrBelowHalfMax`, `heal`, per-game limit) | The First Printing engine has no effect-program runtime for fighters; the vocabulary is data-driven and refuses anything it does not know. |
| `stamps: { earned, spent }` in the career state | A separate Workshop record (`paper-fu-forge-workshop-v1`): grants and spends as a ledger | Saves and accounts belong to another team. The record sits under the same storage prefix, so the profile bundle and save codes carry it with no change to their code. |

### Measured (as shipped, `content/fighter-upgrades.json` `measured`)

| Upgrade | First Printing | Second Printing | Seeds |
|---|---|---|---|
| Conditioning (+1 max HP) | +2.6 ± 0.7 | +2.7 ± 0.7 | 2,000 |
| Fast-tracked | +2.0 ± 1.6 | +0.8 ± 1.7 | 2,000 (fighters with a Belt ability) |
| Second Wind (heal 1) | +2.2 ± 0.6 | +2.4 ± 0.7 | 2,000 |
| Refined Attack, +1 Attack Power, placed | +2.1 ± 1.3 | +2.0 ± 1.3 | 6,000 |
| Refined Defense, +1 Guard, placed | +1.8 ± 1.4 | +1.0 ± 1.3 | 6,000 |
| Stack: Conditioning and one refined Attack, placed | +5.9 ± 1.6 (Conditioning alone +2.5: the refinement adds +3.4) | +5.5 ± 1.6 (+2.7 alone: adds +2.8) | 4,000 |

`tests/career/fighter-upgrades.test.mjs` fails if any shipped option is unmeasured, measured on fewer than 2,000 seeds, over
+3.5 on either printing, or if the stack adds more than +3.5 over the commendation alone. It also replays 40 seeded
duels a printing through the real table option, to catch an upgrade dealt far bigger than measured.

### Where it lives

- Data: `content/fighter-upgrades.json` (material, options, size limit, measurements); `content/packs.json`
  `gold-star` rewards at Levels 8, 12, 16, 22, 26 and 30.
- Engine: `engine/seat-upgrades.mjs`, the `seatUpgrades` table option (`engine/table-options.mjs`), and small hooks in
  `engine/game-base.mjs` (the table check, starting HP, the Belt ability unlock, the start of a turn, the opening Market
  row, a bought card). A table without the option deals
  exactly as before (golden digests in the test).
- App: `app/forge/workshop.ts` (wallet, receipts, spends, refunds), `app/forge/workshop-store.ts` (storage, and
  `grantGoldStars(source, count)` for Story Mode v2), `app/forge/workshop-table.ts` (the fairness rule, read from
  the Forge Five's activity lists), `app/forge-workshop-panel.tsx`, `app/career/fighter-upgrades-panel.tsx`,
  `app/cards/refined-mark.tsx`.
- For Story Mode v2: call `grantGoldStars("story:<chapter or arc id>", count)` when a chapter or arc is
  completed. Each source pays once, however often it is reported.

### Part B review (2026-12-11)

Checked in the browser (light and dark; 390, 360 and 430 px phones and desktop): Stamps earned from the Clearance
Level track, a commendation filed and a card refined in the Workshop, an own Quick Duel on 26/26 HP with the fighter
plate's Field Commendation line, and a Daily Bout and a pass-and-play duel on 25/25 with no upgrade. One fix: a stored
spend now counts only while the Stamps the career earned cover it (`paidUpgrades`, oldest spends first). Before, a
hand-edited record could list spends it never earned, and a career with fewer levels than the record kept every
upgrade. Uncovered upgrades are kept but sit out of matches, the Workshop says how many, and they play again once
enough Stamps are earned. The Refine and File buttons now announce "You have no Gold Star to spend" when there
is none, where before a press did nothing.
