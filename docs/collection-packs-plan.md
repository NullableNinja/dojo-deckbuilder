# Collection, packs and the shop: the plan

Status: **built** (Dec 11) on branch `collection-packs`, from the plan written that morning after a browser audit of
`origin/main` (Collection, Card Library, pack opening) on phones (390x844, 360x780, 430x932) and desktop (1366x900),
light and dark, with a brand-new profile and a veteran one (Clearance Level 12, one series complete, 97 cards filed, 7
foils). Section 12 says what was built, where, and what still waits on the owner or another team. Screenshots: the
scratchpad folders `collection-shots/plan-audit/` (before) and `collection-shots/final-pages/`, `final-pack/` (after).

**What this workstream owns:** the Collection screens, the pack opening, the filed/unfiled look in the Collection and
the Card Library, set-completion rewards, the collection score and the shop.

**What other teams own (read here as data, never rebuilt here):** the foil economy (Foil Sheets as a wallet resource,
1 Sheet = 1 foil from one pool, the booster foil chance lowered to about 2%, removing the foil preview from the card
dossier), the mode unlock gates, the level curve and the 25/50/75/100 milestone rewards (platform team); Story Mode,
auto-battle, card faces and combos. Where this plan needs one of their pieces before it lands, it goes behind a small
adapter (section 7) and the adapter is named.

---

## 1. In plain English (for Tommy)

You asked for four things on Dec 11. Here is what changes, in the order you would notice it.

1. **You can always tell what you have.** In the Collection and the Card Library, a card you have not collected yet
   still shows its whole face, so you can read it and plan around it, but it looks like an unfiled carbon copy: the
   colour is drained, the frame is a dashed outline and a small "Unfiled" tab sits on the corner. A card you own is in
   full colour, sits on its paper shadow and carries a red "FILED" rubber stamp. Every series shows "18 / 43 filed"
   with a bar. In matches nothing changes: every card always looks normal there.
2. **A reason to keep collecting.** Finishing a series now pays real things, every time: a fighter, Gold Stars, Foil
   Sheets and a title of its own, with confetti on whatever screen you are on. Second Printing series pay too (today
   they pay nothing). The Forge's Workshop already only refines cards you own, so the Collection will say "12 of your
   cards can be refined". Your profile gets a **collection score** that grows with every card, foil and finished series.
