# Durability as a house rule: plan

Status: all three steps are built on branch `durability-house-rule`: step 1 (engine option and dual pricing), step 2
(card repricing and rewrites) and step 3 (UI). The engine plays without wear unless a table asks for
`houseRules: ["durability"]`, and every Weapon and Armor prints its permanent price with its Wear price beside it. The
lifetime table is frozen after two passes on the repriced pool, every Weapon and Armor is in band and passes R21 at both
prices (the validator now refuses anything else), and the results are in section 2.13. Play setup offers the switch
(Second Printing only); what step 3 built, and where it differs from section 2.6, is in section 2.14.

Owner request (Tommy): "I just decided, durability should be a house rule, not a mandatory thing, so unfortunately this
means a toggle of some kind (easy) and variable card costs? (More difficult). That means for attack AND defense cards
which may mean rewriting some of them... Sorry".

This plan merges two independent designs. Designer 1 led on pricing and rules; Designer 2 led on player experience.
Where they disagreed, the stronger choice is taken and the source is noted as **[D1]**, **[D2]** or **[lead]** (a
correction or new measurement made while merging).

---

## Part 1. In plain English

### What changes for players

- **Durability becomes an optional house rule in the Second Printing. It is off by default.** With it off, Weapons and
  Armor last the whole match, like Gear does today. With it on, they wear out and can break, as they do now.
- **The First Printing does not change.** It never had item wear and never will.
- **Gear does not change.** It never wears, so it stays permanent and keeps its one price in both modes.
- **To turn it on:** Play → Step 3 "Rules & difficulty" → the House rules tab → the "Durability" switch. This is a
  choice for one match, so it lives in Play setup. There is no new Settings button. [D1 + D2]
- **Every Weapon and Armor card shows two prices.** The big number on the coin is the normal price, for an item that
  lasts the whole match. A small "Wear" tab shows the cheaper price you pay when Durability is on. During a match the
  coin always shows the price you are actually charged. [D1 + D2]
- **When Durability is on**, the mat shows a small "DURABILITY" stamp. When an item breaks, you get a "Snap!" message,
  a commentary line and a short paper-tear effect (no movement if you have reduced motion turned on). [D2]
- **Quality (Flimsy, Office Grade, Reinforced, Industrial)** stays printed on the card, but it only matters with
  Durability on. With it off, the Quality line is shown greyed out with a note saying so. [D2]

### Why prices go up a little

An item that never breaks is used more often, so it is worth more. We measured this in seeded bot matches across the
whole fighter roster:

| Item | Uses per match if it never breaks | Uses if it can break (Office Grade) |
|---|---|---|
| Weapon | 3.7 | 2.4 |
| Armor, one zone | 1.6 | 1.3 |
| Armor, two zones | 3.6 | 2.3 |
| Armor, every zone ("Any") | 5.6 | 2.5 |

A second test confirmed that an item's value really does scale with how often it is used: a never-breaking Weapon used
2.75 times as often gave its owner 2.74 times the winning edge. [D1]

So the normal (no-wear) price charges for those extra uses. On average a Weapon goes up about 1.7 Focus, one- and
two-zone Armor about 0.7 to 0.9 Focus, and every-zone Armor about 3 Focus. The Wear price is simply today's price, with
one fix: an item never costs more because it can break. That fix only changes two Industrial cards (Desktop Guillotine
7 → 6, Dojo Door 5 → 4). [D1]

After step 2 (section 2.13): a Weapon now costs 6.4 on average (Wear price 4.5; today 4.5) and an Armor 5.1 (Wear price
4.0; today 4.3). Because some cards were rewritten, 17 of the 118 Wear prices now differ from today's price, not 2.

### Which cards need rewriting

With the recommended limit (a Common Weapon or Armor costs at most 7, a Rare at most 8), **12 cards** need a real
change. Most are every-zone Armor with a rider, which would become the most expensive Commons in the game. The usual fix
is to cover two zones instead of every zone. Names, flavor and card IDs stay the same. About 15 more cards need only a
tiny trim to meet the existing rounding rule, and about 20 cards need one line of text ("Flimsy: breaks quickly") made
conditional on Durability. The full list is in section 2.8. If you would rather allow Commons up to 8, only 3 cards
need a real rewrite.

After step 2 (section 2.13): 28 Weapons and Armor changed their rules and 12 more changed only a wording line. The
final price table charges every-zone Armor more than this estimate did, so 13 of the 16 every-zone Armor now cover two
zones or one. A card that passes every check keeps its rules unchanged.

### What we need from you

The owner questions are at the end (section 2.12). The most important ones: is "off by default" right; is a limit of
7 for Commons and 8 for Rares right; and are you happy for Weapons and Armor to cost a little more by default?

### Decision paragraph (for docs/owner-decisions.md once approved)

