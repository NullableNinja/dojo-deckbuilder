# Card Forge v6: a layout you can follow

Dec 11, 2026. Built on branch `forge-layout` (from `spotlight-tutorial`). The design study that led here, its audit
and its prototype shots were reviewed by the owner the same day.

## The owner's answers (Dec 11, binding)

1. The recommended layout is approved: Guided Steps, plus Workbench's tappable card and Hub and Recipes' recipes and
   Gold Star screen.
2. **Save and add to my Market** is the default end of making a card.
3. Gold Stars (Improve a card, Upgrade a fighter) sit on the Forge's home.
4. The how-to's guide is not Coach Karen. It is one of the trainers Alice, Bob, Dummy or Formless, rotating between them
   deterministically (for example by how many times the tour has run). The rotation is data in the tour file, never
   code that branches on a name. (This lands with the tour file; see "Next".)

Nothing in the rules changed. Prices come from the engine's one formula (`engine/custom-cards.mjs`), and the Forge Five,
Gold Stars and match rules are exactly as decisions 235 and 248 left them. Saved cards, the Forge Five, drafts and
share links keep working: the binder (`paper-fu-forge-v3`) and draft (`paper-fu-forge-draft-v2`) records are
unchanged; a draft now also remembers the builder step it was on, and older drafts open on step 1.

## Screens and addresses

Every screen has its own address (`app/shell/routing.ts`), so Back works and the how-to can point at each one.

| Address | Screen | File |
|---|---|---|
| `#forge` | The Forge's home: "Make a card that plays in your matches" (or "+ New card", My cards and Continue for a returning player), three recipes, the Forge Five slots, Gold Stars | `app/forge/forge-home.tsx` |
| `#forge/build/<step>` | The builder: Type, Power, Effect, Look, Finish | `app/forge/forge-builder.tsx`, `app/forge/forge-steps.tsx` |
| `#forge/card/<uid>` | A saved card: "… is in your Market", Play a Quick Duel with it, the practice mat, edit, share, sparring report | `app/forge/forge-card-screen.tsx` |
| `#forge/binder` | My cards: the Forge Five slots, the grid, binder tools | `app/forge/forge-binder-panel.tsx` |
| `#forge/recipes` | All six recipes | `app/forge/forge-home.tsx` (`RecipeRow`) |
| `#forge/improve` | Improve a card: pick, then Original / Improved, one brass button | `app/forge/forge-gold-stars.tsx` |
| `#forge/fighter[/<id>]` | Upgrade a fighter | `app/forge/forge-gold-stars.tsx` |
| `#forge/c/<code>`, `#forge/f2.<code>` | A share link: opens the builder on Finish, ready to keep | `app/forge/card-forge-page.tsx` |

The old five-tab page (Rules, Art, Play, Binder, Workshop), its proof dock, the Original / Forged preview comparison,
the Resume banner and `#forge/workshop` are gone, with their CSS. The visit record that remembered the open tab
(`paper-fu-forge-tab`) is no longer written.

## The builder

- **One decision per screen on a phone**, with Back and Next in a dock fixed to the bottom (the site's bottom bar steps
  aside while the builder is open, decision 235). The card being made sits on a bench above the question, and the
  dock's top line is the **price meter**: the coin, "Costs 4 to buy", the Fair price tag and a pip for each Focus up to
  the Forge's top price. Both stay on screen on every step.
- **From 861 px**: the steps on the left (each with what it holds so far), the question in the middle with Back and
  Next under it, and the live card with the price meter on the right, sticky. Between 861 and 1180 px the step list
  becomes a row over the question.