3. **One clean place to open packs, and an opening with suspense.** The three different "open a pack" spots (the
   Collection shelf, the First Printing ledger's "RIP A PACK" column, the Second Printing grid of eight orange buttons)
   become one: the **Pack Counter** at the top of the Collection, like your approved phone mockup (the series, "18 / 43
   collected", the next unlock, a paper-bag booster and one "Open pack" button). The opening itself changes from "all
   five cards flip at once in a second" to: you tear the bag, five cards land face down, a glow on one or two of them
   hints that something good is inside, and you flip them one at a time. Foils shimmer when they turn. Confetti is kept
   for the moment a series is complete, so it means something.
4. **A shop, fair by design.** Every match already pays Merit, and Merit sets your Clearance Level. From now on it also
   fills a second, spendable balance (working name **Petty Cash**). Spending it never touches your level. Petty Cash
   buys booster packs and Foil Sheets at fixed prices from a data file. No timers, no daily deals, no streaks, no
   "limited offer". If real money ever comes in, it can only buy direct things (a named cosmetic, or Foil Sheets with
   the odds printed on the button), never random packs and never anything that makes you stronger in a match.

What you need to decide is in section 9 (five short questions). Everything else is a small call this plan makes.

---

## 2. What the audit found

### The pack opening (`app/collection/pack-ceremony.tsx`, `app/collection/pack-ceremony.css`)

- **No suspense.** After the tear, all five cards fan out and flip in one 1.2-second cascade (`.6s + .12s` per card).
  There is no moment where you do not know yet. The header already says "Pack 21 · filed to your collection".
- **Confetti on every pack** (60 pieces; 110 gold for a foil or a finished series), so it says nothing special. This is
  the "always confetti" the owner did not like.
- **Phones get thumbnails.** At 390 px the five cards are about 95 px wide, three over two, and their names are
  repeated underneath in large letters (in dark mode a low-contrast grey on grey).
- **"Spend a ticket" is offered mid-reveal**: the button is live while the cards are still flying (screenshot
  `ceremony-mid-p390-light-veteran`), inviting a skip before the cards are seen.
- **Kept and working:** the pack is saved before the ceremony starts (write-ahead), modal focus trap, Escape, focus
  back to "Open pack" (checked on desktop), the sealed pack is focused so Enter tears it, reduced motion shows the cards
  at once with focus on "Spend a ticket", a polite live region names every card.

### The "open a pack" places (the part the owner does not like the look of)

- **Three different places, three different looks.** The Collection shelf (envelope art and one button); the First
  Printing Library "Packs" tab (Card of the Day, then a dense ledger of 13 bars with an ember "RIP A PACK" column and an
  Open Dojo switch, then the Starter Kit form, 3,269 px tall on a phone); the Second Printing "Packs" tab (eight tiles
  that are mostly identical ember "Open a pack" buttons). "Rip a pack", "Open a pack", "Open pack" and "Spend a
  ticket" all mean the same thing.
- The Library "Packs" tab mixes four jobs: today's free card, the collection ledger, the Open Dojo switch and the
  Starter Kit requisition.

### Collected and uncollected (`app/cards/card-library.tsx`, `app/cards/printing-page.tsx`)

- **First Printing grid hides uncollected cards.** An uncollected tile is a manila envelope stamped "SEALED" that
  covers the whole card (11 of the first 24 tiles for the veteran). You cannot read the card without opening its
  dossier. That breaks "we need to see the card for gameplay visibility".
- **Second Printing grid uses a different language.** Uncollected cards are washed out and carry a dark pill "IN
  PRESSURE POINT PACKS" that sits over the rules text, so the rules are partly hidden; collected cards carry no mark at
  all. The two printings disagree on how ownership looks.
- **No "Filed" mark** anywhere on owned cards, and no filter for owned or unowned cards (the platform plan's review
  already asked for a foil filter).
- **Per-set progress** exists but in three forms (shelf meter, ledger bars, series cards) and the Collection's "Card
  series" tab is a separate place from the cards themselves.

### Reasons to collect

- First Printing series pay one fighter on completion (`packs.json` `completionReward`, e.g. Iron Wall → Mr. Clip).
- **Second Printing series pay nothing** when completed: the mirror series built in `engine/economy/collection.mjs` carry no
  `completionReward`. The Collection shows no reward line for them.
- Completion is only celebrated if it happens inside a pack ceremony. A series finished another way (the Card of the
  Day, a Story Mode prize) passes silently.
- No collection score. The Forge's "only cards you own can be refined" (`app/forge/workshop.ts` `refineCard`) is not
  mentioned anywhere in the Collection.

### Phone, desktop, themes, targets

- No horizontal scroll at 360, 390, 430 or 1366 in either theme. Touch targets on the phone pages were all 44 px or
  more. **Desktop Library filter chips are 30 px tall** (All, Technique, Location, ...) and the Dojo Binder button is
  42 px: under the 44 px rule.
- Light and dark both render every screen; the pack itself is one printed object in both themes (decision 190), which
  stays.

### Owned by other teams, noted only

- The dossier's "Preview the foil printing" button (`app/cards/printing-page.tsx`) is the foil preview the owner
  wants removed. The platform team removes it with the Foil Sheet economy; this plan does not touch it.

---

## 3. The pack opening

### 3.1 One place: the Pack Counter

The top of the Collection becomes the **Pack Counter**, following the approved mockup
(`future-05-collection.png`): the printing switch (Second / First), then one hero panel for the selected series.

- The series name, "18 / 43 filed" with a segmented bar, "Next unlock · The Nerfhammer" (the series' first
  completion reward), a paper-bag booster (one printed object, same in both themes) and one button: **Open pack**, with
  "1 Booster Ticket" printed under it. With no ticket the button reads "Earn a ticket" (to Play) or, once the shop is
  on, "Buy a pack · 300 Petty Cash".
- **Choosing a series:** a row of small bags under the hero, swipeable on phones, arrow keys on desktop (a
  `role="radiogroup"` of 44 px+ options). Locked series show their level; completed series show "Filed" (and offer
  foils only through the platform team's Foil Sheets).
- The Library "Packs" tab is retired. The Library keeps Browse only, with a "Pack Counter →" link where the tab was.
  The Card of the Day moves to the Collection under the counter ("Today's filing"); the Starter Kit form moves to the
  Collection as a one-time banner while a choice is pending; the Open Dojo switch moves to Personal Settings under the
  Field Agent menu (it is a preference, not a pack action).
- One verb everywhere: **Open pack**. "Rip", "Spend a ticket" and "Open a pack" go.

### 3.2 The beats

Times are from the tap. Each beat is one CSS animation on an element the ceremony owns. Tapping or pressing Enter or
Space never skips a beat that hides information; "Reveal all" exists for players who want speed.

| Beat | What you see and hear | Time |
| --- | --- | --- |
| 0. Arrive | The bag drops onto the counter and settles (a paper thud). Focus is on the bag: "Tear open Iron Wall". | 0–400 ms |
| 1. Tear | You tap, click or press Enter. The top strip rips off (rip sound), light spills from the opening. | 0–500 ms after the tap |
| 2. Deal face down | Five cards slide out face down into a row (phone: a fanned hand with the next card large in the middle; desktop: a row of five at 168 px). | 500–1,300 ms, 140 ms apart |
| 3. Tease | Cards that hold something good glow before they are flipped (rules in 3.3): a brass edge glow that breathes on a 1.6 s cycle, or a prismatic edge for a foil. Nothing else moves. | from 1,300 ms, until flipped |
| 4. Flip, one by one | You flip each card: tap it, or press Enter/Space for the next one. A plain card turns in 450 ms (card sound) and gets its "New" tab. A teased card waits 250 ms (a held breath), turns in 700 ms, then a foil gets a 900 ms shimmer sweep; a card that finishes the series gets a brass stamp. | your pace |
| 5. File | After the last flip, the five cards shrink into the series bar, which fills by five segments (600 ms), and the summary reads "5 filed · Iron Wall 30 / 42". Only now do "Open another pack" and "Done" appear. | 600 ms |
| 6. Series complete (only then) | A "SERIES COMPLETE" stamp slams (300 ms), gold paper confetti bursts once (shared `app/ui/paper-confetti.tsx`, seeded, about 2.4 s), and the rewards are dealt as small certificates one after another (150 ms apart): the fighter, the Gold Stars, the Foil Sheets, the title. A fanfare. | about 3 s |

- **Order of the cards in the reveal** is fixed by data, never random at reveal time: plain cards first, teased cards
  last, ties by catalog order. The pack's contents are already decided by the profile seed and pack number
  (`engine/economy/collection.mjs` `openBooster`, unchanged), so the same pack always reveals the same way.
- **No confetti on an ordinary pack.** A foil gets its shimmer and a "Foil pull!" stamp, not confetti.
- **Leaving early loses nothing**: the pack is filed before the bag appears (as today). Escape or "Reveal all" turns
  every remaining card at once, then the summary shows.
- **Card size on phones:** the card being flipped is shown at about 240 px wide (readable), the flipped ones collect in
  a strip of small cards below; tapping one in the strip shows it large again. The duplicate names under the cards go;
  the card face carries its own name, and the live region reads it.

### 3.3 What makes a card glow (data)

A new `boosterRules.reveal` block in `content/packs.json`, read by one pure function (`revealPlan(state, pack)` in
`engine/economy/collection.mjs`), never a card ID or name:

```json
"reveal": {
  "teasers": [
    { "when": "foil", "glow": "prismatic", "stamp": "Foil pull!" },
    { "when": "completes-series", "glow": "brass", "stamp": "Last one!" },
    { "when": "first-of-subtype-in-collection", "glow": "brass", "stamp": "New kind of card" }
  ],
  "maxTeased": 2,
  "flipMs": { "plain": 450, "teased": 700, "hold": 250, "shimmer": 900 }
}
```

`maxTeased` keeps the glow special: at most two cards in a pack glow, by the teaser order above.

### 3.4 Reduced motion and "still" settings

With `prefers-reduced-motion`, the site's reduced-motion setting, or a caller's `still` flag:

- No drop, no tear animation, no deal, no confetti, no shimmer sweep, no breathing glow.
- The bag is still a button ("Open Iron Wall"); pressing it shows the five cards face down **at once**.
- Teased cards carry a static brass outline and a visible text tag ("Something good") instead of a glow.
- Flips are instant (a 120 ms crossfade at most). You can still flip one by one, or "Reveal all".
- A completed series shows a still certificate with the stamp and the reward list, no confetti, and the live region
  says "Iron Wall is complete. Rewards: Mr. Clip, 1 Gold Star, 2 Foil Sheets, the title Iron Wall Archivist."

### 3.5 Keyboard, focus and screen readers

- The ceremony stays a modal dialog: focus trap, Escape, focus returned to "Open pack".
- Each face-down card is a button: "Card 3 of 5, face down. Flip it." After the flip: "Calculated Flinch, Defense.
  New. Foil." (polite live region). Enter or Space on the dialog flips the next face-down card.
- "Reveal all" is always present while cards are face down; "Open another pack" and "Done" appear after the summary.
- Every control at least 44 x 44 px; visible focus ring on cards and the bag.
- Sounds stay a guarded extra (Paper Foley); haptics, if used, only as an extra on the flip of a teased card.

### 3.6 Set-completion confetti everywhere

A series can complete outside a pack (Card of the Day, a Story Mode prize, a future Foil Sheet). One
`SeriesCelebration` host, mounted once in the app shell, compares the completed series before and after each career
change and shows the same beat 6 (stamp, gold confetti, reward certificates) over whatever page is open. If a pack
ceremony is open it hands the moment to the ceremony instead, so it never plays twice. A device record of celebrated
series (section 6) makes sure each completion is celebrated once per device, also when it happened in another tab.

---

## 4. Filed and unfiled, in the Collection and the Library only

The look is decided in one place, `ownershipLook(snapshot, key)` in `app/collection/collection.ts`: `"filed"`, `"unfiled"`,
`"issued"` (starter and every-profile cards, which everyone owns: no mark) or `"loan"` (Open Dojo: no mark). Every tile
in the Collection and the Card Library (both printings) reads it. **Matches, the mat, the Market, the hand, previews,
replays and the card dossier's large face never read it**, so cards always look normal in play.

| | Filed | Unfiled |
| --- | --- | --- |
| Face | Full colour, full contrast | Whole face visible and readable: art desaturated to about 15% (`filter: saturate(.15)` on the art layer only, never on text), text unchanged |
| Frame | Paper card on its offset shadow (`--pf-shadow-paper`) | Flat, no shadow, a 2 px dashed outline in `--pf-line-strong` |
| Mark | A red "FILED" rubber stamp in the top corner (`--pf-action-deep` in light, `--pf-action` in dark, rotated -8deg), sized so it never covers the cost or the rules | A small manila "Unfiled" tab on the top edge with the series name in the tab's title |
| Foil | The shared foil sheen and "Foil" badge (unchanged) | never shown |
| Screen reader | "Filed." in the tile label | "Not filed yet: Pressure Point series." |

- The First Printing envelope that covers uncollected cards goes, and so does the Second Printing pill over the rules
  text. Both printings use the table above.
- **Dark mode is designed, not inverted:** the unfiled card keeps its paper face (cards are printed objects), the dashed
  outline uses the dark `--pf-line-strong`, the tab uses the dark manila tokens. Contrast of the card text stays at
  least 4.5:1 because only the art layer is desaturated.
- **Filters:** "All · Filed · Unfiled · Foil" chips in the Library's Browse (44 px tall on every width, which also
  fixes the 30 px desktop chips) and in each Collection series view. The choice is kept for the visit
  (`paper-fu-collection-filter`, section 6).
- **Per-set progress:** in the Collection's "Card series" tab each series opens as a binder page: its cards in catalog
  order with the filed/unfiled look, "18 / 43 filed · 2 foils" and the completion rewards printed at the bottom of the
  page.

---

## 5. Reasons to collect

### 5.1 Set-completion rewards as data

In `content/packs.json`, each booster series gets a list in place of the single reward (the old `completionReward`
stays readable for older forks; the economy reads the list first):

```json
"completionRewards": [
  { "kind": "unlock-character", "catalogId": "DDB-CHR-CORE-026", "name": "Mr. Clip" },
  { "kind": "gold-star", "count": 1 },
  { "kind": "foil-sheet", "count": 2 },
  { "kind": "title", "id": "title:iron-wall-archivist" }
]
```

Second Printing mirrors get their own list from `secondPrinting.mirrorCompletionRewards` (a template: Gold Stars, Foil
Sheets and a title, no fighter, since the fighter came with the First Printing series), with an optional per-series
override.

How each kind is paid, so nothing is paid twice and saves merge cleanly:

| Kind | How it is paid | Where |
| --- | --- | --- |
| `unlock-character` | Derived from "series complete", as today | `unlockedRoster` (unchanged) |
| `gold-star` | Derived: the Workshop's earned Gold Stars count `gold-star` rewards of completed series, the same way they count level rewards today | `app/forge/workshop.ts` `earnedStamps` |
| `foil-sheet` | Claimed once into the wallet when the series completes; the claim is recorded in `claimedSeries` | `settle()` in `engine/economy/collection.mjs`, through the Foil Sheet adapter (section 7) |
| `title` | Derived: a title in `content/cosmetics.json` may carry `"series": "iron-wall"` and unlocks when that series is complete | `app/collection/cosmetics.ts` `isUnlocked` |

Suggested amounts (owner question 5): each series pays 1 Gold Star and 2 Foil Sheets plus its title; finishing every
series of a printing pays a printing title. 16 series then pay 16 Gold Stars, which is more than the six on the level
track today, so the Workshop's limits (two refined cards a match, one commendation per fighter) are what keep match
strength in check; the forge probe (`scripts/probes/forge-upgrade-probe.mjs`) is re-run before the amounts ship.

### 5.2 Collection score

One number, from data (`packs.json` `collectionScore`), computed by a pure `collectionScore(state)`:

```json
"collectionScore": { "card": 1, "foil": 3, "seriesComplete": 25, "seriesGilded": 50, "fighter": 5 }
```

It shows on the Field Agent card in the profile menu ("Collection 412") and at the top of the Collection. It is a
personal record, not a leaderboard: no ranks, no comparison with other players, no decay.

### 5.3 The Forge, said out loud

The Collection's series page says "12 of your cards can be refined in the Workshop" with a link, counted from
`refinableCards()` filtered by ownership (the Workshop already refuses cards you do not own).

---

## 6. The shop

### 6.1 The spendable balance and lifetime Merit

- **Merit stays lifetime.** It is never spent, never lowered; Clearance Level comes from it alone (the platform team
  owns the curve).
- **Petty Cash** (working name) is the spendable balance. It is **derived, not counted**: earned = lifetime Merit x
  `shop.balance.perMerit` (1 to start) + grants by source; balance = earned - the sum of purchase receipts. This is the
  same ledger shape the Gold Stars use (`app/forge/workshop.ts`), so a save can always be checked, a hand-edited counter
  cannot inflate it, and two devices merge by the union of receipts.
- If merged receipts ever exceed what was earned (two devices spent the same Petty Cash offline), the balance shows
  as owed ("You owe 120 Petty Cash: the next matches pay it back") and buying waits. Nothing already bought is taken
  away.

### 6.2 What it sells, prices as data

A new `content/shop.json`:

```json
{
  "currency": { "id": "petty-cash", "name": "Petty Cash", "perMerit": 1 },
  "items": [
    { "id": "booster-pack", "kind": "booster-ticket", "count": 1, "price": 300,
      "label": "Booster pack", "summary": "One pack from any series you have open. 5 cards you do not own yet; each has a 2% chance to be foil." },
    { "id": "foil-sheet", "kind": "foil-sheet", "count": 1, "price": 500,
      "label": "Foil Sheet", "summary": "Prints one card you own in foil." }
  ]
}
```

- A pack bought here is a Booster Ticket spent straight away at the Pack Counter, so packs have one rule set.
- The odds line is generated from the data (`cardsPerPack`, the foil chance the platform team sets), never typed.
- Prices are tuned against what matches pay: a finished match pays about 70 Merit on average, so a 300 Petty Cash pack
  is about four matches, on top of the ticket the match already paid. Completing everything takes about 144 packs; the
  shop speeds that up by roughly a fifth, it does not replace playing.
- **Never sold, for Petty Cash or money:** Merit, Clearance Levels, Gold Stars, Workshop refinements, Forge slots,
  fighters, anything that changes a match. The shop sells collection items only.

### 6.3 Where it lives

A "Supply Cabinet" panel in the Collection under the Pack Counter: the Petty Cash balance, the two items as large paper
requisition slips with their price, odds line and a "Buy" button, and the last five receipts. Buying asks once ("Buy a
Booster pack for 300 Petty Cash? You will have 1,140 left."); the receipt is saved before anything animates.

### 6.4 Fair now, and future-proof for money without loot-box pressure

Rules written into the plan and checked by tests:

1. No timers, countdowns, daily or weekly rotations, "limited offer", streak bonuses or login rewards in the shop.
2. Prices are fixed by the data file and identical for every player; no hidden discounts or bundles that obscure the
   unit price.
3. Every item that has chance in it prints its odds on the button, generated from the data.
4. Nothing bought changes match strength.
5. No currency conversions on screen beyond one: Merit fills Petty Cash at the printed rate.
6. **If real money is ever added** (a separate owner decision, with a legal review per country): money may only buy
   direct items (a named cosmetic) or Foil Sheets, priced in the local currency directly. Money never buys Booster
   packs, Petty Cash, Merit or anything random without the odds shown. Note for that decision: if a Foil Sheet yields
   a random foil from a pool, selling it for money is a paid random item, which some countries (for example Belgium,
   the Netherlands) treat as a loot box; a "you choose the card" Foil Sheet avoids that. This is owner question 4.

---

## 7. Adapters for pieces other teams own

- **Foil Sheets** (`app/collection/foil-sheet-adapter.ts`): `foilSheets(state)` reads `state.wallet["foil-sheet"]`;
  `grantFoilSheets(state, count, source)` adds to that wallet kind. When the platform team's economy lands with its own
  grant function, the adapter calls it and nothing else changes. Until then the Foil Sheet shop item and the series
  reward are shown and paid into the wallet, and spending a sheet is theirs.
- **Booster foil chance and the foil preview:** read from `boosterRules.foil.chance` as it stands; the platform team
  changes the number and removes the preview.
- **Level rewards and milestones:** read from the level track as data; this plan adds nothing to it.

---

## 8. Save records (every one through the storage adapter, every one in `app/platform/save-manifest.ts`)

| Record | Area / policy | What changes |
| --- | --- | --- |
| `paper-fu-career-v1` | local / career | New fields: `claimedSeries: string[]` (series whose one-time rewards, the Foil Sheets, were paid) and `purchases: { id, item, price, count, at }[]` (shop receipts). `wallet["foil-sheet"]` is the platform team's wallet kind. `normalizeState`, the transfer code (`exportCode`/`parseCode`, keys `cs` and `pu`) and `mergeCareers` (union of `claimedSeries`, union of purchases by receipt id) all learn the fields. `CAREER_SCHEMA` goes up by one so an older open tab reads the record read-only and can never write it back without them. |
| `paper-fu-career-v1-backup` | local / internal | Same shape, unchanged handling. |
| `paper-fu-celebrated-series-v1` | local / device | Series completions already celebrated on this device. Created with every series complete at the time, so importing a save never throws a pile of old confetti. |
| `paper-fu-collection-filter` | visit | The Filed / Unfiled / Foil filter for this visit. |
| `paper-fu-pack-counter-series` | visit | The series selected at the Pack Counter for this visit. |

Retired: `paper-fu-library-tab` stays listed (an old tab may still write it) until the Library tabs are gone for a
release; it never gets a `renamedFrom` because nothing replaces it.

Every new read and write is wrapped (blocked storage means a preview profile, never a crash), and
`tests/platform/save-store.test.mjs` already fails on an unlisted name.

---

## 9. Owner questions

1. **The name of the spendable balance.** "Petty Cash" (office joke, fits the Department) or another name? Its rate:
   1 Petty Cash per Merit earned?
2. **"Filed" is already a card stamp.** The first rung of the card stamp ladder (1 play) is called "Filed". Ownership
   should own the word. Recommendation: rename that rung "Logged" (display name only; its id `filed` stays, so saves and
   `stampedFrom` keep working).
3. **Confetti only when a series completes** (not on every pack)? Recommendation: yes; a foil gets a shimmer and a
   stamp.
4. **Foil Sheets for money, later:** should a Foil Sheet let you choose the card (fair, not a loot box anywhere) or
   give a random foil from a pool with the odds shown? Recommendation: choose the card.
5. **Series rewards:** 1 Gold Star, 2 Foil Sheets and a title per series (plus the fighter for First Printing), and a
   printing title for finishing every series of a printing?

---

## 10. Build order

1. Data and engine: `completionRewards`, mirror rewards, `claimedSeries` in `settle`, `revealPlan`,
   `collectionScore`, `content/shop.json` with its schema, Petty Cash ledger and `buy()` in `engine/`; the Foil Sheet
   adapter. Tests first (`tests/career/career.test.mjs`, a new `tests/shop.test.mjs`).
2. Filed/unfiled look and filters in the Library (both printings) and Collection; the envelope and the rules-covering
   pill go.
3. The Pack Counter in the Collection; the Library Packs tab retired; Card of the Day, Starter Kit and Open Dojo
   moved.
4. The new reveal (beats, teasers, reduced motion) and the `SeriesCelebration` host.
5. The Supply Cabinet (shop), the collection score on the Field Agent card.

---

## 11. Acceptance and browser checks

### Tests (`npm test`)

- `openBooster` contents and foils are unchanged for the same seed and serial (fingerprint of 200 seeded packs).
- `revealPlan` is deterministic, teases at most `maxTeased` cards, never reads a card ID or name (a test greps the
  module), and orders plain cards before teased ones.
- Completing a series pays its `foil-sheet` rewards exactly once, also after merging two careers that both completed
  it; Gold Stars and titles are derived and so never double.
- Petty Cash: balance = earned - receipts; merge by receipt id; owed balance blocks buying and takes nothing away;
  buying never changes Merit or level.
- `content/shop.json` validates; every item with chance has a generated odds line; no item kind is on the
  "never sold" list.
- The transfer code round-trips `claimedSeries` and `purchases`; an older schema record still loads.
- Every new save name is in the manifest; nothing writes around the adapter.

### Browser checks (built site, `npx vite preview`, Playwright)

At 390x844, 360x780 and 430x932 (phone first) and 1366x900, each in light and in dark, with a fresh profile and a
veteran one:

- Collection: Pack Counter, series picker (swipe and arrow keys), filed/unfiled binder page, filters, Supply Cabinet,
  collection score. No horizontal scroll; every control 44 px or more; focus visible.
- Library (both printings): unfiled cards readable (rules text never covered), "FILED" stamp never over cost or rules,
  filters 44 px on desktop too.
- Pack opening: each beat captured (arrive, torn, dealt face down with a teased glow, mid-flip, summary); a pack that
  completes a series shows the stamp, confetti and rewards once; Escape mid-reveal files everything and returns focus to
  "Open pack"; Enter flips cards in order; "Reveal all" works.
- Reduced motion: no confetti, no glow animation, instant flips, static "Something good" tag, still certificate on
  completion.
- A series completed outside a pack (Card of the Day) celebrates once on the open page, and not again after a reload.
- A match after all this: cards on the mat look exactly as before (no stamp, no desaturation).
- Before handoff: no accidental green, no theme drift between the two themes, no dead selectors left from the envelope
  and the Packs tab, search, navigation, modals and toasts unaffected.

---

## 12. As built (Dec 11)

Everything in sections 3 to 8 is built as written, with these notes.

**Where it lives**

| Piece | Files |
| --- | --- |
| Rewards, reveal plan, collection score, `claimedSeries`, merge | `engine/economy/collection.mjs` (`seriesRewards`, `claimSeries` inside `settle`, `revealPlan`, `collectionScore`, `mergePurchases`), `content/packs.json` (`completionRewards` per series, `boosterRules.reveal`, `collectionScore`, `secondPrinting.mirrorCompletionRewards`), `content/packs.schema.json`, `scripts/check/check-packs.mjs` |
| The shop | `content/shop.json`, `engine/economy/shop.mjs` (`shopProblems`, `createShop`: `balance`, `oddsLine`, `buyBlocker`, `buy`), `app/collection/shop.ts`, `app/story/supply-cabinet.tsx` |
| Career fields and transfer | `app/career/career.ts` (`claimedSeries`, `purchases`, transfer keys `cs`/`pu`, `careerStore.buy`, `changedBy: "import"`), `CAREER_SCHEMA` 2 |
| Foil Sheet adapter | `app/collection/foil-sheet-adapter.ts` (reads `wallet["foil-sheet"]`; the only file to change when the platform economy lands) |
| Pack Counter and reveal | `app/collection/pack-counter.tsx`, `app/collection/paper-bag.tsx`, `app/collection/pack-reveal.ts`, `app/collection/pack-ceremony.tsx` (beats 0 to 6), `app/collection/series-certificates.tsx` |
| Celebration outside a pack | `app/collection/series-celebration.ts` (device record, hold while a ceremony is open), `app/collection/series-celebration-host.tsx` (mounted once in `app/shell/companion-app.tsx`) |
| Filed / unfiled | `app/collection/collection.ts` (`look`), `app/collection/ownership-mark.tsx`, `app/collection/ownership-look.css`, `app/collection/collection-filter.ts`, `app/collection/ownership-filter-chips.tsx`, used by `app/cards/card-library.tsx`, `app/cards/printing-page.tsx`, `app/collection/series-binder.tsx` |
| Moved off the Library | `app/collection-desk.tsx` (Today's filing, Starter Kit banner), Open Dojo in `app/shell/settings-page.tsx`; `app/library-tabs.ts` deleted |
| Derived rewards | `app/collection/series-progress.ts`, `app/forge/workshop.ts` (series Gold Stars), `app/collection/cosmetics.ts` + `content/cosmetics.json` (series and printing titles) |
| Collection score | `app/career/career-summary.ts`, the Field Agent card (`app/career/career-ui.tsx`), the Collection heading |
| Tests | `tests/collection/collection-packs.test.mjs` (20 tests), plus updates in `tests/career/career.test.mjs`, `tests/collection/packs-data.test.mjs` |

**Notes and small calls made while building**

- The shop's pack is sold only while a series is open to it (`nothing-to-open`), so a bought ticket can never turn
  into Merit through the "everything owned" conversion.
- When the Pack Counter has no ticket, its one button reads "Buy a pack · 300 Petty Cash" if the cabinet can sell
  one, otherwise "Earn a ticket". Buying there files the receipt and opens the pack straight away.
- A completed series offers a foil reprint at the counter as before (that is the existing foil rule); the platform
  team's Foil Sheet economy replaces or keeps it.
- The pack opening tells the page-wide celebration to wait while it is open and marks the completion it showed as
  celebrated, so a completion never plays twice. An imported save (`changedBy: "import"`) records its completions
  silently.
- The booster foil chance is read from `boosterRules.foil.chance` (8% today); the platform team lowers it to about 2%
  and the odds line follows the data. The dossier's "Preview the foil printing" button is still there for them to
  remove.
- The card stamp ladder's first rung is still named "Filed" (owner question 2 is open).

**Browser checks run** (built site, `vite preview`, Playwright, veteran profile): the Collection, the binder page, the
Supply Cabinet and both Library printings at 390, 360, 430 and 1366 in light and dark; the pack opening at every width
in both themes, and with reduced motion at 390 in both themes. Results: no horizontal scroll, no control under 44 px
on the Collection, the cabinet or the binder; the bag has focus when the dialog opens, Enter tears it and flips the
cards in order, "Reveal all" works, confetti only on the pack that completes the series (none with reduced motion),
Escape returns focus to "Open pack", and after a reload the Foil Sheets paid stay at the paid amount and nothing is
celebrated again. A Foil Sheet bought in the cabinet left Merit (and so the level) unchanged. Two fixes came out of
the checks: the "Something good" tag no longer widens its card on phones, and the binder's "Unfiled" tab stands above
the card instead of covering its name.


**Review pass (Dec 11, a collector on a phone).** Seeded collector save (25 tickets, 6,000 Merit, one First and one
Second Printing series a card short) at 390x844 light, 360x780 light and dark, 390x844 dark with reduced motion and
1366x900 dark. Five fixes came out of it:

- Quick taps are never swallowed: a card can be flipped while another is still turning (before, a tap during a 450 ms
  turn did nothing, so a fast collector had to tap twice). A pack with five quick taps now takes about 2.5 s.
- On phones the five face-down cards lie large (three and two, about 96 px wide) until the first flip, instead of a
  60 px strip under an empty stage; the summary shows the last card turned large (tap any card in the strip to see it),
  instead of five thumbnails.
- Leaving a pack that completes a series before its last beat (Escape or "Later" while cards are face down) no longer
  loses the celebration: the completion counts as celebrated only once the pack opening shows it, otherwise the
  page-wide celebration plays it as soon as the pack opening closes. Still exactly once, and not again after a reload.
- A pending Starter Kit choice no longer pushes the Pack Counter below the fold: the requisition sits under it.
- The Second Printing Library's "Unfiled" tab stands above the card like the binder's, so it no longer covers the
  card's type line.

Checked and fine: confetti only on the pack that completes a series (none with reduced motion), Foil Sheets paid once
(4 after two Second Printing series, 6 after the First Printing one) and unchanged after a reload, buying a pack and a
Foil Sheet leaves Merit at 6,000, no control under 44 px in the Collection, the pack opening, the cabinet, the binder or
the celebration, no horizontal scroll, no console errors, and a Quick Duel mat shows no ownership marks at all.
Still open for the owner: Second Printing series pay 1 Gold Star and 2 Foil Sheets but no title of their own (only
First Printing series have titles in `content/cosmetics.json`).