Durability (item wear) is now an optional house rule for the Second Printing, off by default; the First Printing is
unchanged and Gear stays permanent in both modes. A table turns it on in Play → Rules & difficulty → House rules, and
the match setup records it, so saves and replays rebuild the same game. Without Durability, Weapons and Armor last the
whole match, so their printed price counts every use they get in a typical six-round match: Focus per point of stat and
"when it Hits / when it Blocks" riders are priced from one generated lifetime table measured in seeded matches across
the full roster. Each Weapon and Armor also prints a smaller Wear price, used when Durability is on; it is today's
Quality-based price, except that an item never costs more because it can break. A Common Weapon or Armor costs at most
7 and a Rare at most 8; 28 Weapons and Armor get small rule changes to fit (most every-zone Armor now covers two zones),
keeping their names, flavor and IDs, and both prices follow the existing rounding rule.

---

## Part 2. Technical plan

### 2.1 Where the two designs disagreed, and what this plan takes

| Point | Designer 1 | Designer 2 | This plan |
|---|---|---|---|
| Name and id | "Durability", `durability` | "Wear and Tear", `wear-and-tear` | **"Durability"**: the owner's own word, and the engine path is already `equipment.durability`. "Wear and Tear" is offered as an owner question. |
| Match length | 8.3 rounds | 6.3 rounds | **About 6.3 [lead]**. D1 sampled only fighters 0 to 3 (Auntie Parry, Baron von Backflip, Blurred Monk, Boo-Fu), who play long matches. Re-running D1's probe over the whole roster gives 6.31 to 6.43 rounds, matching D2 and the "about 6" in the guidelines. |
| Pricing method | Per-use price per point, anchored per family; one averaged rider factor | One lasting multiplier per family (×1.5 Weapon, ×2 Armor) | **D1's method on D2's sample [lead]**. Per-use anchoring avoids compounding the Any-zone premium with the lifetime ratio. The rider factor is per coverage, from the same generated table, instead of one average. |
| Wear price | Today's formula, stat per point capped at the permanent rate | Today's formula unchanged | **D1**: capped, so an item is never worth more because it can break. |
| R21 rounding | On the printed (permanent) price only; Wear price is derived | On both prices | **D1**: the writer controls the printed price; the Wear price is derived mechanically. |
| Price band | Common ≤ 7, Rare ≤ 8 | Only 1 to 9 | **D1**. Every other Second Printing family tops out at 6, so an 8-Focus Common would stand alone. The looser band is an owner question. |
| Data field | `priceVariants` | `fpCostByHouseRule` | **D2's name**, used the same way end to end (`costByHouseRule` in authoring, `fpCostByHouseRule` in the edition pack). It names the house rule explicitly. |
| Engine repricing | New function with WeakMap cache; First Printing throws | `applyHouseRuleCosts` in table-options.mjs; refuses double repricing | **D2's function and refusal plus D1's cache and First Printing refusal.** |
| Where the default lives | Second Printing data clone only (JS) | Canonical `content/dojo-game.json` | **D2 (canonical JSON)**, per AGENTS.md, plus an `editions` tag that the engine checks generically **[lead]**. |
| UI | Coin, brass Wear tab, Market stamp | Coin with crack notch, paper chip, muted Quality, Buy glyph, mat stamp, break toast | **D2's UI**, using D1's "Wear N" wording. Paper chip, not brass (brass means certification). |
| Which modes honour it | Not covered | Own Play matches only; shared and story modes stay default | **D2**. |
| Old Second Printing saves | Add "durability" to old tables with no rules revision | Owner question | **D1's migration as the recommendation [lead]**. The Wear price equals today's price for 116 of 118 cards, so old replays stay nearly exact with it. |
| Build order | Not split | Five steps | **Three steps**, as the brief asks. D2's probe iteration is folded into step 2. |

Note on the probes: Designer 2 reported accidentally editing Designer 1's `uses.mjs` in the shared scratchpad. None of
the numbers in this plan depend on that file. The lead's probes are in
`/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/lead/`: `roster.mjs`,
`roster2.mjs`, `life.mjs` and `price.mjs`, with outputs `on.json`, `off.json`, `rows-off.json` and `prices.json`. They
are read-only against the worktree. Step 1 replaces them with a reproducible generator inside the repository.

### 2.2 Measurements (provisional; step 1 regenerates them)

These come from seeded Master-vs-Master Second Printing matches, fighters paired across the whole roster
(`fighters[seed % n]` against `fighters[(seed*7+3) % n]`). There were 400 matches with wear off and 240 with wear on.
G is the number of qualifying uses from equip to match end for an item that never breaks.
E[min(T_q, G)] uses `analyzeDurability(q)` from `engine/durability.mjs` against the measured G histogram.

| Coverage | Items | E[G] | Flimsy | Office Grade | Reinforced | Industrial | E[G] / Office |
|---|---|---|---|---|---|---|---|
| Weapon | 689 | 3.73 | 1.95 | 2.43 | 2.86 | 3.26 | 1.54 |
| Armor, one zone | 271 | 1.64 | 1.17 | 1.33 | 1.45 | 1.55 | 1.23 |
| Armor, two zones | 88 | 3.64 | 1.82 | 2.29 | 2.71 | 3.13 | 1.59 |
| Armor, Any | 177 | 5.56 | 1.91 | 2.53 | 3.19 | 4.01 | 2.20 |

