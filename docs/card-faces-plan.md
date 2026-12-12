# Card faces: the shape language becomes the standard card

Status: built (steps 1 to 7), Dec 11 to 12. Step 6 (the engine's "why not" query) was approved by the owner on Dec 12 and is built; step 8 waits on ChatGPT's art. The unlock levels stay as built: Case File at Level 2, Two Faces at Level 6. Presentation only. No card data, names, rules text, numbers, art or game rules change.

### Build notes (what shipped, and where it differs from the plan below)

- **Files.** `app/cards/card-frame.ts` (families, placeholder badge and icon masks), `app/cards/card-face-model.ts` (key number and word, zone word, series, summary, `faceSpeech`), `app/cards/card-summary.ts`, `app/mat/why-chip.ts`, `app/cards/card-programs.ts` (effect programs loaded once on demand), `app/cards/card-style-rules.ts` (faces, prints, migration) and `app/cards/card-style.ts` (store and hooks). Faces: `app/cards/card-face.tsx` (dispatcher), `card-face-standard.tsx/.css`, `card-face-case-file.tsx` (today's markup, CSS unchanged in `card-face.css`), `card-face-two-faces.tsx/.css`, shared parts in `card-face-parts.tsx`. Phone hand card: `app/mat/phone-hand-card.tsx`. Tests: `tests/collection/card-faces.test.mjs`.
- **Dark Defense** is the hybrid's mid cobalt `#3a72b8` with cream text, not `#5b9be0` with ink: Defense against Kata under protanopia rises from 6.1 to 19.7 ΔE00. **Dark Combo brass** is `#a67a22` (Attack against Combo under deuteranopia 13.5; ink on it 4.60:1).
- **Why-chips (step 6, Dec 12).** `engine/why-not.mjs` answers `whyNotPlayable(game, seat, card)` and `whyNotPlayableHand(game, seat)` (one read of the legal actions per hand). A card is playable exactly when the engine offers it (its seat's open Defense, Reaction or Reversal window, or a legal action), and then the reason is null; otherwise the reason comes from the engine's own checks (`playWindows`, `handPlayBlock`, `cardPlayBlock`, `turnPlayRestriction`, `defendsWith`, `defenseCovers`, and `preflightFailure` for card programs). It never names a card, writes nothing and never touches the dice. The words for each reason are data in `content/why-chips.json`; `app/mat/why-chip.ts` reads them for the chip, the lifted card's sentence and the screen reader. The phone hand, the lifted card and the desktop hand fan all ask it. Tests: `tests/engine/why-not.test.mjs` (one seeded position per reason on both printings, the parity sweep, no mutation, cost per hand). The vocabulary grew past section 2.9's table; see the table there.
- **Desktop hover pop** shows on screens 1100 px and wider only; the tablet hand strip clips it, and Inspect reads the whole card there.
- **Unplayable drop.** 16 px in the phone fan; the table hand keeps its existing 10 px difference, since its raise states own that variable.
- **Name fitting** uses presentation-only soft hyphens, a 3-line clamp and a 1 px step down for names over 24 characters, not a measured half-pixel fit.
- **Forged cards** read their one-line effect from their own effect records (`faceOf` passes them as `program`); the dealt copy on the mat falls back to its trigger label.
- **Review fixes (phone player pass, Dec 11).** In the phone fan (`.pf-fan`) the badge word sits flush under the badge, no wider than it, because "POWER" and "GUARD" were cut by the next card (to "POWI", "GUAR" at 360); on a numbered card the word names the type, so the spine word gives way to it there. At pip the spine word starts under the badge, since the Focus pill covered its first letters ("ONSUMABLE", "EFENSE"); Two Faces does the same in a fan. A pip card in the Market wears its price tag at the foot across from Focus, so names stop breaking as "Cable-Manag-emen…". The fan behind a lifted card fades as one sheet (each card fading on its own let the names underneath print through). The Case File face keeps today's index chip, hint and ring in both hands, since it has no badge. The First Printing index chip's zone letter and the table preview's detail line are lifted to 10 px. Before and after: the scratchpad's `cardface-shots/review-before/` and `review-after/`.
- **Second review fixes (Dec 11).** In the Library, "In … packs" and "Not in play yet" sit under the card instead of over it, since the pack note covered the one-line effect and the pending stamp ran into the price tag (and was 9 px). The Forge's "Forged · Unofficial" mark sits at the art's foot, clear of the badge word it covered at shelf size, and is scoped to each face so a small face never drops it to 7 px. Long names break at a syllable from `app/cards/card-name-breaks.ts` ("Board-room", "Manage-ment", "Chest-plate", not "Boar-droom", "Manag-ement"). The inspector's labels beside the card are lifted to the 10 px floor; on phones under 400 px its Previous / Next words give way to the arrows (each button still names its card). Behind a lifted card the fan's why-chips are hidden, since only their tails showed. Before and after: `cardface-shots/review2-before/` and `review2-after/`.
- **Measured.** Phone strips at the badge row: 43 to 45 px at 390, 39 to 41 at 360, 49 to 51 at 430. No visible text under 10 px on any Standard or Two Faces face in the phone hand, lifted card, Library grid and detail, Settings or the table, in both themes. Screenshots: the scratchpad's `cardface-shots/step5/`.

Sources: the card readability study (gallery `https://claude.ai/artifact/JCDdGzok9YYtxZu7EjEuDC`), its audit and its four prototypes (shape language, two-level face, type frame and the recommended hybrid "two faces, one spine"), and the owner's answers to its questions.

## For the owner, in plain English

You picked the **shape language**. Here is what that means for the game.

- **Every card gets a badge in its top-left corner whose shape is its type.**
  - A starburst is an Attack.
  - A shield is a Defense.
  - A hanging ribbon is a Kata.
  - A hang tag is a Weapon or Armor.
  - A ticket stub is a Consumable.
  - A notary seal is a Learned Combo.

  The badge sits in the corner the hand fan never covers. You can tell what a card is even in black and white, because the shape tells you before the colour does.
- **Numbers always come with their word.** A badge says "3" and the line under it says "POWER". A Defense says "2 GUARD", and the zone is a word ("HIGH"), not a letter. Katas, Consumables and Combos show no number, as you asked. Their badge holds an icon instead.
- **Cards in your hand don't show their cost.** Nothing in the hand pays it. The Market, the Card Library and the full card show it on a brass price tag.
- **No text anywhere on a card is smaller than 10 px.** Today the hand goes down to 2 px.
- **A card you can't play keeps its art.** It sits a little lower in the fan and wears a small chip that says why ("NOT HIGH", "THEIR TURN"). There is no grey hatching over the picture.
- **Focus is a brass pill that says "FOCUS"**, so it can't be confused with Power or Guard.
- **The type colours belong to the cards.** Changing your accent colour in Settings recolours buttons. It can no longer turn your Attacks purple.
- **One design everywhere.** The new face appears in the hand, the lifted card, the Market, the Card Library, your Collection, the card inspector, the Card Forge previews and the pack reveal.
- **The old looks become rewards.**
  - **Case File**, today's card face, can still be used. It becomes an unlockable style.
  - **Two Faces**, the study's recommended hybrid, joins it as a second unlockable style.
  - Index Card, Comic Panel, Fight Poster and foil stay card-by-card stamp rewards, as now.
  - If you already play the game, Case File is unlocked for you on day one. You can switch back with one tap.
- **The First Printing cards are not redrawn.** You said switching to the Second Printing is the priority. The First Printing cards keep their printed pictures.
- **The badges start as simple placeholder shapes.** ChatGPT's hand-drawn badges, icons and edges drop in when they arrive (`app/assets/card-frame/`), with no code change beyond the file swap.
- **Cost: about 10 to 12 working days, in 8 steps.** Each step is merged and tested on its own.

Four questions for you are at the end (section 10).

## 1. What stays the same

- **Every card's data stays the same.** That covers its catalog ID, name, rules text, numbers, rail labels, trigger and limit labels, flavor and art. The face only reads `content/editions/second-printing/cards.json`, the effect programs and the runtime catalog.
- **Nothing ever branches on a card ID or name.** Every choice the face makes comes from `designType`, `rail[].role` and `rail[].label`, `zone`, `focusValue`, `fpCost`, the trigger and limit labels, and the effect program.
- **Engine, rules, `app/play/play-setup.tsx`, generated data and the canonical JSON keep their contracts.**
  - The one possible engine addition is a read-only "why can't I play this" query (step 6).
  - It needs your approval. It changes no rule and no existing export.
- **The First Printing stays as it is.**
  - First Printing cards keep their 550x750 rasters, drawn by `CardPicture` in `app/mat/mat-parts.tsx`.
  - In the hand they keep today's `.pm-card-index` chip, because their raster has no badge.
  - A Second Printing match still deals the First Printing starters until the Second Printing starter switch lands. That switch is the priority you named, owned outside this workflow.
- **The Design Lab (`#lab`) is unchanged.** It is internal only.

## 2. The shape-language system

### 2.1 Type families and their five cues

The family comes from `designType` through the existing `familyOf` map in `app/cards/card-face.tsx`. Each family carries five independent cues, all inside the strip a right-over-left fan leaves visible:

1. **Badge silhouette**
2. **Card silhouette**
3. **Spine pattern**
4. **Spine word**
5. **Colour**, which comes last

| Family (`designType`) | Badge | Card silhouette | Spine pattern | Badge content |
|---|---|---|---|---|
| Attack | starburst | big chamfer top-left, small one bottom-right | diagonal slashes | number (rail role `power`) |
| Defense | heater shield | arched top | double rule | number (rail role `power`, label Guard) |
| Kata | hanging ribbon, swallowtail | scroll rods top and bottom | dots | ensō icon, **no number** |
| Weapon | hang tag with hole and string | ticket: concave corner notches | stitched dashes | number (`ATK BONUS`) + blade icon at read size |
| Armor | hang tag | ticket | stitched dashes | number (`ARMOR DEF`) + chest-plate icon at read size |
| Gear | hang tag | ticket | stitched dashes | badge icon, no number |
| Consumable, Reaction Item, Junk | ticket stub with side notches | ticket + tear line across the foot | stitched dashes | cup / bolt / crumple icon, **no number** |
| Learned Combo | serrated seal | square sheet, black belt across the top, knot tails off the left edge | belt stripes | knot icon, **no number** (Momentum is shown at read size as a fact, not a badge number) |
| Location | map pin | portrait for now (landscape is a later, separate decision) | none | pin icon |
| Fighter, Boss * | plain square badge | standard sheet | none | today's rail, labelled |

**Which families get a badge number** is a property of the family, never of a card:
- Attack, Defense, Weapon and Armor have one.
- The others have none. This is the owner's "no number" for Katas, Consumables and Combos.

**The number and its word come from data.**
- The number is the value of the card's first `rail` entry with `role: "power"`.
- The word is that entry's `label`, upper-cased: `POWER`, `GUARD`, `ATK BONUS`, `ARMOR DEF`.
- The zone word is the card's `zone` (`HIGH`, `MID`, `LOW` or `ANY`). It only appears on Attacks and Defenses, the families whose zone rail is labelled `Zone`.

### 2.2 Tokens (`app/ui/globals.css`)

New semantic tokens, `--pf-type-<family>` and `--pf-type-<family>-on`, go in the existing token layer, defined in **both** themes. "-on" is the text and number colour printed on that family's fill.

- **They never alias `--pf-action`, `--pf-blue` or `--pf-violet`.** The accent setting (`data-accent`) re-colours `--pf-action`, and it must not re-colour a type. Today it does: the Attack accent *is* `--pf-action`.
- Values start from the shape-language prototype. Two of the study's fixes are applied:

| Token | Light | Dark | Note |
|---|---|---|---|
| `--pf-type-attack` / `-on` | `#bf4630` / `#fffaf0` | `#f3866c` / `#1b1310` | Literal values, not the action alias |
| `--pf-type-defense` / `-on` | `#2f6db0` / `#fffaf0` | `#5b9be0` / `#0e1724` | A real blue in dark mode (today it is grey `#cfd3d8`) |
| `--pf-type-kata` / `-on` | `#4a2c63` / `#fffaf0` | `#c7a6ee` / `#1d1426` | Dark value from the hybrid, so pale Kata no longer looks like pale manila |
| `--pf-type-item` / `-on` | `var(--pf-manila)` / `var(--pf-manila-ink)` | `#ead9ad` / `#1e180c` | Weapon, Armor, Gear, Consumable, Reaction Item, Junk |
| `--pf-type-combo` / `-on` | `var(--pf-brass)` / `#17263a` | darker brass, chosen at build / `#16181b` | Dark value chosen with `palette.py` so Attack vs Combo is ≥ 10 ΔE00 under deuteranopia (study: 7.5) |
| `--pf-type-belt` | `#17263a` | `#0d0f12` | Combo belt |
| `--pf-type-edge` | `var(--pf-ink)` | `rgb(243 241 236 / .5)` | Badge and silhouette outline |
| `--pf-type-wash` | 11% | 13% | Body tint: `color-mix(type, paper)` |

- **Focus and price use the existing brass:** `--pf-brass`, with `--pf-brass-text` for text on paper. Brass keeps its meaning, certification.
- **Ember appears only on actions:** the Play and Buy buttons.
- **Green is used for no type.** Teal `--pf-guard` stops being the Armor accent on the standard face.
- `tests/shell/theme-tokens.test.mjs` already fails when a `--pf-*` token is read but never defined. Step 1 adds a check that every `--pf-type-*` token is defined in both themes.

### 2.3 Badge SVGs (placeholders until ChatGPT's art)

- **`app/cards/card-frame.ts`** (new) is the single map from family to the frame's parts: badge shape, card silhouette, spine pattern and icon. It is a pure data module.
- **Placeholder shapes are written in it as path strings.** They are the prototype's `burst`, `shield`, `ribbon`, `tag`, `stub` and `seal`, all in `viewBox="0 0 40 42"`, plus 24x24 icons.
- **How a badge is drawn.**
  - Two stacked layers that use the shape as a CSS `mask-image`: an outer layer in `--pf-type-edge`, and an inner layer inset 1.5 px in the family fill.
  - The number or icon sits on top in the "-on" colour.
  - This matches ChatGPT's brief: single-colour, `fill="currentColor"`, no strokes. Their files work as masks unchanged.
- **When the art arrives:**
  - The files land in `app/assets/card-frame/` with the names from `docs/for-chatgpt/card-frame-and-backs.md`: `badge-burst.svg`, `icon-kata.svg`, `edge-teeth.svg`, `texture-ledger.png` and so on.
  - `card-frame.ts` switches each entry from the inline placeholder to `import url from "./assets/card-frame/<file>?url"`.
  - The art is one data change per file. Layout code does not change.
- **The shapes are decorative.** Badges, spine and silhouettes are `aria-hidden`; the accessible name carries the type in words (2.9).

### 2.4 Spine

- **The spine is the card's left edge,** 14 px wide at pip and 16 px at read.
- **It has three parts:**
  - the family's pattern (a CSS gradient owned by the spine, at about 10% strength);
  - the type word, set vertically: `ATTACK`, `DEFENSE`, `KATA`, `WEAPON`, `ARMOR`, `GEAR`, `CONSUMABLE`, `COMBO`, `LOCATION`;
  - an ink rule on its inner edge.
- **The type word is `designType` upper-cased,** with `Learned Combo` shortened to `COMBO` and `Reaction Item` shortened to `REACTION` for the spine only. Type word sizes:

| Version | Type word |
|---|---|
| pip | 10 px |
| shelf | 11 px |
| read | 11 to 12 px |

- **ChatGPT's spine edges later replace the plain inner rule.** They are `edge-teeth.svg` and the rest, tiled vertically as a mask.
- **The pattern is owned by the spine,** so it moves with the card during a lift, a drag or a draw animation.

### 2.5 Labelled number

The badge holds the number, and the word sits directly under the badge, inside the uncovered strip.

| Version | Badge box | Number (Lilita One) | Word (Barlow Condensed caps) | Zone word |
|---|---|---|---|---|
| pip | 44 x 48 | 20 px | 10 px, wraps to 2 lines ("ATK / BONUS") | 10 px |
| shelf | 48 x 52 | 22 px | 10 px | 10.5 px |
| read | 56 x 61 | 24 px (26 at 343 and up) | 11 px | 11 px |

- **Weapon numbers keep their sign** from data ("+1").
- **Families with no badge number never show a bare digit in the badge.** That fixes audit #6, where one chip slot meant Power, Guard or Focus with no label.

### 2.6 Focus pill and price tag

- **Focus pill.**
  - It is brass with an ink outline. It shows the card's `focusValue` as "+1", with the word "FOCUS".
  - At pip it stacks vertically ("+1" over "FOCUS", 34 px wide) at the foot of the left strip, so it fits the 40 px strip at 360.
  - From shelf up it is one line: "+1 FOCUS", at 10 to 12 px.
  - It is left out when `focusValue` is null.
- **Price tag.**
  - It is a separate brass tag at the top right, with the number and the word "COST" (10 px). It replaces today's `CostCoin`.
  - **It shows only where buying is the question:** the Market, the Card Library and the full card in the inspector.
  - **It never shows in the hand or on the lifted hand card.** This is the owner's answer.
  - The Durability Wear price keeps today's behaviour: a crack notch on the tag, and the other price on a small chip owned by the tag. That stays in `priceTag()` from `app/mat/durability.ts`.

### 2.7 The compact face (pip and shelf)

The compact face is for **choosing**: the hand, the Market and the grids.

| Version | Card width | What it shows |
|---|---|---|
| **pip** | under 140 px | Silhouette, badge with labelled number and zone, spine word, name (11.5 px, clamped to 3 lines; fitted down in half-pixel steps to a 10.5 px floor before any word splits), art, Focus pill. Price tag only in a Market. No rules text. |
| **shelf** | 140 to 209 px | Everything in pip, plus the **one-line effect** (11 px, at most 2 lines) and the trigger label (10 px) |

**The one-line effect comes from card data, never from hand-written copy.**

- `app/cards/card-summary.ts` (new) is a pure function. It reads the card's structured effect program and the card's own `triggerLabel` and `limitLabel`, and returns one line. A forged card is read from its own program, not an ID lookup.
- It uses the two-level face's grammar:
  - the shape is `When: effect, effect · limit`;
  - "give" means the opponent and "gain" means you;
  - Katas and Consumables leave out "Play:".
  - Examples: `Hit: give 1 Paper Cut`, `After: draw 1, discard 1 · 1/turn`.
- **It is all-or-nothing.** If any step of a program is a shape it can't phrase, it returns nothing. The face then shows the trigger label and "Read" instead of half a sentence. The study phrased 429 of 444 hand-type cards.
- **It is presentation text, not card copy.** It is generated from the program, so it can't drift from the rules.
- Unit tests run it over every hand-type card in the runtime catalog, and they pin the coverage number.
- **It is never shown in the phone fan,** where the right side of each card is covered. It is read out to screen readers there (2.9) and shown on the lifted card.

### 2.8 The full face (read)

The full face is for **reading**: the lifted card, inspector, Library detail and grids, Collection, Forge, pack reveal, Settings preview and the Home card of the day. Card width is 210 px and up.

**Everything in shelf, plus:**
- **The series line.** It is `cardType · designType` from data (for example "TECHNIQUE · ATTACK"), or the card's own `series` for forged cards.
- **The labelled stat rail.**
  - It is today's rail data, with the number and its word side by side.
  - Kata and Consumable cells such as "Effect 1" stay as they are. That is a copy issue for the card-by-card pass after Phase 1.
- **The trigger and limit labels** (10 px and up).
- **The full rules text** with status chips (today's `RulesText`). It is 11.5 px at 220 to 234 px and 14 px at 343 px.

**From 300 px (inspector, Library detail, desktop hover):**
- flavor;
- the catalog ID and printing ID in the footer;
- the price tag, where 2.6 allows.

**The marks that already exist stay, moved off the identity strip:**
- the card-stamp mark;
- the foil sheen;
- "Forged · Unofficial";
- the Care Package and Refined marks.

They move to the right side or the art, so nothing covers the badge, the spine, the name or a number.

### 2.9 State: playable, unplayable, why-chips

- **State never touches the type colour.** Today the "playable" ring is the Attack ember, and the unplayable filter strips the family colour.
- **Playable cards** sit at full height in the fan, with no ring and no pill.
- **Unplayable cards:**
  - drop 16 px;
  - keep their art at full colour, with no hatching, filter or brightness drop;
  - wear a **why-chip**: an ink tab with 10 px caps, at most 8 characters per word and at most 2 words. It hangs from the top-left edge above the badge, which is the part the fan leaves visible.
- **The why-chip vocabulary is fixed:**

| Chip | Meaning |
|---|---|
| `THEIR TURN` | It is not your turn |
| `WAITING` | Your turn, but your opponent is answering a choice |
| `ANSWER FIRST` | An open choice must be answered first |
| `REACT FIRST` | A Reaction Window is open: play a Reaction or pass, then block |
| `NOT HIGH`, `NOT MID`, `NOT LOW` | The zone does not match the incoming strike |
| `IN INITIATE`, `IN YELL`, `IN ASCEND`, `ON DEFENSE` | The card is used in another phase, or answers a strike |
| `NO TARGET` | No fighter can be targeted |
| `LOCKED` | An effect forbids it right now |
| `CAN'T PAY` | A mandatory cost cannot be paid |
| `NOT MET` | Its "play only if" does not hold |
| `USED` | Its once-per-turn use is spent |
| `NEEDS FOCUS` | You don't have enough Focus (the Market) |
| `NOT NOW` | Fallback, for any reason not covered above |

- **On the lifted card the chip becomes a full sentence:** "Can't play: the incoming strike is High, and this Defense blocks Low."
- **Where the reasons come from** is the engine's read-only query (step 6, `engine/why-not.mjs`); the words are in `content/why-chips.json`.
- **Screen readers** hear the card button's accessible name. It is built by one function, `faceSpeech(card, state)`, so the hand, the Market and the inspector say the same thing:
  - "Lanyard Hook Kick. Attack, 3 Power, Low. Hit: give 1 Paper Cut. Focus +1. Playable now."
  - "… Not playable now: not High."
- **Fan cards stay real `<button>`s.**
  - They keep a 2 px focus ring in `--pf-focus`.
  - A focused card rises above its neighbours (z-index) so the ring is never clipped.
  - Arrow keys, Home and End keep working.
- **Motion.**
  - The lift, drop and fan transitions run only under `prefers-reduced-motion: no-preference`.
  - Why-chips never animate.

### 2.10 Sizes per context

Widths are CSS px. The version is chosen by **CSS container queries on the face's own width** (`.pf-face` is already an inline-size container), not by the caller. So a context that changes size later picks the right version by itself.

| Context | Today | Target | Version |
|---|---|---|---|
| Phone hand, 390 / 430 | 104 / ~112 | 100 fixed | pip |
| Phone hand, 360; any 8-card hand | 95 | 92 (spine 12, badge 40x44, number 18) | pip (dense) |
| Lifted card, 390 / 430 / 360 | ~186 | 234 / 240 / 216 (about 60vw, at most 240) | read |
| Phone Market tile (3 columns) | 117 | 117 | pip + price tag |
| Tablet hand (820) | 102 | 150 | shelf |
| Desktop hand (1440) | 132 | 168 | shelf |
| Desktop / tablet Market (`PlayCard`) | art window crop, 5 px meta | 168 | shelf + price tag |
| Clash cards, mat equipment, choice dialogs | various | unchanged boxes | pip or shelf by width |
| Combo station offers | various | unchanged | shelf |
| Library grid, phone / desktop / tablet | 177 / 256 / 314 | unchanged | shelf / read / read |
| Library detail, mat inspector | 343 / 360 | unchanged | read (300+ extras) |
| Desktop hover pop | none | 300 | read |
| Collection recent card, binder | various | unchanged | by width |
| Pack reveal | fan of `.pack-card` | unchanged | by width (shelf on phone, read on desktop) |
| Forge proof dock / thumbnails / binder / showcase | lg / sm / grid / showcase | unchanged | read / pip / shelf / read |
| Home card of the day, Settings preview | md | unchanged | read |

## 3. Every place a card face renders, and how each changes

All Second Printing and forged cards reach the screen through `CardFace` (`app/cards/card-face.tsx`), either directly or through `CardPicture` in `app/mat/mat-parts.tsx`.

- **Most screens change through `CardFace` and container queries alone.** That covers the Library, Collection, Forge, pack reveal, Home and Settings.
- **The mat surfaces also lose their overlays** for Second Printing cards:
  - the index chip;
  - the action pill;
  - the action-word tab;
  - the art-window crop.

  Those overlays were compensating for an unreadable face.

| # | Surface | File | Change |
|---|---|---|---|
| 1 | Phone hand fan (`.pm-card`) | `app/mat/phone-mat.tsx` (hand, ~l. 355), `app/mat/phone-mat.css` | Fixed 100 / 92 px cards. The fan step guarantees a strip at least as wide as the badge (≥ 44 px at 390, ≥ 40 at 360, ≥ 36 at 8 cards). Second Printing cards drop `.pm-card-index` and `.pm-card-hint`; First Printing cards keep the index chip. Playability is shown by height and the why-chip. The accessible name comes from `faceSpeech`. The hand-card markup moves into its own component file (`app/mat/phone-hand-card.tsx`) to keep the mat file's merge surface small. |
| 2 | Lifted card (`StandingCard`) | `app/mat/phone-mat.tsx`, `phone-mat.css` | Read face at about 60vw. **Read, Back and ×** move beside the card into the dock tray, as 44 px+ square Paper-Fu buttons, so nothing covers the name or numbers. The hit preview chip sits above the card, not on it. The swipe hint is shortened so it no longer truncates. The ember dock button names the type and number: "Play Attack · 3 Power · Low", "Block with Defense · 2 Guard · Any". |
| 3 | Phone Market sheet (`PhoneDesk`, `.pm-desk-card`) | `app/mat/phone-mat.tsx` | Pip face with the price tag, and a 44 px "Buy · 4" button under it. Unaffordable tiles get the why-chip `NEEDS FOCUS`. |
| 4 | Phone clash card (`ClashCard`) | `app/mat/phone-mat.tsx` | Pip face. The ribbon stays outside the card. |
| 5 | Tablet and desktop hand (`HandCard`) | `app/mat/match-table.tsx`, `app/mat/match-hand.css` | Shelf face at 150 / 168. The action-verb tab `.qd-hand-card-tab` is removed for Second Printing cards (the type is on the card, the action is on the dock). Hover pops a 300 px read face, behind reduced motion. The preview chip and the 44 px Inspect button are kept. |
| 6 | Desktop Market (`PlayCard`) | `app/mat/match-table.tsx` | A whole shelf face with its price tag replaces the art-window crop. The 5 px meta line goes; its facts are on the face. |
| 7 | Clash, equipment, choice dialogs, combo station | `app/mat/match-table.tsx` (~l. 501, 791, 854, 948, 1072) | No markup change. `CardPicture` renders the face and the container picks the version. |
| 8 | Mat inspector (`CardInspector`) | `app/cards/card-inspector.tsx`, `card-inspector.css` | Read face at 343 / 360 with the price tag. The **save star moves outside the card**, because today it covers the cost. |
| 9 | Card Library: Second Printing grid, detail, daily face | `app/cards/printing-page.tsx` | Through `CardFace`. The detail's style picker lists the prints this card has unlocked (section 4). |
| 10 | Collection | `app/collection/collection-shelf.tsx`, `collection-page.css` | Through `CardFace`. `.collection-recent-card` keeps its 5:7 box. |
| 11 | Pack reveal | `app/collection/pack-ceremony.tsx` (`faceFor`), `pack-ceremony.css` | Through `faceFor`. Its fan animation is checked under reduced motion in step 5. This is coordinated with the Collection and packs team, who are changing the ceremony in their own worktree. |
| 12 | Daily claim, Care Package | `app/today/daily-claim.tsx`, `app/play/care-package-parts.tsx` | Through `faceFor` and `CardPicture`. |
| 13 | Home card of the day | `app/home/home-card-of-the-day.tsx` | Through `CardFace` (read). |
| 14 | Card Forge previews | `app/forge-proof-dock.tsx`, `forge-binder-panel.tsx`, `forge-showcase.tsx`, `card-forge.ts` | Through `CardFace`. A forged card gets its badge from its `designType` and its one-line effect from its own effect program. "Forged · Unofficial" stays. |
| 15 | Settings: card style | `app/cards/card-style-settings.tsx` | Becomes two choices, face and default print (section 4). Each shows a live preview. Locked options show what unlocks them. |
| 16 | First Printing Library, `app/play/play-setup.tsx` `PlayCard`, Design Lab | `app/cards/card-library.tsx`, `app/play/play-setup.tsx`, `app/labs/design-lab.tsx` | **No change.** These are First Printing rasters, a behaviour-sensitive file, and an internal route. |

## 4. Card styles: two unlockable faces, and how the existing setting migrates

### 4.1 The model: a face, then a print

Today there is one setting, the "card layout", with four values on one markup:

- `proof` (Case File)
- `index` (Index Card)
- `comic` (Comic Panel)
- `poster` (Fight Poster)

The new model splits it into two tiers, because a face is a whole reading system (compact plus full) and a print is a paper treatment.

| Tier | Values | Scope | Unlocked by | Data |
|---|---|---|---|---|
| **Card face** | `standard` (shape language), `case-file` (today's face), `two-faces` (the recommended hybrid) | Account-wide | Clearance Level | New `cardFaces` list in `content/cosmetics.json` |
| **Print** | `plain`, `index`, `comic`, `poster`, plus foil | Per card | Card stamps, unchanged | `content/card-stamps.json`, unchanged |

**Proposed `cardFaces` data.** The levels are the owner's to tune. They are data, read through the existing `isUnlocked` and `requirementLabel` in `app/collection/cosmetics.ts`:

```json
"cardFaces": [
  { "id": "card-face:standard", "name": "Standard Issue", "level": 1, "blurb": "The type is the badge: read any card from its corner." },
  { "id": "card-face:case-file", "name": "Case File", "level": 2, "blurb": "The original tabbed paper file, every print and all." },
  { "id": "card-face:two-faces", "name": "Two Faces", "level": 6, "blurb": "A compact face for choosing and a full one for reading, on a type-coloured spine." }
]
```

**How unlocks work:**
- Open Dojo, a browser that keeps no records, and `unlockEverything` open every face, as they do for prints today.
- **The stamp ladder needs no data change.**
  - The `filed` rung keeps `"unlocks": "proof"`.
  - The code reads `proof` as "the plain print", which is always open, exactly as `cardLook` treats it today.

### 4.2 How a face and a print combine

- **Compact versions (pip, shelf) ignore the print,** except the foil sheen. This guarantees the hand and Market stay readable whatever a player has picked.
- **On the Standard face, a print changes only the read version's paper.** The badge, spine and silhouette are common to every print, so the type reads the same way.

| Print | What changes on the read version |
|---|---|
| Index Card | Ruled body, typewriter rules, taped art window, rubber-stamp price |
| Comic Panel | Ink border, halftone wash, caption-box name, rules in a speech bubble, starburst price |
| Fight Poster | Art full-bleed behind the name, rules on a paper slip |

- **On the Case File face, prints render exactly as they do today, at every size.** It is today's markup and CSS, moved without visual changes. That includes today's small-in-the-hand behaviour, which a player who picks it has chosen knowingly. The Settings blurb says so.
- **The Two Faces face** has its own compact (S, XS, T, M) and full (Level 2) versions from the hybrid prototype. Prints apply to its full version in the same way as on Standard, in step 7.

### 4.3 Migrating the existing setting

Storage today:
- `paper-fu:paper-fu-card-layout-v1` holds the default layout.
- `…:paper-fu-card-picks-v1` holds the per-card picks.

Both are listed in `app/platform/save-manifest.ts`, so they sync and survive the save fixes from decision 247.

- **A new key, `…:paper-fu-card-face-v1`, holds the face.** It is added to `save-manifest.ts`. Without that it would not sync and could be lost, which is the decision-247 failure mode.
- **Everyone's face becomes `standard`.** That is the owner's direction: the shape language is the standard card.
- **`…card-layout-v1` keeps its key and now means the default *print*.**
  - `proof` reads as `plain`.
  - `index`, `comic` and `poster` carry over unchanged.
  - Players who chose Comic Panel still see Comic Panel on every full card. Step 2 makes sure of that, and it ships together with the face switch.
- **Per-card picks keep their key and values.** `proof` reads as `plain`.
- **Grandfathering.**
  - Saves that already exist when the migration first runs are flagged `caseFileGranted`. These are saves with a career, a saved layout or saved picks.
  - That flag unlocks the Case File face whatever the level, so nobody loses the face they have today.
  - A one-time paper toast offers it: "New card faces. Prefer the old look? Settings → Card style → Case File."
- **The migration is idempotent and unit-tested.** It writes the new key once and never rewrites the old keys, so an older build that opens the same save keeps working.
- **`app/cards/card-style.ts` is reshaped into small single-purpose parts:**

| Part | Job |
|---|---|
| `readCardFace` / `saveCardFace` / `useCardFace` | Read, save and subscribe to the face |
| `readDefaultPrint` | Today's `readCardLayout`, renamed and mapped |
| `cardLook(key)` | Returns `{ face, print, foil, stamp, unlocked, next }` |
| `migrateCardStyle()` | Runs once at load |

- `CardFace` becomes a thin dispatcher: `face` → `StandardFace` | `CaseFileFace` | `TwoFacesFace`.
- **All three faces read one pure model,** `app/cards/card-face-model.ts`. It provides the family, badge kind, labelled key stat, zone word, focus, price tag, summary and speech. The three faces never re-derive facts, which keeps duplication out.

## 5. Accessibility, themes and layout rules (all steps)

- **Light and dark are designed together.** Every token has both values, and every screenshot set is taken in both themes.
- **The text floor is 10 px.** That covers labels, the zone word, chips and the spine word. Sentences are at least 11 px.
  - A Playwright check measures computed font sizes on every face in every shot and fails below 10.
  - The shape-language prototype's 9 px rail labels are raised to 10.
- **Touch targets** are at least 44 px for every non-card control: Read, Back, ×, Buy, Inspect, dock buttons and style options. Cards themselves are exempt.
- **Contrast** is at least 4.5:1 for all text. The worst pair in the study, light Attack at 4.88, carries 10 px and larger text only.
  - Non-text badge fills are at least 3:1, or carried by the ink outline (manila and brass).
- **Colour-blind check.** Chromium's deuteranopia, protanopia and achromatopsia emulation is run on the hand and the strip sheet in both themes.
- **Keyboard and focus.**
  - Fan focus rings are visible and never clipped.
  - The arrow keys, Home and End keep working.
  - The inspector keeps focus trapping and restoration, and Escape.
- **Reduced motion.** Lift, fan settle, hover pop and pack fan run only under `no-preference`. Foil keeps its current reduced-motion behaviour.
- **Haptics are unchanged.** `buzz` stays guarded and is never the only feedback.
- **Viewports:**

| Device | Sizes |
|---|---|
| Phone | 390x844, 360x780, 430x932 |
| Tablet | 820x1180 |
| Desktop | 1440x900 |

## 6. Risks

| Risk | Mitigation |
|---|---|
| **Other teams edit the same files.** The auto-battle team works on the real mat (`phone-mat.tsx`, `quick-duel-table.tsx`) and the Collection team on `pack-ceremony.tsx`. | Hand-card markup moves to its own file. Mat edits stay small and in separate commits. The pack reveal changes only through `faceFor`. Merge order is agreed with the lead. |
| **Stamped prints must exist on the Standard face** before the face switch, or players lose earned looks at full size. | Steps 1 and 2 merge together. Until then the face switch stays behind a dev-only default. |
| **Why-chip reasons are rules knowledge.** AGENTS.md forbids adding rules to `app/*`. | Step 6 asks for a read-only engine query built from the same checks as `getLegalActions`, tested so that "legal" always means "no reason". Until it lands, chips say `NOT NOW`. |
| **The summary generator can't phrase every program** (15 of 444 in the study). | All-or-nothing, with "trigger label · Read" as the fallback. A test pins the coverage and lists the cards that fall back. |
| **Case File keeps today's flaws** (tiny hand text; the accent setting re-colours Attack). | That is the point of keeping it as an opt-in style. The Settings blurb says it reads small in the hand. |
| **A mixed-printing hand persists** in a Second Printing match (First Printing starter rasters next to new faces). | Owner decision: no First Printing redraw. The Second Printing starter switch fixes it at the source. |
| **At 360 the dock covers the foot of outer fan cards.** | The fan drops below the dock only by the Focus pill's height. Badge, number, word, zone and why-chip stay above the tray. The study's `zonecheck.mjs` approach is used as a test. |
| **Long names.** Up to 34 characters ("Weapon Familiarization: Appendix B"). | 3-line clamp, half-pixel fit to a 10.5 px floor, presentation-only soft hyphens, and the full name on lift. |
| **Placeholder badges look plainer than the final art.** | The files swap in one by one through `card-frame.ts`. The owner sees the placeholders first. |
| **The disk is very tight in this environment.** | Screenshots go to the scratchpad and are kept small. `dist` is deleted after each check, and the preview server is always stopped. |

## 7. Step list

Each step is a separate commit. Before each commit, `npm test` and `npm run build` must pass, and the browser matrix (section 5) is checked in light and dark. Screenshots go under the scratchpad's `cardface-shots/<step>/`.

| Step | What | Files | Days |
|---|---|---|---|
| 0 | **This plan.** | `docs/card-faces-plan.md` | done |
| | *Steps 1 to 5 and 7 are built (see the build notes at the top).* | | |
| 1 | **Foundations, no visible change.** `--pf-type-*` tokens in both themes, with a test. `app/cards/card-frame.ts` with placeholder shapes. `app/cards/card-face-model.ts` (family, key stat with its word, zone, focus, price, speech). `app/cards/card-summary.ts` with tests over every hand-type card. `card-style.ts` face tier and migration with tests. `cardFaces` in `content/cosmetics.json`. New key in `save-manifest.ts`. | listed | 2 |
| 2 | **Standard face plus prints.** `StandardFace` in pip, shelf and read via container queries. Today's markup moved verbatim into `CaseFileFace`. Index, Comic and Poster prints on the Standard read version. Foil and stamp marks repositioned. Settings with face and print choices. Library, inspector, Collection, Forge, pack reveal, Home and Settings now show the new face. Save star moved off the card. | `app/card-face*.tsx`, `card-face-standard.css`, `card-style-settings.tsx`, `card-inspector.*` | 3 |
| 3 | **Phone hand and lifted card.** Fixed widths and the guaranteed strip. Index chip and pill removed for Second Printing. Height plus why-chip (`NOT NOW` for now). Read, Back and × in the dock tray. Typed dock button. Accessible names from `faceSpeech`. | `app/mat/phone-hand-card.tsx`, `phone-mat.tsx`, `phone-mat.css` | 1.5 |
| 4 | **Markets and the larger mats.** Phone Market tile with price tag and Buy. Desktop and tablet hand as a shelf face with hover pop, with the action tab removed. `PlayCard` as a shelf face. | `phone-mat.tsx`, `quick-duel-table.tsx`, `quick-duel-hand.css` | 1.5 |
| 5 | **Verification sweep.** Every surface in section 3, all viewports and both themes, colour-blind emulation, the font-floor and target-size checks, keyboard and reduced motion. Fix what it finds. | — | 1 |
| 6 | **Why-chip reasons** (approved Dec 12; built). A read-only engine query beside `getLegalActions`, with no rule change, plus a parity test over seeded games. The chips switch from `NOT NOW` to the real reason. | `engine/why-not.mjs` (new read-only query), read-only hooks in `engine/game-base.mjs` and `engine/game.mjs`, `content/why-chips.json`, mat files | 1 |
| 7 | **Two Faces style.** The hybrid's compact (S, XS, T, M) and Level 2 faces, sharing `card-face-model.ts` and `card-summary.ts`, with prints on its full version. Unlocked at its level. | `app/cards/card-face-two-faces.tsx`, its CSS | 1.5 |
| 8 | **ChatGPT art swap** when the files arrive. Badges, icons, edges and textures go into `app/assets/card-frame/`, with one map entry each in `card-frame.ts`. Re-check contrast and the 16 px icon legibility. | `app/assets/card-frame/*`, `card-frame.ts` | 0.5 |
| | **Total** | | **about 10 to 12 days** |

The work is phone first in every step: 390, then 360, then 430, then tablet and desktop.

## 8. What the study's judges asked for, and where it lands

| Judge's note on shape language | Where it is handled |
|---|---|
| 9 px labels; the floor is 10 | Floors set in 2.5 and 2.6; measured in step 5 |
| Numbers need a word ("2 GUARD", "3 POWER") | 2.5; the word is the data's rail label |
| Unplayable cards keep their art and say why | 2.9; no hatch, why-chip; reasons in step 6 |
| Focus as a labelled brass pill | 2.6 |
| Keep: the badge silhouette is the type | 2.1, 2.3 |
| Keep: works with no colour | Five cues; achromatopsia check in step 5 |
| Keep: type colours as their own tokens | 2.2; never aliases `--pf-action` |
| Keep: fan cards are real buttons with focus rings | 2.9, step 3 |
| Keep: playable state read to screen readers | `faceSpeech`, 2.9 |

## 9. Not in this plan

- **Card copy and flavour rewrites.** These are one card at a time, after Phase 1.
- **A landscape Location face.**
- **Boss and Fighter card redesigns.** They take the standard frame with a plain badge only.
- **The First Printing.**
- **The Second Printing starter switch.**
- **New stamp rungs.**

## 10. Questions for the owner

1. **Levels for the two unlockable faces.** Proposed: Case File at Clearance Level 2, and Two Faces at Level 6. Existing players get Case File at once.
2. ~~**Why-chips need a read-only engine query** (step 6).~~ Approved Dec 12 and built.
3. **Should Combo seals stay brass**, darkened in dark mode for colour-blind separation from Attack? Or should Combos become ink with a brass outline, like the hybrid?
4. **Prints on the Two Faces style.** Should Index, Comic and Poster also restyle the Two Faces full card (step 7)? Or should Two Faces be a single fixed look?

## Character cards (Dec 12)

The owner, on a phone, looking at a match result: "we need to remake the character cards like we did for all the others". Fighters now wear the shape language too. Presentation only: no fighter stat, ability, rule or engine contract changes.

- **The Character family** (`app/cards/card-frame.ts`): a **crest** badge (an octagon) holding the fighter's first stat, HP in both printings, with its word on a tab under it; an **ID-card** silhouette (rounded corners and a lanyard slot); a **tatami** spine printing FIGHTER; a **person** icon when a fighter has no portrait. Every other family keeps its own badge, silhouette, spine and colour (`tests/collection/character-cards.test.mjs`).
- **Colour.** `--pf-type-character` is a wine, `#861332` by day and `#a3284f` at night, with cream text (9.4:1 and 6.8:1). Simulated against the six type colours (attack, defense, kata, item, combo, plain), it stays at least 19 ΔE (CIELAB) apart by day and 29 apart at night, under deuteranomaly, protanomaly and tritanomaly. Green stays out.
- **Data, generically** (`app/cards/character-card-model.ts`): a Second Printing fighter's `rail`, else a First Printing fighter's `stats`, in the data's own order. Each stat prints its label's last word ("Starting HP" → HP), so a stat the data adds later (the Speed/Tempo study) shows up with its word and no code change. The tagline is the fighter's `flavorText`. The ability is `fighterPowers` (`app/mat/fighter-abilities.ts`): one line on the small sizes (the belt powers' names, else the text, clamped), in full at read size. Fundamentals examiners become cards through `examinerCharacter` (HP first, then their stats; the bio is the tagline; series "Fundamentals · Examiner"). Stamps (a rank, "STORY LOAN") are words the place passes in.
- **Sizes** by the face's own width, as for the other cards. **Pip**, under 140 px: badge, name, portrait, and the stats as wrapping "2 ATK" chips; under 100 px the crest shrinks and the portrait gives way first. **Shelf**, 140 to 209 px: the stats in columns and the ability in one line, plus the tagline from 170 px. **Read**, 210 px and up: the ability in full. From 210 to 299 px the stats sit on one line, the belt label runs into its power, the series line is left off and, on a fighter with two belt powers, the tagline yields, so the whole ability fits. 300 px and up adds the series, the full tagline and the catalog ID.
- **The account's face applies.** Standard Issue and Two Faces wear this face. **Case File** keeps a First Printing fighter's printed card (today's look); a Second Printing fighter has no printed card, so it wears this face.
- **Checks.** `tests/collection/character-cards.test.mjs` (in `npm test`) covers the model for all 41 + 41 fighters and the examiners, the tokens in both themes, the CSS size floor and no ID branching. `npm run cards:character-check` (with `npm run dev` going) opens the dev-only harness `character-cards-dev.html`. It measures every fighter at 92, 104, 150, 190, 234 and 343 px, in both themes: no visible text under 10 px, no text past the card's paper, no text under the badge, its word or the slot, and no stat word cut.
