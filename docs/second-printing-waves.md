# Wiring the Second Printing: how each wave works

Goal (Tommy, 2026-12-04): every Second Printing card playable, each one proven in real matches.

## Where things stand

- `content/editions/second-printing/COVERAGE.md`: what runs, what is blocked and by which engine pieces, and the
  **unlock order** (the pieces to build next, in the order that finishes the most cards soonest).
- `content/editions/second-printing/TRIALS.md`: every card that runs, tried in seeded full matches.
- Wave 1 (Phase 4, 2026-12-03): 47 cards. Wave 2 (2026-12-04): 17 Katas, 64 cards. Wave 3 (2026-12-04): reveal and
  reserve, set aside until after the Hide draw, moves from a discard, "if any was removed", Tempo spent this round,
  window-based optional uses: 75 cards. Wave 4 (2026-12-05): labelled choices in a wrapper (with the flags their cards
  print), nativeEffect labels that name the operation's own effect, "no Reversal from this Block", +1 Guard on the
  played Defense for its strike, and a Defense's choice asked as it is chosen (like an Attack's precommit): 77 cards.
  Wave 5 (2026-12-05): conditions on hands (at declaration, excluding the source), HP at half or less, free Hands,
  equipped Weapons, Attack plays this Yell and turn, Punch + Kick + Kata played earlier this Yell, a status below its
  cap, and "an Attack Hit this fighter since your last Hide" (recorded by the game, cleared at that player's Hide).
  It also fixed "once per action" limits so two printed effects with the same trigger and action each get their own
  use (Do-Not-Disturb Teep's second Paper Cut): 88 cards.
  Wave 6 (2026-12-05): "your next Attack this turn" (gone at your Hide if unused), a Reaction's change to the Attack
  it answers, "draw after combat", Junk destroyed from hand or discard, discards and bottom-decks of a printed card
  type, optional statuses ("you may apply"), "put 1 back on top and the rest on the bottom", "remove X: Y", heal
  that cannot revive. Costs printed as "X: Y" must be payable for the card to be played, and an equipped card's
  activation is offered only when it would do something (Frozen Burrito looped the computer at Initiate): 100 cards.
  Trials give a card that needs circumstances up to six more seeded matches before calling it never played.
  Wave 7 (2026-12-05): return a card of a type from the discard, put a hand card on the deck (top, or either end
  when the card says so), "you may pay X to Y", top-deck an Attack as a cost (needed to play the card), and "look at
  the top N, take one of a type, bottom the rest" (searchTop, read as the plain look-and-take): 106 cards.
  Wave 8 (2026-12-05): a printed-Guard filter, "apply X" that must be legal before the card is played (Laminate's
  reapplication lock), an optional Junk from hand or your own discard, "take exactly one if any", a discard paid all
  at once ("discard 1 other card: ..."), and "if a token was removed": 112 cards.
  Wave 9 (2026-12-05): weapon and armor uses that read this Yell's Attack plays (the second one, a different zone
  from the first, all three zones), another Weapon in the other Hand, Laminate's reapplication lock, a Mid strike
  blocked this round, Stapled at the strike's zone, and the opponent's statuses before payment. Fixes: a choice that
  waits for its player keeps the strike's zone, damage and role; an Attack under Stapled that paid to change its zone
  is not asked about the staple a second time (it lost the Attack): 121 cards.
  Wave 10 (2026-12-05): "after combat" draws judge their condition and limit once the strike is over, a Block of
  your Attack remembered until your Hide, the condition a repair found, an HP cost that names itself, and "until
  Hide, after your next Attack in a different zone from the previous one" (fires once, ends at the Hide): 126 cards.
  Wave 11 (2026-12-05): **named compositions** (`engine/effects/effect-compositions.mjs`): resolvers that are an exact
  combination of pieces the interpreter already runs are written out as those pieces when the program is read (an
  optional Junk discard to draw, shed Stapled or Wet Floor for Guard, reveal for Guard, choose Guard or Barrier,
  return from the discard, close the Attack window, Focus by the target's Equipment count, and more). Each matches
  only its exact published shape; anything else keeps blocking. Fix: an item that breaks from wear withdraws a
  "Use it?" offer it could no longer pay for; a played Defense's "after this resolves" now runs (the core runs it
  for the Attack only, so Internal-Mail Block was dealt but did nothing; every running card's trigger was audited
  against the moments the game fires): 143 cards.
  Wave 12 (2026-12-05): removal counts bound by name ("if a stack was removed ... otherwise ..."), "play only if X
  can be newly applied", reveal your hand and read what it held, and "choose one" modes followed by a shared
  effect: 148 cards.
  Wave 13 (2026-12-05): item uses "when declaring your Attack" are asked as the Attack is declared, one item at a
  time and before any Reaction ("Use the Rope Dart?" / "Not now"); the answer is kept for when the use fires with the
  strike, so it is never decided for the player mid-strike. Eligibilities: your first Attack this Yell, an Attack
  after another, a Low Attack, a target with Rush Order: 153 cards.
  Wave 14 (2026-12-05): the hand as an Attack is declared (recorded then), "if your own effect removed a negative
  status this turn", a chosen ready item exhausted as a cost (a qualifying use where printed), and the Rush Order
  transfer: 159 cards.
  Wave 15 (2026-12-05): "your next Market purchase costs N less, minimum M" (2 less for permanent Equipment where
  printed; a second copy does not stack): a discount register the price and the purchase both read, used once and
  gone at that player's Hide: 162 cards.
  Wave 16 (2026-12-05): reveal-the-top cards that compare (its cost against the Attack's printed Power; its printed
  Focus), your Attacks Blocked this Yell and your Defenses that Blocked since your Hide (recorded by the game), and
  "no Reversal for the rest of this round" (compositions may now stand for two operations): 167 cards.
  Wave 17 (2026-12-05): Defenses that answer the strike's damage: direct damage equal to the Attack's printed Power
  (capped), reflect 1 or 2 strike damage, "if this strike deals exactly 1", and prevent a final damage of exactly 1
  (read where the strike's damage is final, after Barrier): 171 cards.
  Wave 18 (2026-12-05): zones: an Attack's declared-zone choice (the zone question the Attack already asks), a zone
  named and bound for a status that records it ("Record High or Low for Stapled" is asked first), the previous Attack
  in the other of High and Low, three Attacks in three zones. Fix: a printed "then" on a simple action (draw, heal,
  lose HP, apply ...) now runs: Overtime Espresso charged 1 HP and gave nothing; HP costs are checked before play:
  175 cards.
  Wave 19 (2026-12-05): cards set aside until a later moment: "after your next Hide draw" (the existing escrow) or
  "at your next Initiate", with a bonus Focus riding on a card played that returned turn: 177 cards.
  Wave 20 (2026-12-05): handlers read as compositions too (choose a present status to remove, set a hand card aside
  until the Hide draw, choose a legal branch), and "has at least N stacks". Fix: HP lost to any effect now checks for a
  K.O. at once (Liability Shoulder Roll's reflected hit left a 0-HP attacker playing on): 181 cards.
  Wave 21 (2026-12-05): **Reaction Items** are dealt: their printed play ("Reaction to a (Low) strike targeting
  you. Destroy this: ...") is offered in the Reaction window when its window and conditions hold, pays its costs,
  then changes the incoming strike. Fix: under Stapled, an Attack that cannot use the recorded zone and has no other
  card to discard is no longer listed as legal: 183 cards.
  Wave 22 (2026-12-05): a Reaction's effects held for the strike it answered ("if it is Blocked", "after that
  strike"), run with the strike's outcome; a strike that never resolves pays nothing: 185 cards.
  Wave 23 (2026-12-05): Defenses that act after the strike they block (held with the strike, like Reactions):
  look at the top 3 and destroy a Junk among them, put the Defense itself on the bottom of the deck, a Guard trade for
  a look-and-take after the strike: 188 cards.
  Wave 24 (2026-12-05): Defenses kept in play until your Initiate, doing what they print then (a set-aside card
  with an "on return" program), exhausting items or returning a Weapon for Guard, top-decking from the discard, and
  bottoming a Defense to take one back. Fix: a Weapon returned to hand leaves the exhausted list: 194 cards.
  Wave 25 (2026-12-05): Defenses that trade a normal allowance: Tempo for Guard "instead of its normal benefit" (never
  both), this round's Reversal for Barrier, and a zone stamp giving the next Defense in that zone +2 Guard (starter
  Defenses included): 197 cards.
  Wave 26 (2026-12-05): riders for "your next Attack this Yell" (+1 first-strike power, Flow, +1 only if it changes
  zone, any zone but this one), taken by the next Attack as it is declared and gone at the Hide: 201 cards.
  Wave 27 (2026-12-05): discards that remember what they paid (by name: "if a discarded card was Junk", "add its
  printed Attack Bonus", read from the Weapon's own program), Focus spent as a cost, and Power from the zones your
  earlier Attacks used: 205 cards.
  Wave 28 (2026-12-05): "spend 1 existing Focus" as a cost, "if this strike deals at least N", next-Attack Flow and
  next-Kata bonus Focus (exact printed patterns with no resolver name, read like the compositions). Fix: "no Katas"
  restrictions now stop the starter Katas too (they print subtype Starter with a Kata tag): 210 cards.
  Wave 29 (2026-12-05): items used in an incoming strike's Reaction Window ("Use Cardboard Chestplate" next to the
  Reaction cards, in the zones the window names; an item asked as the strike is declared), the struck fighter's item
  uses after a Low Hit, "Any" Armor covering every zone, the v3 exhaust cost (`requireReady`, `equipment.exhaust`),
  and riders that give Flow only to a Low Kick or let the next Attack go Low for -1: 217 cards.
  Wave 30 (2026-12-05): strike changes held per Attack (a damage cap before Barrier, Character DEF ignored), from the
  Attack itself, a declared item use, or a Reaction-Window item; follow-ups "after this strike" that read its outcome;
  what a Defense paid remembered by name until it Blocks; Tempo spent on this strike (the Attack's own +1 is counted
  once both sides' Tempo is settled); discarding the whole hand; a refund after combat; a played Kata moved to the
  bottom of the deck; "if you paid that cost" and named modes read as labelled options. Fixes: a Weapon paid away as
  its Attack is declared no longer gives that strike its Weapon ATK; "destroy this" is a payable item cost (it was never
  offered); the audit now records "after combat" effects that happen: 230 cards.
  Wave 31 (2026-12-06): Weapon ATK as part of the strike: what each attacking Weapon gives is recorded, a Reaction or
  item can ignore one Weapon's (up to 2) or a total (up to 3), a Block can shut a Weapon off against that fighter for
  the turn, and an Attack can borrow the target's printed Character ATK without its own Weapons; items that move a card
  (the deck's bottom card into hand, a hand card onto the deck, the resolved Punch or the blocking Defense back from
  play or discard). Fixes: X-Ray Paper's window was never recognised as a strike window (it could not be played); a
  Weapon paid away at declaration takes back only the Weapon ATK it actually gave: 238 cards.
  Locations wave 1 (2026-12-06, after the card rewrite brought the total to 448): Locations enter the Second Printing.
  The Location deck holds every Second Printing Location that runs (never the Market); the table's Locations switch
  decides whether scenes appear, as in the First Printing. The current Location hears the scene events the game reports
  (`LOCATION_EVENTS` in `engine/effects/effect-program.mjs`: `sceneReveal`, `manualSceneAction`, `purchase`, `junkDestroyed`);
  an effect answering any other event keeps its card blocked under `condition locationEvent <event>`. A Location's
  own action is a legal action (`use-location`) in its player's Yell, offered only when it would do something. Its
  `location.v3.*` resolvers are compositions (`engine/effects/location-compositions.mjs`): `payCosts` (costs paid together
  before the effects; "Not now" except on a manual action; a first opportunity spent by the first event, paid or
  not), `countSceneEvents` (a count shared by every player for this scene entry), `requestSceneChange`,
  `forEachPlayer` (each conscious active non-Boss player in turn, as that player) and `moveCards` (three printed
  shapes), plus `chooseSinkCleanse`. A requested Scene Change waits until the enclosing action (choices, a whole
  Attack) is over, happens once per entry, and is the same change as a K.O. or Honor change at that moment. 455
  cards: Surplus Supply Grand Reopening, Shredding Bay Behind Records, Night-Shift Reception Kiosk, Basement
  Lost-Property Office, Rail Archive Mezzanine, Wellness Stretch Office, Break Room Sink. Computer opponents use a
  scene action while above half HP. The trials stage a Location under test as the current scene. Review fix: Junk
  that a Fighter's own ability destroys (the core's "destroy the discarded Junk" choice) is a `junkDestroyed` scene
  event too, so it counts toward Basement Lost-Property Office's Scene Change.
  Learned Combos wave 2 (2026-12-06): a Learned Combo is an equipped ultimate in its player's one **Combo slot**
  (`SecondPrintingGame.slotLearnedCombo`), never a Market, deck, hand or discard card. Its activation is a legal action
  (`activate-combo`) in its player's own Yell, once per controller cycle (reset at that player's Initiate), offered only
  when its whole program could finish now: every fighter it must choose, every Attack it must play and every mandatory
  cost is available (`comboActivationReady`). Native choices (`engine/combos/combo-programs.mjs`, exact printed shapes only):
  `select` a conscious, legally targetable opposing fighter (later "opponent" effects land on it) or a wholly Blocked
  Attack still in your play area from this Yell; `moveCards` that card to the top of the deck; `playPhysicalAttack` one
  actual Attack from hand (tag and declared-zone filters) through the normal pipeline, with riders on that Attack only
  (+N or "N + Barrier removed" first-strike Power, Piercing, any legal zone, an on-Hit and an after-resolve effect);
  `endAttacks`. The Combo's Attack gives its attacker no Focus. A look at the top of the deck may now take cards of
  different card types (one per type). A Combo whose window is not its own Yell, or whose authors marked its program
  `partial-proposed` (Block, Stock, and Barrel; Guarded Optimism), stays blocked. Five of the 16 unprogrammed Combos were
  programmed from their printed text in `redesign/combat-v3/combo-overrides.mjs` (Bird Law, Body Shop Special, Comment
  Period Closed, Flexible Schedule, High-Low Budget Cut; synced into `published-models.json`, awaiting the D7 review).
  Running Combos: Bird Law, Body Shop Special, Budget Breathe Bonk, Comment Period Closed, Curriculum Vitae, Flexible
  Schedule, High-Low Budget Cut, Low-Hanging Fruit, Lowered Expectations, Personal Space Violation, Questionable
  Geometry, Permit and Roundhouse, Return Receipt: 465 cards. Nothing deals a Combo into a slot in a real match yet (the
  Combo redesign decides how Combos are acquired and what Momentum costs); the trials slot the Combo under test for seat
  0, and computer opponents use a slotted Combo whenever it is offered. Review fixes: an Attack declared in its
  Stapled zone now uses the staple up ("use the recorded zone legally and consume it"; it used to stay until Hide), and
  a Combo whose Attack "may use any legal zone" (Bird Law, Questionable Geometry) counts that permission when it checks
  a Stapled zone, so it is offered (and finds its Attack) when only the permission reaches the staple.
  Every dealt card passes its trial.
  Learned Combos you can earn (2026-12-07, owner decision 226: `docs/combo-redesign-options.md` A + B). The amounts are
  data, `content/editions/second-printing/learned-combos.json` (read by `engine/combos/learned-combos.mjs`, copied into the
  browser's `runtime.json`): **Momentum** cap 100, +25 to the attacker for each Hit (the defender lost HP) and +25 to
  the defender for each Block (no actual HP loss, whatever absorbed it); an Attack a Combo played gives neither fighter
  any, and Focus never fills it. A Combo is used in its player's own Yell by paying its printed Momentum (100 on every
  card), once per controller cycle, and using one counts as "Trigger one learned Combo" (the Red Belt exam). **Belt
  draft:** each promotion offers 3 Combos from the supply (Combos that run and nobody knows or is being offered; one
  instance per card, as the Combo policy prints), drawn with the game's seeded RNG; learning is free, at most 2 are
  known, and when full the player may keep theirs or forget one of their choice (it returns to the supply).
  **Breakthrough:** performing the pattern of a Combo nobody knows offers it once the action is over (at most 1 offer a
  turn, each Combo once a player a game; "Not now" declines). The pattern is the Combo's structured requirement in
  `content/combo-requirements.json` (its First Printing pattern, "Low Attack → Low Attack"); the four Paperwork Combos
  have none, so they are only drafted. Computer opponents learn the first offer (forgetting the Combo known longest) and
  use a Combo whenever one is offered. Measured with 80 seeded Master-vs-Master games per setting (6.2 rounds without
  Combos): 25/25 gives 3.1 Combo uses a game (about 1.5 a player), 4.9 drafts and 4.4 Breakthroughs, 5.6 rounds; 20/20
  gives 2.6 uses, 34/34 gives 3.7 and 50/50 gives 4.7. Table option `learnedCombos: "off"` (table revision 4) keeps
  older Second Printing saves without any of it. The mat draws a Momentum meter on each fighter strip (table and phone),
  a "Use Combo · 100 Momentum" action beside the Equipment and scene actions, and the draft, Breakthrough and "which do
  you forget" questions in the decision sheet with the Combos as cards. Programs completed or written from printed text
  (`combo-overrides.mjs`, synced into `published-models.json`): Block, Stock, and Barrel (`readyChosenEquipment`: ready
  1 of your exhausted items, condition and use limits kept), Guarded Optimism (a draw-2 delivered at your next Initiate,
  at most 1 pending: `registerFiniteEffect` event `nextOwnInitiate`), Empty Hands, Full Problems (`noEquipment` Weapon,
  bottom a Defense as its payment, a Hand Attack at +4). "Wholly Blocked" (Return Receipt's select) now means no actual
  HP loss from that Attack, not only a Defense card's Block (decision 226). 481 cards run.
  Review: the table's Momentum meter was built from the same elements the score bar's life bar is styled by
  (`.battle-hud-fighter > div`, `i`, `i em`), so it sat on the life bar as a second skewed HP bar; it is now its own
  last row (no div, i or em), with "COMBO READY" in stage gold on the dark score bar in both themes. On the phone strip
  it is a line of its own under the stats row, which clips, so status chips are no longer pushed out of sight. The
  Guarded Optimism test now delivers its draw through the real Initiate (startTurn).
  Locations wave 3 (2026-12-07, card unlocks wave 2): the scene hears five more events (`LOCATION_EVENTS`):
  `equipmentEquip` (an equip, with the Hands it found and left free), `equipmentExhaust` (an equipped item exhausted to
  pay a cost), `equipmentReadied` (an actual ready by an effect), `comboComplete` (a Learned Combo's whole payoff,
  its Attack included), `purchasePrice` (a Market purchase's price) and `consumableReturned` (a used Consumable back in
  the Supply); "consumableResolved" is the same event as `consumableResolve`. Events printed "after the action"
  (exhaust, ready, Combo) are queued and heard once the table is quiet (no question waiting, no Attack in progress), by
  the Location that was current when they happened; one whose Location has left play is dropped. A Location's Market
  discount (`modifyPurchaseCost`: N less, minimum M, of a type, named for the purchase event) is read without spending
  anything while prices are worked out (`scenePurchaseDiscounts`), and the completed paid purchase hears
  `purchasePrice` again, which spends its limit or first opportunity. New compositions: `readyEquipment` (optional,
  of a type), `moveCards` from the active fighter's Equipment to hand and the optional return of an Attack after a
  Combo (with its first opportunity), `replaceMarketCard` (discard a face-up Market card and refill its slot),
  `registerNextAttack` (a named rider on the next Attack this Yell, so the scene can tell which Attack used it),
  "inspect the top card and leave it or bottom-deck it", Focus "only on your own turn", and new `payCosts` shapes:
  exhaust an Armor ("Defense Equipment"), bottom-deck an Attack from the discard pile, discard a ready equipped
  Weapon, and "discard 1 other card to legally Equip 1 Gear" (the Gear is chosen first, then the payment, then a
  normal hand equip with replacement asked when the Hands are full). The trials stage a Location's rare cause the way
  a Combo's trial stages an exhausted item: a Location that answers `comboComplete` or `equipmentExhaust` gets a
  Learned Combo in seat 0's slot (for an exhaust, the first Combo that runs and pays one) with Momentum kept topped up,
  and one that readies an exhausted item gets one of that type exhausted in seat 0's Yell. 13 Locations: After-Hours
  Equipment Cage, Projection Training Suite, Accreditation Stamp Room, Renovation Procurement Bay, Employee Recreation
  Cabinet Room, Fastener Supply Counter, Equipment Locker Room, Canteen Tray-Return Conveyor, Interior Zen Atrium,
  Under-Desk Night Exchange, No-Parking Loading Dock, Assembly-Chair Storage Room, Vending-Machine Meditation Nook:
  539 cards run.

  Card unlocks wave 3 (2026-12-07): **Learned Combos 16 -> 44 of 59, and Bad Habit**. A Combo now chooses your own
  cards (`select` from hand, play area, discard pile or Equipment, by actual type and tag, ready, unbroken, permanent;
  several selects never take the same card, and one is offered only when the later ones stay possible), a status you
  have (decision 226), and "that many" (`snapshot`); it bottom-decks, discards, destroys, exhausts or moves what it chose,
  draws "count + 1" and gains a count of Barrier (`boundOperationReasons` in `engine/combos/combo-programs.mjs`). Its Combo
  resolvers (`ultimate.v3.*`) are written out as those pieces (`engine/combos/combo-compositions.mjs`): play a hand Attack with
  riders, exhaust Weapons (by Hands; two at once), discard an Attack and a Consumable together, a target chosen by its
  statuses (Wet Floor and able to take Laminate; Ink Blot and Scorch; Crumpled), route discarded Attacks (one reserved
  until the Hide draw, the rest bottomed), "your next Attack this Yell" as the Combo's own (no Focus, no Momentum), "your
  next played Defense before your next Hide gets +N Guard", reserve Defenses and keep 1 after the next Hide draw.
  **Windows**: besides its own Yell, a Combo is offered in its own Ascend (a legal action between purchases), right after
  its player's played Defense Blocks (a question asked before after-Block Reactions and the Reversal window; a Dodge's
  Block where printed), and in that Reversal window ("Reversal with <Combo>": the Combo's Attack is the normal Reversal,
  spends the once-a-round allowance, and earns no Momentum or Focus). Bought this Ascend is recorded by instance; a
  discount may let the bought card go on top of the deck. Breathe In, Violence Out and Hands, Feet, Repeat were programmed
  from their printed text (`redesign/combat-v3/combo-overrides.mjs`, synced into `published-models.json`). Bad Habit runs
  as the core rule that names it (`economy.badHabitFocus`; coverage records `coreRule`). The trials stage what a Combo's
  choices need (the target's statuses, an item to choose, an Attack with the printed tag, a Dodge in hand on the
  opponent's turn). 568 cards run. Review fixes: the mat now shows "Reversal with <Combo>" in the Reversal window, beside
  the hand, as a Learned Combo answer with its printed text (the hand only offers its own cards, so a player could not
  pick it before; `windowAnswers` in `app/mat/mat-view.ts`); a card choice that prints "not Ongoing" or "final use not
  reserved" now honours it (it was accepted and ignored).

  Card unlocks wave 4 (2026-12-07): **Learned Combos 44 -> 57 of 59**. The 8 unprogrammed Combos were programmed from
  their printed text (`combo-overrides.mjs`, synced into `published-models.json`) and the engine pieces the 7 blocked ones
  needed were built (`engine/combos/combo-programs.mjs`, runtime in `engine/effects/effect-program.mjs` and `SecondPrintingGame`).
  **Replays** (Per My Last Elbow, I Meant To Do That): `playPhysicalAttack` mode `replay` plays the selected card again
  from the play area as an actual card play at `recordedOriginalTarget`, now in the authoring contract and the
  guidelines: the fighter the recorded Attack targeted when it was declared this turn (recorded at declaration with its
  zone, `recordedOriginalZone`); a knocked-out or tagged-out fighter is not the same fighter, so no replay is offered.
  **A strike's Defense window** (Appeal Denied, Catch and Release Program, Clock In, Block Out): "Defend with <Combo>"
  beside the Defense cards (the mat's existing Learned Combo answer chip); `commitDefense` makes a legal Defense from hand
  that strike's Defense, with +N Guard, an on-Block effect and an after-strike effect, and "spend your legal unused
  Tempo" offers it only when Tempo would legally be spent on it. Its Block fills no Momentum (the Combo's own action).
  **Named Equipment**: a select of one card another fighter has equipped (the target's Armor protecting Mid, the
  attacker's Weapon or Gear; a target is offered only when it has one), returned to its owner's hand, ignored for its
  Armor DEF on that strike (no wear), or discarded on the first Hit (Blunt Force Seminar, Pointy End Forward, No, YOU
  Come Here, Catch and Release Program); Head, Shoulders, Knees & Regret has the defender choose and discard an Armor
  covering the strike's zone (the choice waits for them). **Reversal riders**: your own Weapons add no ATK, "+2 per free
  Hand, maximum +4" (counted as the Combo is used), Flow (a Reversal never draws from it, decision 243). **Three-Piece,
  No Biscuit**: reveal and reserve 2 Hand Attacks, the Kick's first strike uses their summed printed Power (capped at 6)
  when higher (decision 243). **Purchase Order of Pain**: swap an equipped Weapon for one bought this Ascend, ready, its
  printed Equip Focus taken back. A hand card a Combo chooses always leaves the Attack it then plays. Under Stapled, a
  Combo's Attack with a printed zone (and a replay in its recorded zone) meets the staple only in that zone. Computer
  opponents use a Defense-window Combo whenever offered. The trials stage what these need (the target's Armor, Gear or
  Weapon, a Parry or Dodge with a Kick or Punch on the opponent's turn, Hand Attacks, a Weapon bought this Ascend).
  581 cards run; 570 trials pass. Still blocked: Blitzed Expectations (programmed, but no Second Printing Attack prints
  more than one strike) and One-Two-Oh-No (a repeated strike: owner questions in the wave 4 report).

  Card unlocks wave 5 (2026-12-07): **Locations 34 -> 44 of 56** (the first half of the 22 that were blocked, in the
  COVERAGE.md unlock order). New generic pieces (`engine/effects/location-compositions.mjs`, `engine/effects/effect-program.mjs`,
  `SecondPrintingGame`): **location-scoped Piercing** ("ignores up to 2 matching Armor DEF for its first strike" is
  Piercing held in the event Attack's scene record, like a Location's first-strike Power); **Flow at play**
  (`attackHasFlowAtPlay` / `attackHadFlowAtPlay`: the printed Flow keyword or Flow given to the next Attack before its
  declaration, never the Location's own, decision 237; a Reversal never has Flow); **scene counters** (`setSceneState`
  takes a count, `spendSceneCounter` is a payment) and a payment window after a Hit; `firstActualHitOfThisAttack`,
  `eventTargetStillConscious`, `defenderHasStatusAtResult`, `actualJunkDestroyed`; **inspect 2, keep up to 1 on top**
  (the rest to the bottom, not a draw) and an optional draw-then-discard; **a played Defense offered back to its deck
  top** once the strike is over (`replaceDefenseDiscard`: the engine discards a played Defense as it is played, so the
  offer moves it from the discard pile; a Defense that has moved since, or stays in play, is not offered; only an actual
  top-deck counts toward the exit); **a secret zone per player** (`playerSceneZone`, asked in seat order from the
  active player and revealed together once the last player has chosen, with a log line; `attackZoneEqualsBinding`) and
  **zones collected toward an exit** (`collectSceneZone`); **a Market purchase paid partly with a discarded card**
  (`costedPurchaseDiscount`: the purchase asks how it is paid before anything moves, "Discard <Attack>: pay N Focus"
  with the card shown, or "Pay M Focus" when affordable; the Market shows the lowest price; only a purchase that used it
  spends the once-per-Ascend limit); **a two-Hand Weapon exhausted and an Attack set aside until after this Hide's hand
  draw** as one payment; **a payment at an Attack's declaration** (the attacker answers before the defender's windows):
  -2 first-strike Power to ignore all matching Armor DEF on that strike, with the DEF ignored counted for the exit; **a
  Consumable use heard before it is committed** (`consumableUseCommit`: the use waits for the question and then
  resolves; "after that Consumable resolves" runs once it has, and a cancelled use gives nothing) and a heal of one
  conscious fighter you control, active or benched. A choice that waits twice now keeps the event's cards (Attack,
  Defense, bought or used card) by instance (the second question lost them). Locations that run: Service Alley Behind
  Payroll, Indoor Sandbox Wellness Room, Wellness Produce Counter, Corporate Conference Room, Uniform Laundry Room,
  Municipal Budget Hearing Mat, Rain-Slick Service Corridor, Armor Inspection Turntable, Bulk Records Pallet Bay, Archive
  Basement. The trials give a Location that reads "a Flow Attack" Flow on seat 0's next Attack once in each of its
  Yells. Policy Reference Library stays blocked: its Ongoing consults "the Combo Deck's top 2 cards" before "the normal
  Combo attempt", and decision 226 replaced the Combo Deck with the Belt draft (owner question in the wave 5 report).
  591 cards run; 580 trials pass (none never played). Tests: tests/engine/locations-unlocks.test.mjs. First
  Printing unchanged: Quick Duel fingerprint faa460963bf8e556baf2bbbc.

  Card unlocks wave 6 (2026-12-07): **591 -> 602 run; Learned Combos 58 of 59, Locations 54 of 56.** **One-Two-Oh-No**
  (the lead's delegated ruling, card round 5; not yet a numbered decision): a bounded repeat, one Attack-card play with two strikes at the same fighter in the same zone
  (`repeatStrike` rider, `printedStrikeFacts`: every Second Printing Attack prints one strike). Each strike is defended
  normally; the Punch's On Hit text happens on each strike that Hits; its after-resolve text, and any Reversal window a
  Block opened, wait for the last strike (the core asks `anotherStrikeFollows`, and a held Block opens its window after
  strike 2); the repeat is no card play (no Paper Cut, printed Focus, attacker XP, play text or Flow draw); a
  first-strike benefit never repeats (riders read `strikeOrdinals`); it stops once its fighter is K.O.'d or replaced.
  **Locations:** After-Hours Disciplinary Pit (first-strike Blocked, an over-equipped surviving player target loses 1 HP
  with no K.O. credit), Live-Demo Boardroom (a revealed hand Attack marked as a bet on reveal, settled once when that
  card's combat fully resolves), Heritage Training Office (a scene mark: the fighter's next played Defense +1 Guard, gone
  at the next Initiate or with the scene), Certification Franchise Office (the first Kata each Yell may skip its effect
  for +1 bonus Focus; the play waits for the answer; no Second Printing Kata prints a cost apart from its play), Visitor
  Parking Validation Booth (printed Focus traded for Flow, asked at the declaration; core Flow draws counted, a new
  `flowDrawn` seam), Skylight Pitch Terrace (a new `attackTempoSpent` seam: Tempo gives +2 to the marked first High
  Attack; a Blocked first strike costs the attacker 1 HP), Spiral Records Ramp (the first Spin Attack each Yell may use any
  zone, offered with the zone choice; +1 when it differs from the preceding Attack against that fighter this Yell),
  Office Cubicle Maze (only the highest-DEF matching Armor contributes to the first Attack's first strike; equals: the
  first equipped, since a strike cannot wait for the defender's pick), First-Aid Certification Classroom (reveal one
  High-only and one Low-only Defense for Barrier; distinct played Defenses that Block counted), Compliance Recording
  Studio ("a learned Combo finishing Attack" is the Attack a Learned Combo plays, as Employee Recreation Cabinet Room
  reads "completing a learned Combo"; the draw-and-discard is offered once the Attack and the Combo's payoff are over).
  Mail-Canal Sorting Dock's engine pieces run (the struck player's controller discards or returns a Gear) but it is not
  dealt: no Second Printing Attack prints Push (a new generic check, `unreachableTagReasons`). Blocked, for the owner:
  Blitzed Expectations (no Attack prints more than one strike: the one-card copy pass), Policy Reference Library (the
  retired Combo Deck), Mail-Canal Sorting Dock (no Push Attack). Tests: tests/engine/repeat-strikes.test.mjs. First
  Printing unchanged: Quick Duel fingerprint faa460963bf8e556baf2bbbc.

  Review of wave 6: a Location's Defense mark belongs to its fighter (another fighter's Defense neither takes nor clears
  it); Office Cubicle Maze counts the matching Armor even when the strike ignores all Armor (its exit reads that count);
  a bounded repeat that stops before its next strike still records a wholly Blocked Attack and its first strike's HP
  loss; the mat log names a Location's Defense mark and an Attack's printed Focus traded for Flow. Checked against the printed text:
  a Dodge that Blocks counts for Appeal Denied and Catch and Release Program (test added). The wave had cited One-Two-Oh-No's
  ruling as "decision 244", a number main has since given the tablet mat layout; it is the lead's delegated ruling for card
  round 5, to be recorded with the round's decision.

  Combo offers calm down (2026-12-11; the owner: "2-3 breakthroughs EVERY round for the same combos, and like 3 on level
  up alone"). **Why it happened:** a Breakthrough was offered every time a player performed the pattern of any Combo
  nobody knew (only capped at one a turn), and most turns perform some pattern; drafts drew from the whole supply, so a
  Combo declined, passed over or forgotten came back on the next sheet; and a promotion asked up to three questions in
  the same turn: the draft, then "which do you forget" when the player already knew two, then any Breakthrough the turn
  had noted. **The fix, as data** (`learned-combos.json`, `engine/combos/learned-combos.mjs`): `breakthrough.offer: "quiet"`
  (a standing offer: a brass "Breakthrough!" chip beside the hand on both mats, opened when the player likes, for
  `standsForTurns: 2` of their turns, then it lapses), `breakthrough.perMatch: 1`, `breakthrough.chance: 0.06` (rolled
  once per player per turn from the match seed, `seededRoll`, so no dice move and the same match always discovers the
  same), `repeatOffers: false` (a Combo offered to a player, on a sheet or as a Breakthrough, is never offered to them
  again that match: taken, declined, passed over or lapsed), and `draft.forget: "same-sheet"` (a full player picks the
  Combo to learn and the one it replaces on the one draft sheet). Generic engine rules: no Breakthrough while a Combo
  sheet is open or queued for the player, in the turn they were promoted, or while one already stands; a Breakthrough
  still standing when its player is promoted moves onto that promotion's one sheet (the `combo-draft` event names it in
  `carried`). The mat shows a promotion's draft as one sheet with the cards to learn and, when full, the cards to forget
  (`app/mat/combo-offer-sheet.tsx`); the Ascend desk waits behind it instead of reopening over it. Settings ("Learned
  Combos: Breakthrough offers") lets a player opt in to "Open at once". Table option `learnedCombos: "v1"` (table
  revision 5) keeps the first rules (`earlierTables.v1`) for Second Printing saves made at revision 4; they replay
  exactly as before. **Measured** with 60 seeded Master-vs-Master matches (seeds 1-60, same fighters each run;
  `ignores` = seat 0 declines every question it can and never opens a chip):

  | Per match (2 players) | Before | After | Before, ignores | After, ignores |
  | --- | --- | --- | --- | --- |
  | Breakthroughs (per player) | 9.92 (4.96) | 0.85 (0.42) | 10.23 (5.12) | 0.80 (0.40) |
  | Matches with a Breakthrough | 60 of 60 | 39 of 60 | 60 of 60 | 39 of 60 |
  | Breakthroughs per player per round | 0.88, up to 2 | 0.07, at most 1 | 0.88, up to 2 | 0.07, at most 1 |
  | Promotions / draft sheets | 5.18 / 5.18 | 5.13 / 5.13 | 5.33 / 5.33 | 4.98 / 4.98 |
  | Blocking Combo questions | 26.17 | 5.13 (drafts only) | 21.50 | 4.98 |
  | Questions in a promotion turn (mean, most) | 3.52, 4 | 1.00, 1 | 2.77, 4 | 1.00, 1 |
  | Same Combo offered to a player again | 114 | 0 | 113 | 0 |
  | A declined Combo offered again | 0 | 0 | 35 | 0 |

  Before, 310 of 311 promotion turns asked more than one question (311 drafts, 496 "which do you forget", 289
  Breakthroughs). After, every promotion asks one question; in 19 of 308 the player had already been shown a
  Breakthrough chip earlier that turn (before the Ascend), and the promotion's sheet carries it instead of leaving a
  second offer beside it. So a player now sees about one Breakthrough every two or three matches (0.42 a match) and one
  sheet per promotion. Tests: tests/engine/combo-learning.test.mjs, tests/mat/engine-session.test.mjs.

Honest scale: 778 distinct engine pieces block the rest, and 612 of them are used by a single card, so the unlock
order finishes about 1.5 cards per piece. Most of the remaining work is card-specific behaviour the published models
describe exactly; it lands in waves, each proven by the trials.

## The effect audit

The trials also record every printed operation the interpreter carries out (`executedOps`, keyed by card and printed
content). TRIALS.md lists, per card, the operations that never happened in any match. Read each one: most are
circumstances (a status the target never had, an option the trial bot never picks), but the first audit (2026-12-05)
found five real bugs, now fixed: "your first Attack this Yell" was never true (no context provided it), a status not
held before paying was read from after paying, an attacker's weapon never offered "after your Attack is Blocked" (the
equipment filter lacked the fighter's side of the strike), a second copy's queued "Use it?" could break a shared
once-a-round limit, and Overtime Espresso's "then" never ran (wave 18).

## One wave

1. Pick pieces from the unlock order (`COVERAGE.md`), or a family (for example every Kata piece), and read the exact
   programs that use them (`content/editions/second-printing/effects.json`).
2. Teach `inspectProgram` (`engine/effects/effect-program.mjs`) to accept **only the exact variants** those cards print. Every
   other variant keeps blocking under a more specific reason. Nothing is guessed: one unsupported clause blocks the
   whole card.
3. Execute it in `step` (interpreter) through a host method on `SecondPrintingGame`
   (`engine/game.mjs`). The interpreter never reads a card's name or ID and never touches state
   itself; the host owns state; randomness only from the game's seeded RNG.
4. `node scripts/build/build-cards.mjs` (coverage and the runtime pack the browser plays),
   `npm run cards:trial` (every wired card in matches), `npm test`, `npm run build`.
5. Add a focused test for each new piece (`tests/engine/game.test.mjs`, "Phase 4 wave N").

## Known simplifications (to revisit)

- "Put the rest back in any order" keeps the order the cards were seen in; the player chooses which cards and where,
  not their order within a pile.
- Before damage, a strike cannot wait for an answer: a choice there takes its first legal option and logs
  `program-auto-choice` (Phase 3 limit). A pick that puts cards into your hand takes as many as allowed instead
  (In-Tray Crescent takes its Kata).

## Starters

Second Printing matches keep the canonical starter deck, so a redesigned starter that runs (Low Guard, Cover Up) is
not dealt yet. Its pieces are proved through test copies dealt as Market cards (`tests/engine/game.test.mjs`,
wave 4). Switching to the redesigned starters is a separate decision.

## Not in the waves yet

- **Locations**: 54 of 56 run (Locations rounds 1 to 3, then card unlocks waves 5 and 6). Policy Reference Library waits
  on an owner ruling (it prints the retired Combo Deck); Mail-Canal Sorting Dock runs in the engine but is not dealt until
  an Attack of the edition prints Push.
- **Learned Combos**: 58 of 59 run, learned in real matches at Belt promotions (one sheet each) and by a quiet Breakthrough
  (at most one a match) and paid for with Momentum. Blocked: Blitzed Expectations (no Attack prints a bounded multi-strike; the one-card copy pass).
- **Boss cards** and **Fighters** (fighters keep their existing abilities by design).