- Matches last 6.3 to 6.4 rounds (median 6). Equipment is equipped around round 4 to 5.
- Value is proportional to uses [D1]: with one copy equipped in round 1, the use ratio (2.75) matched the win-edge ratio
  (2.74).
- R39's Quality spread (0.5 / 1 / 1.25 / 2) is wider than the measured, match-capped spread (about 0.8 / 1 / 1.2 / 1.4
  for Weapons). The Wear price inherits R39 for now; re-deriving R39 is a later balance step (owner question). [D1 + D2]

### 2.3 Pricing formulas

One generated lifetime table drives both prices. Nothing is hand-set per card. `q(x)` rounds to the nearest 0.25.

**Permanent price P (printed on the coin; the default game)** [D1, parameters re-measured by lead]

```
P = base                                   (1, or 0.5 for two Hands: unchanged)
  + statPoints × Ppoint(coverage)
  + Σ onHit/onBlock rider × Fperm(coverage)
  + Reimburse keyword price × Fperm(coverage) / 1.5
  + start-of-Yell and Hide riders × 3,  onEquip and once-per-game riders × 1   (unchanged)
  + Focus Value, cross-family and other existing terms                         (unchanged)
Quality has no effect on P.
```

- Weapon: `Ppoint = q(2 × E[G_weapon] / E[min(T_Office, G_weapon)])`
- Armor, anchored per use on one-zone Office Grade (today 1 Focus per point):
  `Ppoint(cov) = q(1 × E[G_cov] / E[min(T_Office, G_one)])`
- Rider factor: `Fperm(cov) = min(3, q(1.5 × E[G_cov] / E[min(T_Office, G_cov)]))`. The cap of 3 equals Gear's lasting
  factor (R33).

Provisional values from the table above:

| | Weapon | Armor, one zone | Armor, two zones | Armor, Any |
|---|---|---|---|---|
| Today, per point (Office Grade) | 2 | 1 | 1.75 | 2.5 |
| Ppoint, permanent | 3 | 1.25 | 2.75 | 4.25 |
| Rider factor Fperm (today 1.5) | 2.25 | 1.75 | 2.5 | 3 |

Rounding: ceiling, as today. R21 (no fraction under 0.25) is enforced on P only. Cost range 1 to 9. (Step 2 also holds
W to R21, unless W is the minimum 1 or clamped to P: on origin/main R21 already held these cards' single price, which is
now W, so the Durability game keeps that standard.)

**Wear price W (under the Durability house rule)** [D1]

```
W = today's R22/R27/R33/R39 formula, except
    stat per point = min(R39(Quality) × today's per-point price, Ppoint(coverage))
Riders keep ×1.5 / ×3 / ×1. Rounding: ceiling. Clamp 1 ≤ W ≤ P.
```

Because every printed card already passes R21, W equals today's price for 116 of 118 cards. Only the capped
Industrials move: Desktop Guillotine (DDB-WPN-CORE-001) 7 → 6 and Dojo Door (DDB-DEQ-CORE-010) 5 → 4. W ≤ P holds for
all 118 cards at the provisional parameters.

**New rulings for docs/card-writing-guidelines.md**

- **R45 Permanent Equipment price.** Weapons and Armor print P. Ppoint and Fperm come from
  `redesign/shared-effects/lifetime-model.json`. Band: P ≤ 7 for a Common and P ≤ 8 for a Rare.
- **R46 Wear price.** Derived, never authored: the formula above. R22, R27, R33 and R39 now define the Wear price. The
  validator checks 1 ≤ W ≤ P.
- R32 (near-identical cards) is checked at P.
- Confirm "about 6 rounds" in the guidelines (measured 6.3).

**Price curves at the provisional parameters** (count of the 118 Weapon and Armor cards at each price)

| Price | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 10 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| Today | 4 | 12 | 43 | 48 | 10 | 1 | | | |
| W (Wear price) | 4 | 12 | 44 | 47 | 11 | | | | |
| P (before rewrites) | | 2 | 14 | 16 | 53 | 21 | 9 | 2 | 1 |

Average P minus today's price: Weapons +1.65, one-zone Armor +0.67, two-zone Armor +0.89, Any-zone Armor +3.13, all
cards +1.59.

### 2.4 Data shape

**Canonical content**

- `content/rules.json` → `houseRules` gets a new entry:

  ```
  { id: "durability", name: "Durability", category: "Equipment",
    summary: "Weapons and Armor wear out with use and can break; they cost their smaller Wear price.",
    rule, notes, editions: ["second-printing"],
    quickDuel: { status: "supported", reason } }
  ```

  The `editions` field is new, generic and optional; leaving it out means every edition. [D1 + D2]
- `content/dojo-game.json`:
  - `definition.equipment.durability = { enabled: false, editions: ["second-printing"], summary: "Second Printing only; the First Printing engine never reads this." }`
  - Add a `houseRules` variant: `{ "id": "durability", "editions": ["second-printing"], "set": { "equipment.durability.enabled": true } }`
  - Regenerate `app/data/game-definition.json`. [D2]