- **One page** (the switch in the builder's header) stacks all five steps with Save at the bottom. It is a setting on
  this device, `paper-fu-forge-layout-v1` (`"page"` or `"steps"`), kept through the storage adapter.
- **Tap the card**: it opens big, and tapping its name or picture, price, power, zone or rules goes to the step that
  changes it (buttons under the card do the same for the keyboard).
- **A new card** starts as an Attack to the Mid, power 2, no effect, with a fresh name no card in the binder has and a
  picture that fits its type and zone. Until the player types a name or changes the picture, changing the type renames
  the card and changing the type or zone redraws the picture (`app/forge/forge-flow.ts` `withChange`).
- **Effects**: four good first picks per type, then More effects grouped On your opponent / On you (read from each
  effect's own `record.target`), each with "+1 to price" or "+½ to price".
- **Finish**: a checklist, then where it goes. **Save and add to my Market** is picked; one tap saves the card and puts
  it in a free Forge Five slot. When every slot is full the step lists the starred cards and Save waits until one is
  picked to swap out (it stays in My cards). "Just save it to My cards" is the second choice. A card that cannot join
  the Market (not ready, or the player's matches deal the Second Printing) says why and saves to My cards.
- **Keys**: 1 to 5 jump to a step already reached, Enter in the name field is Next, Escape closes a sheet.
- Game words (Market, Focus, Forge Five, Gold Stars) are buttons that open a one-line definition with the Glossary behind it.

## Data

- `content/forge-recipes.json`: the six recipes (Slippery Sweep, Quick Jab, Brace, Inkwell Elbow, Paper Shield,
  Breathe), each a design and one line. They replace the menu's `templates` (Jab, Brace, Breathe) and "Surprise me".
- `content/forge-guide.json`: the first picks per type, the picture for each type and zone, and the game words.

## Spotlight hooks for the Forge's how-to

The same on phone and desktop. `tests/forge/forge-flow.test.mjs` checks that the Forge renders each one.

| Hook | Where |
|---|---|
| `forge-start` | Start my first card / + New card, on the home |
| `forge-show-me-how` | Show me how, on the home (rendered once a tour file for the `forge` surface is registered) |
| `forge-type` + `data-tour-value` Attack / Defense / Kata | The type choices |
| `forge-zone` + value High / Mid / Low / Any | The zone choices |
| `forge-power-plus`, `forge-power-minus` | The power stepper |
| `forge-price` | The price meter, always on screen (the dock on a phone, under the live card from 861 px) |
| `forge-effect` + value (effect id) | Each effect |
| `forge-card` | The live card (the bench on a phone, the right-hand column on desktop) |
| `forge-name` | The name field |
| `forge-pose` | Change pose, for the first character on the card |
| `forge-dest` + value market / binder | Where it goes |
| `forge-swap` | The swap list when the Market is full |
| `forge-next`, `forge-save` | The dock's Next, and Save on Finish |
| `forge-play` | Play a Quick Duel with it, on the saved card's screen |
| `forge-recipe` + value (recipe id) | Each recipe row |

## The how-to: "How to build a card" (built Dec 11)

The study's tour script (`forge-tour.md`) as data on the shared spotlight engine (docs/spotlight-tutorial-plan.md):

- **The tour:** `content/tours/forge-first-card.json`. Ten steps from the Forge's home to a saved card in the Market:
  Start my first card (or New card), what kind of card, Low then Next, + once, the price, Wet Floor then Next, your
  card, the name then Next, Save and add to my Market, and "… is in the Market of your next Quick Duel" with Finish.
  Optional steps appear only when needed: "Where it goes" (the player picked Just save it), "Make room" (every Forge
  Five slot is full). When the Market cannot take the card (not ready, or the matches deal the Second Printing), the
  tour saves it to My cards and its ending says so. Each do step moves on when the player does the real thing.
- **The guide** is Alice, Bob, the Dummy or Formless, one per run in that order (owner answer 4): the tour file's
  `guide` is a list, the engine's `guideFor` picks by the run count kept in `paper-fu-tours-v1` (`runs`), and each
  guide's own words for the first and last steps and the outro are in the file (`say`, `outro`). Their portraits are
  the Fundamentals examiners' (the actor packs). No code names a guide.
- **Facts:** `app/learn/tour/forge-tour-facts.ts` (pure): `screen`, `step`, `stepNumber`, `kind`, `zone`, `power`, `cost`
  (the engine's price), `effects`, `offered`, `plan`, `dest`, `needSwap`, `marketOpen`, `startLabel`, `saveLabel`,
  `saved`, `inMarket`, `name`. The page hands them in (`app/forge/forge-how-to.tsx`); the overlay is the engine's.
- **Where it starts:** the one-time offer on a first Forge visit (words in the tour file's `offer`; "I'll look around"
  and Escape are remembered), Show me how on the Forge's home, and Settings → Play → Guided tours → Show me again.
- **Skip, pause, resume:** Skip ends it and keeps the draft; Pause and Escape give the page back with a Resume chip at
  the bottom (above the dock on a phone, clear of the builder's header); a player who wanders to another step or the
  home sees "Go to step 3, Effect" and the tour carries on when they get there (Continue reopens the draft at its step).
  While a step is up the builder shows its steps one at a time; One page comes back when the tour pauses or ends.
- **Hook change:** `forge-price` is now the always-visible price meter (the dock on a phone, under the live card from
  861 px), not the slip under the stepper, which a phone's dock covers.
- **Engine additions (generic, tested in `tests/learn/tour-script.test.mjs`):** a target's `value` (`data-tour-value`), a
  step's `nextLabel`, a list of guides with their own words, the run count, Next on the last step completing the tour,
  `useTour`'s `run` (Show me how restarts while the page is open), facts that may read whether the run is going, a
  bottom place for the chip, and a read-only target below the fold scrolled into view.
- **Tests:** `tests/forge/forge-tour.test.mjs` plays the tour on a model of the Forge page built from its own pure modules:
  the intended line (a Low, power 3 Attack with Wet Floor, 5 Focus, in the Forge Five and playable), the next run's
  guide, and off-script lines (Just save it, a full Market, a Kata, a closed Market, a recipe, wandering home, pause at
  every step, Skip at five steps with the draft kept, a reload). Every hook it lights is rendered by the Forge and every
  value it names is on offer.
- **Browser walk (Dec 11):** the built app in Playwright at 390 × 844 light and dark (and a dark, reduced-motion second
  run with Bob), 360 × 780 dark, 820 × 1180 light and 1440 × 900 light: every step lit and ringed, the note never over
  a lit control and inside the screen, no control under 44 px, no sideways scroll, no page errors, ending `completed`
  with the card in the Market.

## New-player review (Dec 12)

A brand-new phone player's pass (390 x 844 and 360 x 780, light and dark, plus reduced motion), with an accessibility
check. Fixed, presentation only (`tests/forge/forge-review.test.mjs`):

- **Play a Quick Duel with it** no longer stops on the Play page's one-time "First match?" offer: its guided match is
  a seeded Orientation table that never deals the Forge Five. The offer waits for the next visit to Play, unfiled
  (`app/learn/tour/offer-hold.ts`).
- **The saved card's screen** fits the card, the headline and Play a Quick Duel with it on a phone's first screen (a
  smaller card under 600 px), so the how-to's last step also shows the card with its "In your Market" stamp.
- **Gold Stars**: improving a card or filing a Field Commendation shows a toast (it was only spoken to screen readers).
- **Focus**: Start, + New card, a recipe, Continue, Save, Pick and Improve no longer drop focus to the page: the new
  screen's heading takes it (`app/ui/focus-landing.ts`), and the how-to's end returns focus to the card's headline. A
  fresh load keeps the browser's own start. Shift+Tab no longer leaves a focused control under the sticky header.
- **Text**: the Forge Five slot words and the backdrop names were 9 px (the browser's `small`); now 11 px. Each
  Forge Five slot is read once to a screen reader.