- `scripts/check/check-generated-game-data.mjs`: every `editions` value must name a real edition, and a rule's `editions`
  must match its variant's. [D2]

**Authoring pipeline** (`redesign/shared-effects/`)

- `cards.json`: `cost` = P. New `costByHouseRule: { durability: W }` on Weapons and Armor only.
  `costCheck` = the P breakdown plus `byHouseRule: { durability: { …W breakdown } }`.
- `lifetime-model.json` is new and generated, never hand-written, by `balance-probe.mjs --lifetime`. It holds the
  seeds, the roster pairing rule, the G histograms per coverage, the derived Ppoint and Fperm values, and the R39
  values. [D1]
- `build.mjs` → `models.json`: `cost` = P and `costByHouseRule` (left out when W = P). The QUALITY rail entry gains
  `houseRule: "durability"`, so the face can mute it. [D2]

**Edition pack** (`content/editions/second-printing/cards.json` and `runtime.json`)

- `fpCost` = P, plus `fpCostByHouseRule: { "durability": W }`.
- `scripts/build/build-cards.mjs` emits it, and `engineCard` copies it.

### 2.5 Engine

- **`engine/table-options.mjs`**
  - `resolveHouseRules(definition, requested, edition)`: refuses a house rule whose variant lists `editions` that do
    not include the table's edition. The edition is `data.edition`; `createSecondPrintingData` stamps
    `"second-printing"`, and when it is missing the edition is `"first-printing"`. A First Printing table asking for
    `durability` throws, with a test. No card or rule is named in the code. [D1 refusal, made generic by lead]
  - New pure function `applyHouseRuleCosts(data, houseRules)`, modelled on `applyExperiments`:
    - It copies only the cards whose `fpCostByHouseRule` names an active rule. It sets `fpCost` and keeps
      `printedFpCost`.
    - It throws if two active rules would reprice the same card.
    - Results are cached in a WeakMap keyed by data, like `applyCustomCards`.
    - With no matching rules it returns `data` unchanged (the Special Case: no copy). [D2 + D1]
- **`engine/game-base.mjs`**: one call to `applyHouseRuleCosts` after `applyCustomCards`. The Market, `purchasePlan`,
  Belt and status discounts (`minimumPrintedCost` reads the active price; document this), bot `cost()` and the
  effect-program `fpCost` reads all see the active price with no other change.
- **`engine/game.mjs`**
  - Choose a wear policy once in the constructor from `this.definition.equipment.durability.enabled`. When wear is
    on, the policy holds today's seeded behaviour. When it is off, the policy does nothing: `markUse`, `itemState`,
    `settleWear` and `repair` create no state, roll no d100 and emit no `equipment-broke`, and the RNG stream is
    untouched. This uses one polymorphic object instead of four `if` checks (clean code G23). [lead, from D1 + D2]
  - Wear-on behaviour (`settleWear`, `equipment-broke`, Scrap) does not change.
  - Learned Combos and Locations that mention "unbroken" or "repair" are not dealt yet. When they are, with wear off,
    items are never broken and repair does nothing. [D2]
- `engine/custom-cards.mjs`: no change now. When the Forge adds Equipment, it prices from the same lifetime table. [D1]
- Bots value cards by their active price and ignore Quality. That is acceptable for now. [D1 + D2]

### 2.6 UI (light and dark are co-equal; 44px targets; reduced motion)

All of this is presentation only. No `app/play/play-setup.tsx` contract changes.

- **Play setup** [D2]
  - `app/play/house-rules.ts` adds `editions` and `houseRulesFor(edition)`.
  - The House rules tab (`Switch`, 44px) shows "Durability" with: "Weapons and Armor wear out and can break; they cost
    their smaller Wear price. Second Printing only."
  - On a First Printing table the switch is disabled with the hint "Only the Second Printing has item wear." The saved
    preference is kept.
  - `withEdition` (`app/play/editions.ts`) drops rules whose `editions` exclude the edition, so a First Printing setup never
    records the rule.
  - The badge count, the Step 3 summary ("Custom: Durability") and "Reset to defaults" work as they do today.
- **Modes** [D2]
  - Your own Play matches honour it. Today that means Quick Duel on the Second Printing.
  - These modes already hard-code `houseRules: []` and stay on the default: Daily Bout, Quarterly Review, Kata
    Problems, Case Files, Job Board, Orientation, Fundamentals, campaigns and story, Personnel sparring, Corporate
    Ladder, Card Forge, and online play.
  - Fight a Friend (pass-and-play and postcards) stays off in version 1.
- **Editions copy**: the Second Printing blurb changes "item wear" to "optional item wear (the Durability house rule)".
- **Card face** (`app/cards/card-face.tsx`, `app/cards/card-face.css`) [D2 layout, D1 wording]
  - Outside a match, the coin shows P. A small paper chip owned by the coin shows a crack glyph and "Wear W". Its
    aria label is "Costs 7. With Durability: 4." There is no chip when W = P.
  - In a match with Durability on, the coin shows W with a crack notch drawn in `currentColor`, and the chip reads
    "Printed P".
  - At phone size the chip is hidden; the Buy button and aria labels carry the meaning.
  - Poster and Index Card layouts adapt the chip.
  - Tokens: `--pf-surface`, `--pf-ink`, `--pf-line-strong`. Check 4.5:1 contrast for the chip number in both themes.
    No green, and no brass (brass means certification).
- **Quality rail**: with Durability off, the Quality cell is muted (`--pf-muted`, at least 3:1). Its aria reads
  "Quality Flimsy, only matters with Durability". With it on, it shows normally, and the inspector adds "Usually lasts
  about N uses". Gear has no Quality cell. [D2]
- **Market**: prices come from `game.purchaseCost`. With the rule on, the Buy button on `PhoneDesk` and `PlayCard`
  shows the crack glyph before the number. aria: "Buy Folding Chair of Destiny for 5 Focus, Durability price". [D2]
- **Mat, only when the rule is on** [D2]
  - Desktop: an ember rubber stamp "DURABILITY" by the round counter.
  - Phone: the same stamp in the menu sheet under "This match".
  - Equipped Weapon and Armor tiles carry a small crack badge.
  - Optional: a first-Ascend coach line.
- **Breaks**: the engine already emits `equipment-broke`; the app does not show it today. [D2]
  - A toast, a commentary line ("Snap! Folding Chair of Destiny broke.") and a polite live-region announcement.
  - The existing `arena-card-fx` paper tear plays. With reduced motion there is no tear travel, only removal plus the
    toast.
  - A guarded haptic is allowed, but never as the only signal.
  - Instant Replay and the Incident Report list breaks.
- **Inspector, dossier and Library**: a price row "7 Focus · 4 with Durability", both arithmetic lines, and the
  Quality explanation. [D1 + D2]
- **Old Second Printing saves** [D1]: new setups record a `rulesRevision`. When the loader finds a Second Printing
  setup with no revision, it adds `durability` to its house rules. After step 2, W equals today's price for 101 of 118
  cards and 28 cards have new rules, so an old replay stays exact only if it never dealt or bought one of the changed
  cards; step 3 must test what a diverging replay shows.
- Search and Rulings pick the rule up from `content/rules.json`, tagged "Second Printing only".

### 2.7 Clean-code notes for the build

- Use one name per concept: "permanent price" (P), "Wear price" (W), "Durability" (the rule). Do not mix in "wear
  cost" or "durability cost".
- No flag arguments. Use two named functions, `permanentPrice(card, lifetime)` and `wearPrice(card, lifetime)`, over
  one shared `priceBreakdown(card, statRate, riderRate)`. Do not write `costCheck(card, { wear: true })`.
- The lifetime table is the single source for Ppoint and Fperm. No constants are duplicated in `standard.mjs`.
- The wear policy is a polymorphic object chosen at construction (Special Case for off).

### 2.8 Card rewrite list (provisional, at the parameters in 2.3)

The validator produces the final list in step 2. All edits go in the `batch-*.mjs` file that owns each card. Names,
flavor and IDs are kept. Every change is one card at a time, with the rewrite shown in the commit.

**A. Out of band: real rewrites (12)**

| Card | Now → P | Suggested fix | P after |
|---|---|---|---|
| DDB-DEQ-CORE-019 Inflatable Sumo Suit (Rare, DEF 2 Any + Barrier) | 5 → 12 | DEF 1 Any + Block Barrier; keep a Rare hook | ~8 |
| DDB-DEQ-CORE-040 Stunt Double (DEF 1 Any + 2 Barrier) | 5 → 10 | DEF 1 one zone + 2 Barrier (slack: small rider), or two zones + 1 Barrier with a condition. Must stay distinct from Bubble Wrap Gi (R32). | 6 to 7 |
| DDB-DEQ-CORE-044 Trash Can Lid (vanilla DEF 2 Any) | 6 → 10 | DEF 2 High/Mid | 7 |
| DDB-WPN-CORE-015 Boardroom Dragon Gavel (+2, two Hands, Yell +1) | 6 → 8 | +1 with start-of-Yell next Attack +2 [D1]. Dropping the rider instead would duplicate Folding Chair of Destiny. Check R32 against Badge-Reel Flail. | 7 |
| DDB-WPN-CORE-035 Breakroom Bench Plank (+2, two Hands, conditional Crumpled) | 6 → 8 | +2 → +1, keep the rider [D1] | 5 |
| DDB-DEQ-CORE-003 Bubble Wrap Gi | 4 → 8 | Any → two zones that fit the Chest slot (High/Mid) | ~6 |
| DDB-DEQ-CORE-004 Buckler | 6 → 8 | Any → two zones | ~6 |
| DDB-DEQ-CORE-007 Cardboard Cutout of Yourself | 4 → 8 | Any → two zones | ~6 |
| DDB-DEQ-CORE-030 No Soliciting Sign | 5 → 8 | Any → two zones | ~6 |
| DDB-DEQ-CORE-037 Sensei's Disapproving Stare | 5 → 8 | Remove 2 Crumpled → 1, or Any → two zones | 7 |
| DDB-DEQ-PPR-001 Bureaucratic Wall | 5 → 8 | Any → two zones | ~6 |
| DDB-DEQ-PPR-003 Expense Report Buckler | 6 → 8 | Any → two zones | ~6 |

Root cause [D2]: every-zone Armor is used about 5.6 times a match when it never breaks. The other 9 Any-zone cards stay
in band, so Any-zone Armor keeps a place in the game. With a looser band (Common ≤ 8, Rare ≤ 9), only Inflatable Sumo
Suit, Stunt Double and Trash Can Lid need rewriting.

**B. R21 trims at P (fraction under 0.25: spend the slack or trim)**

- Weapons: Petty Cash Letter Opener (PPR-003, 6.18), Chipped Coffee Mug (006), Dojo Mop (014), Extension-Cord
  Nunchaku (021), Inbox-Divider Gladius (027), Fire-Door Hatchet (029), Orange Permit Puncher (046), Retractable
  Laser Pointer (049) and Paper-Ream Scythe (054). Their P is 6.03 to 6.2.
- Armor: Emergency Exit Sign (DEQ-012, 7.05), Participation Trophy Shield (032, 6.15), Reflective Safety Vest (035,
  7.05) and Three-Ring Binder Cuirass (042, 5.05). Sensei's Disapproving Stare and Stunt Double are fixed in A.

D2 independently found most of the Weapon trims.

**C. Copy only: weakness, intent or example lines that assume breaking** [D2, confirmed by grep]

Make each line conditional ("With Durability, Flimsy breaks quickly"). Rules text, names and flavor stay.

Pocket Mechanical Pencil, Pool Noodle of Shame, Receipt-Spindle Sai, Paper-Ream Scythe, Tactical Baguette, Envelope
Edge, Red Pen, Bubble Wrap Gi, Cardboard Chestplate, Cardboard Cutout of Yourself, Emotional Support Pillow, Inflatable
Sumo Suit, Layers of Hoodies, Phone Book Chest Guard, Pool Noodle Shield, Stunt Double, Traffic Cone Helmet and
Accordion Folder. Check Fire-Door Hatchet (example) and Emergency Exit Sign (intent and flavor) by hand; they may be
false matches.

**D. Watch in the probe, no change planned**

- Pocket Mechanical Pencil (DDB-WPN-CORE-047, 3 → 6) and Envelope Edge (DDB-WPN-PPR-002, 4 → 7). They were fair partly
  because they broke fast, and now become permanent draw engines. [D2]

**Out of scope, noted**

- Two Weapon pairs look identical (Coat-Hook Swords and Three-Section Tripod Staff; Mop-Handle Polearm and
  Charging-Cable Rope Dart). This predates the change. [D2]
- Gear's ×3 riders are now dearer than Equipment's per-coverage factors in some cases. [D1]

### 2.9 Test plan

Every step finishes with `npm test` and `npm run build` passing.

- **Engine**
  - The default Second Printing table has no wear: no `equipment-broke`, no durability state, the same RNG draw count
    as a game with no Equipment use, and items survive the match.
  - `houseRules: ["durability"]` restores today's breaks bit for bit.
  - `purchaseCost` equals W with the rule on and P with it off. Discounts stack on the active price.
  - `applyHouseRuleCosts` returns the same object when no rule applies, refuses double repricing, and never mutates
    canonical data.
  - A First Printing table refuses `durability`. First Printing seeded whole-match fingerprints are unchanged.
  - Table options record `durability` in canonical order. Save, replay and postcard setups round-trip it.
- **Existing tests that need `table: { houseRules: ["durability"] }`**
  - `tests/engine/game.test.mjs`: the durability test near line 217 and the `equipment-broke` expectation near
    line 684.
  - `redesign/shared-effects/batch-05-mechanics.test.mjs`: near line 54, which tracks `sp().items`.
  - Second Printing seeded whole-match baselines are re-baselined in the same commit, because the default no longer
    rolls wear dice.
- **Pipeline**
  - `lifetime-model.json` is reproducible: the test recomputes Ppoint and Fperm from the stored histograms and
    `analyzeDurability`.
  - For every Weapon and Armor: 1 ≤ W ≤ P ≤ 9, R21 holds on P, R45 band holds, and W equals the R46 formula.
  - Gear has no `costByHouseRule`.
- **UI**
  - The switch exists and is disabled on the First Printing. `withEdition` strips the rule.
  - The card face chip and aria text are correct. The muted Quality cell has its aria text.
  - The break toast and live-region text fire. Reduced motion removes the tear travel.
  - Check by hand: light and dark separately, at desktop, tablet and phone widths. No green, 44px targets, focus
    visible.

### 2.10 Build steps

**Step 1: engine option and dual pricing**

- Engine:
  - `content/rules.json` and `content/dojo-game.json` declarations, and regenerate `app/data`.
  - The `editions` check, `applyHouseRuleCosts` and the wear policy, with tests.
- Pricing:
  - The `--lifetime` generator in `balance-probe.mjs` (full-roster pairing, fixed seeds, at least 400 matches) and
    `lifetime-model.json`.
  - `standard.mjs`: `permanentPrice` and `wearPrice`. `authoring.mjs`, `build.mjs` and `build-second-printing.mjs`
    emit `cost` = P and `costByHouseRule`.
- Handling cards that do not fit yet:
  - In this step R21-on-P and R45 are reported, not enforced. The card list prints from `check-batch.mjs`.
  - Cards outside the band print P anyway; the Second Printing is still behind `secondPrintingPlayable: false`.
- Docs: R45 and R46 in `docs/card-writing-guidelines.md`.
- Finish: update or re-baseline the existing tests, then commit.

**Step 2: card repricing and rewrites**

- Apply lists A to C, one card at a time, in their `batch-*.mjs` files.
- Turn R21-on-P and R45 into validator errors.
- Rebuild the Second Printing content (cards, COVERAGE, TRIALS).
- Re-run the lifetime probe on the repriced pool. Dearer Equipment is bought later and used less [D1 risk 1].
  Regenerate the table and re-check. Stop when no Ppoint or Fperm moves by 0.25 or more, at most two passes. Freeze the
  table.
- Run the balance probe in both modes and record the results. Commit.

**Step 3: UI**

- Play setup switch and edition filtering, card face, Quality rail, Market Buy glyph, mat stamp, break feedback,
  inspector, Library and editions copy.
- The old-save `rulesRevision` migration.
- Verify both themes at all widths. Commit.

### 2.11 Risks

1. **Feedback loop.** G was measured at today's prices. Step 2 iterates the table until it settles. [D1]
2. **The default Second Printing game changes.** No wear, and Equipment costs about 1.6 more on average. Many seeded
   tests shift. The Second Printing is still a preview, which limits the impact on players. [D2]
3. **Equipment becomes a mid-game buy by default.** Watch the opening Market. The balanced opening row may need to keep
   a cheap Weapon visible. [D1]
4. **R39 is wider than measured.** The Wear price inherits this until it is re-derived. [D1 + D2]
5. **The First Printing generated definition gains unread fields** (`equipment.durability` and the variant). Its
   behaviour is protected by the engine `editions` refusal, `withEdition` stripping, and the fingerprint test.
6. **Bot-only probes.** Master bots are coarse. Reinforced and Industrial samples are small. This is not certification.

### 2.12 Owner questions

1. Durability is off unless the table turns it on, and it is Second Printing only. Correct?
2. Name: "Durability", or "Wear and Tear"?
3. Print the permanent price large and the Wear price on a small tab?
4. Band: Common ≤ 7 and Rare ≤ 8 (12 rewrites), or Common ≤ 8 and Rare ≤ 9 (3 rewrites)?
5. Are you OK with Weapons and Armor costing about 1.6 more by default (every-zone Armor about 3 more)?
6. Should Quality stay printed (muted when Durability is off)?
7. Should Fight a Friend later let the host bring Durability, shown on the invite? Would you like a "Durability Week"
   Weekly Incident?
8. Old Second Printing saves: replay them with Durability on (recommended)?
9. Re-derive R39's Quality multipliers from the same probe in a later balance step?
10. Later, align Gear's ×3 riders with the Equipment rider factors?

### 2.13 Step 2 results (Dec 6)

**Lifetime table.** The plan's 400 matches were too few once permanent prices made every-zone Armor a rare buy (its
rate read 4.5 at 400 matches, 3.5 at 1,200 and 4.0 at 2,400), so each pass ran 10,000 seeded matches, which is now the
probe's default.

| Rate | Step 1 | Pass 1 (step 1 pool) | Pass 2 (rewritten pool, frozen) |
|---|---|---|---|
| Weapon, per point / rider | 3 / ×2.25 | 3 / ×2.25 | 3.25 / ×2.25 |
| Armor one zone | 1.25 / ×1.75 | 1.25 / ×1.75 | 1.25 / ×2 |
| Armor two zones | 2.75 / ×2.5 | 2.5 / ×2.25 | 2.5 / ×2.5 |
| Armor every zone | 4.25 / ×3 | 4.25 / ×3 | 5 / ×3 |

Pass 2 moved four rates, so by the plan's rule (at most two passes) the pass 2 table is frozen and the cards were
fitted to it. Three of those moves are small shifts across a rounding line (the Weapon rate went from 3.107 to 3.130
before rounding to the nearest 0.25). The every-zone rate rests on only 360 items, since few every-zone Armor remain,
and has a standard error of about 0.3. Matches still last 6.4 rounds.

**Cards.** 28 Weapons and Armor changed rules and 12 more changed only their weakness or example wording (list C); names,
flavor, IDs, Hands, slots and Quality are unchanged. Changes, in order of preference: spend the slack with a small rider
(often "+1 on your next Attack"), drop or add a condition, move every-zone Armor to two zones (or one), or print Focus
Value 0 (R28, −0.5; equipping it gives no Focus), which keeps an ability exactly as it was. Eleven cards needed a fix
at pass 1 and none at pass 2, so they keep their original rules: Retractable Laser Pointer, Paper-Ream Scythe and (put
back in the step 2 review) Petty Cash Letter Opener, Chipped Coffee Mug, Dojo Mop, Extension-Cord Nunchaku,
Inbox-Divider Gladius, Fire-Door Hatchet, Orange Permit Puncher, Participation Trophy Shield and Three-Ring Binder
Cuirass. The full before and after list is in the step 2 commit message, less those nine.

**Price curves** (118 Weapons and Armor)

| Price | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|
| Today (origin/main) | 4 | 12 | 43 | 48 | 10 | 1 | |
| Permanent price (printed) | | 2 | 14 | 16 | 54 | 30 | 2 |
| Wear price | 4 | 15 | 48 | 45 | 6 | | |

Average Weapon: today 4.52, permanent 6.38, Wear 4.48. Average Armor: today 4.31, permanent 5.14, Wear 4.02. 17 cards
now have a Wear price different from today's price.

Only 4 of the 16 every-zone Armor stay every-zone (Emotional Support Pillow, Padded Gi, Participation Trophy Shield,
Pool Noodle Shield): at 5 Focus per point, any every-zone Armor with a Block rider is above the Common band. Two new zone-only pairs follow the
existing zone cycles (Forearm Guards and No Soliciting Sign; Kote and Bureaucratic Wall). One older identical pair is
gone (Mop-Handle Polearm and Charging-Cable Rope Dart now differ); Coat-Hook Swords and Three-Section Tripod Staff are
still identical.

**Balance probe.** `balance-probe.mjs` (Durability off, the default game) and `balance-probe.mjs --durability` write
`balance-probe.json` and `balance-probe-durability.json` (seeds 3 and 11, 4 pairings, 8 copies stacked for seat 0;
coarse, not certification). Re-run in the step 2 review on the final pool. Seat-0 win rate and average cost:

| Family | No wear (default) | Durability on |
|---|---|---|
| Weapon | 0.661 at 6.38 | 0.719 at 4.48 |
| Armor | 0.569 at 5.14 | 0.548 at 4.02 |
| Gear | 0.635 at 3.77 | 0.625 at 3.77 |
| Attack | 0.727 | 0.771 |
| Defense | 0.118 | 0.259 |
| The 28 rewritten Weapons and Armor | 0.594 | 0.563 |
| Unstacked baseline (8 games) | 0.500 | 0.500 |

No match stalled. The Weapon family's edge over the baseline is similar in both modes, which is what pricing by uses
aims for; the sample is small.

### 2.14 Step 3 results (Dec 6)

Built as section 2.6 describes, with these differences:

- **Edition filtering lives in Play setup, not in `withEdition`.** `withEdition` (`app/play/editions.ts`) is loaded by almost
  every page, and teaching it house rules would pull the 135 KB rules file into the first download. Instead
  `houseRulesForEdition` (`app/play/house-rules.ts`) filters the player's chosen rules for the printing a match
  deals, and Play setup builds its table with it. Every other mode already records `houseRules: []`, and the engine still
  refuses Durability on a First Printing table, so nothing can slip through.
- **The disabled switch stays focusable** (`aria-disabled`), so a keyboard or screen-reader user still reaches the reason
  ("Only the Second Printing has this rule"). The preference is kept on the device and comes back on the Second Printing.
- **The chip wording is "Wear 4" outside a match and "Normal 7" inside a match with Durability on** (section 2.6 said
  "Printed P"; both prices are printed, so "Normal" is clearer). The chip is hidden on small faces (hand and Market
  strips); there the Buy button carries a crack glyph, its accessible name says "Durability price", and the Market shows
  a one-line reminder.
- **The match summary** shows the DURABILITY stamp with a one-line note and a fifth metric, "Items broken".
- **Breaks** show a "Snap!" toast (one per batch), a fight-log line and a commentary line. No paper-tear animation was
  added, so there is nothing to remove under reduced motion. Instant Replay and the Incident Report do not list breaks
  yet.
- **Old saves**: the session setup records `tableRevision: 1`. A Second Printing save without it is rebuilt with
  Durability on (`currentSetup` in `app/mat/engine-session.ts`, used by `restore` and replay codes). A save that no longer
  replays (it dealt or bought one of the 28 rewritten cards) makes `restore` return null, and each page treats it as it
  treats any save that no longer replays. No real pre-Durability save was available; the test replays a whole default
  match from a save with its revision removed and checks that `restore` returns null rather than throwing.
- **Fight a Friend** stamps the table revision in `friendSetup` (step 3 review). Pass-and-play and postcard guests start
  from a hand-built save that goes through `restore`, so without the stamp a new Second Printing friend match would
  have been read as a pre-Durability save and played with Durability on, against section 2.6 ("stays off in version 1").
- The Quality rail cell is muted outside a Durability match; the face reads the rail label `QUALITY` (a presentation
  label, not a card ID) instead of a new `houseRule` field, so no generated card data changed.
- Checked with Playwright in light and dark at 390 px and 1440 px (setup, mat, phone menu, Market, match summary,
  Library grid and dossier, and the First Printing's disabled switch): no console errors and no horizontal scroll.

