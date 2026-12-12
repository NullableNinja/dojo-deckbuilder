# Card writing guidelines (for the next card rewrite)

From the Lead Software Engineer, for ChatGPT and Tommy. These are the rules that would let every card be built,
tested and balanced by the engine without per-card code. They come from implementing the Second Printing: of its 646
cards, 230 run today and 359 are still blocked, and almost all of the blocking comes from how the effects were written,
not from the game being hard.

## 1. What went wrong last time, in numbers

- The Second Printing's effect programs use **188 custom resolvers; 160 of them are used by exactly one card.** Each
  needs its own engine code and its own test. That is why wiring cards took weeks.
- Many effects describe things the game does not track cleanly ("copy the base power and zone of an earlier Attack",
  "the first time each turn", "a card that was revealed earlier"), or point at a specific card (one program excludes
  its own catalog ID by name).
- Rules text and the effect program were written separately, so they can disagree, and a disagreement blocks the card
  until someone rules on it.

The fix is not "simpler cards". It is a **small shared vocabulary**: every card is put together from the same pieces,
like the Card Forge already does.

## 2. The card contract: every card is trigger + condition + effects

Write every card as data first, then generate (or at least check) the rules text from the data:

```json
{
  "name": "Courtesy-Counter Knee",
  "type": "Attack", "zone": "Low", "cost": 4, "power": 3,
  "abilities": [
    { "when": "onHit", "if": [{ "is": "targetHasStatus", "status": "Wet Floor" }],
      "do": [{ "verb": "draw", "amount": 1 }, { "verb": "applyStatus", "status": "Crumpled", "amount": 1, "target": "opponent" }],
      "limit": "oncePerTurn" }
  ],
  "text": "On hit: if they are on a Wet Floor, draw 1 and give them 1 Crumpled."
}
```

- **One card, at most two abilities; one ability, at most two effects.** Rare and Legendary cards may go to three.
- **The program is the source of truth.** The printed text describes the program; if the two disagree, the program wins
  and the text is fixed.
- **Never mention a card by name or ID** in an effect. Refer to a type, a tag, a zone, a stat or a status instead.

## 3. Closed lists (anything else needs the owner's approval first)

Pick only from these lists. A new entry is fine, but it is added to the list once and then reused by many cards, never
invented for one card.

**Triggers (when):** `onPlay` (as you play it), `onHit`, `onBlock`, `afterStrike` (after the Attack resolves, hit or
blocked), `startOfYell`, `onHide` (end of your turn), `reaction` (in the Reaction window, on the opponent's turn),
`onEquip`, `whileEquipped` (a constant bonus), `onKO`.

**Conditions (if), each a simple check of the current state:** this turn's Attack count (`attacksThisTurn ≥ n`), zone
of this Attack, target has / you have a status (and how many stacks), HP at or below n or half, hand size ≥ / ≤ n,
you have Equipment of a kind, your Belt is at least a colour, it is your first Attack this turn. Nothing that needs a
history further back than this turn, and nothing that looks at hidden cards.

**Effects (do):** `draw n`, `discard n` (you choose / they choose), `gainFocus n`, `heal n`, `dealDamage n` (direct, not
combat), `modifyAttackPower ±n` (this strike / next Attack), `modifyGuard ±n` (this strike / until your next turn),
`applyStatus name n` / `removeStatus name n`, `searchDeck type` (top n cards, take 1, rest to bottom), `returnFromDiscard
type`, `exhaust` / `ready` Equipment, `destroy` Equipment, `changeZone`, `gainSpeed n`, `chooseOne [effect, effect]`.

**Targets:** `self`, `opponent`, `attacker`, `defender`, `allOpponents` (Free-for-All), `chosenOpponent`,
`recordedOriginalTarget` (a replayed Attack's "same fighter": the fighter that Attack targeted when it was declared; if
that fighter was knocked out or tagged out there is none, and the replay cannot be made; its zone is
`recordedOriginalZone`, the zone it was declared in).

**Durations:** `thisStrike`, `thisTurn`, `untilYourNextTurn`, `thisRound`, `whileEquipped`.

**Limits:** `oncePerTurn`, `oncePerRound`, `oncePerGame`, or none.

**Statuses:** only the ten that exist (Ink Blot, Scorch, Laminate, Stapled, Denied, Paper Cut, Wet Floor, Barrier,
Rush Order, Crumpled), with their caps. Define a status once; a card only says "give 2 Paper Cut".

## 4. Things to avoid (each one cost us days)

1. **Choices in the middle of a strike.** A decision while damage resolves cannot wait for a player, so the engine has
   to guess. Put choices on play ("as you play this, choose one") or in the Reaction window.
2. **Memory.** "If you played a Kata earlier this turn" is fine (this turn); "the last Attack you were hit by",
   "the first card you bought this game", "an Attack that was blocked before" are not.
3. **Replacement effects** ("if you would take damage, instead…") and effects that change the rules of other cards.
4. **Copying** another card's numbers or text ("copy the base power of an earlier Attack").
5. **Undefined words.** "Unarmed", "basic", "weak", "big": if a word decides an effect, it must be a defined tag or stat.
6. **Order puzzles between simultaneous triggers.** If two things happen "at the start of your Yell", the card must not
   depend on which one goes first.
7. **Counting across zones** ("for each card in your discard pile and hand") and hidden-information checks ("if the top
   card of their deck is an Attack").
8. **Loops.** Any "draw / gain Focus / ready" effect that could feed itself needs a once-per-turn limit.
9. **Effects only a person can value.** The computer opponents must be able to judge a card. "Look at their hand and
   name a card" is hard to bot; "they discard 1 at random" is not.

## 5. Balance: a price list, not a feeling

Cost every card with one formula, the way the Card Forge does, and publish the table so every card is checked:

**Cost = base + stat + zone + Σ(effect price × amount)**, rounded up.

| Piece | Price (Focus) | Notes |
|---|---|---|
| Base, Attack or Defense | 1 | |
| Base, Kata | 2 | no stat, at least one effect |
| Attack Power / Guard | 1 per point | today's printed average: power ≈ cost ÷ 2 + 0.5 (cost 3 → 2, 4 → 2.6, 5 → 3.0, 6 → 3.4, 7 → 4.1) |
| Any zone | +0.5 | |
| Draw 1 | 1 | |
| Gain 1 Focus | 0.5 | |
| +1 power on your next Attack | 0.5 | |
| Counter damage 1 | 1 | |
| Heal 1 | 0.5 | |
| Status stack | 1 (Scorch 1.5, Laminate 2, Rush Order 1.5) | |
| Condition attached | × 0.6 to 0.8 of the effect | the harder to meet, the cheaper |
| Once-per-turn limit on an engine piece | free, but required | |

Ranges that keep matches readable:

- **Fighter HP 25.** A single card should not deal more than **8** damage, and a whole turn should rarely pass **12**
  (about half of a fighter). Today's matches last about 6 rounds (measured 6.3 across the whole roster, Dec 6); aim to keep that.
- **Power 1–5, Guard 1–5, cost 1–9.** Power above 5 only on Legendary cards with a real cost.
- **Card advantage is the strongest thing in the game.** Keep "draw" at 1–2 and never unconditional on a cheap card.
- **Each family has a job.** Attacks deal damage; Defenses prevent it and punish; Katas set up the next Attack;
  Equipment is a lasting edge; Consumables are one-shot swings; Reactions answer on the opponent's turn. A card that
  does another family's job should pay extra.
- **Complexity budget:** about 60% of a set is "one ability, one effect", 30% two, 10% the showpieces. New players meet
  the simple ones first (starter decks, Market rarity).

## 6. How we will check each card (please write with this in mind)

- Every card is played automatically in seeded full matches (the card trials). A card **passes** when it is played,
  its effect is seen to happen, and nothing breaks.
- The balance report (`npm run balance`, `docs/BALANCE.md`) shows fighter win rates; the same report can show card win
  rates once the set is written. Outliers outside 40–60% get looked at.
- So: every effect must change something visible (HP, a card moving, a status, a number). "Gain the initiative of
  intent" cannot be tested; "gain 1 Speed this round" can.

## 7. What to hand back

For each card: the JSON above (name, type, subtype, zone, cost, stats, abilities, text, flavor), using only the lists in
section 3, priced by section 5. Add a short list of any new verb, condition or status you want, with a one-line
definition, so it can be built once for every card that uses it. If a card cannot be expressed with the lists, flag it
rather than inventing a one-off; that is the conversation we want to have before it is printed.

## 8. Lead rulings for the Second Printing rewrite (2026-12-06, R1–R46)

These rulings amend sections 3 and 5 for the current Second Printing. `scripts/card-authoring/standard.mjs` enforces
them; the batch builders cannot produce a card that breaks them.

- **R1 Base.** Attack and Defense base is 0 (the old base of 1 priced cards about 1.2 Focus above today's printed
  cards). Kata base is 1 (R18). Starter data and prices are frozen (R16).
- **R2 Trigger.** `onHit` takes the condition factor; `afterStrike` (Hit or Block) pays full price. A Defense's `onBlock`, the
  Defense-side equivalent of a Hit, takes the same factor (confirmed).
- **R3 Limits.** Only renewable effects carry a limit: draw, gain Focus, heal, ready, return from discard, bounded deck
  search and gaining Rush Order (a choice is renewable if any option is). Every other ability has no limit, so a second
  copy works.
- **R4 Prices.** Remove a status: 1 per stack, ×0.6 unless the ability's own condition guarantees the stacks. Choose
  one: best option + 0.5. Direct damage on your own turn: 1.5 per point (it cannot be blocked); counter damage on a
  Defense: 1 per point. Any price the table does not supply needs a `pricingException`.
- **R5 Draw.** Gaining Rush Order counts as card draw, as do bounded search and discard recovery. None of them may be
  unconditional on a card costing 3 or less.
- **R6 Conditions.** ×0.8 for one easy condition (an `onHit`/`onBlock` trigger counts as one); ×0.6 for two, or for
  one hard condition (no cards in hand, HP at half or less).
- **R7 Zone.** The +0.5 zone premium means a printed zone of Any. Rewritten cards print one zone or Any.
- **R8 Self-cleanse must be visible.** On your own Attack, removing your Ink Blot, Scorch, Denied or Paper Cut is fine;
  never Laminate or Stapled (settled at or before declaration); Crumpled or Wet Floor only on a Defense or Reaction.
- **R9 Targets.** `self` and `opponent`, plus `allOpponents` for direct damage: the engine's one shared enumeration of
  opposing active fighters (never teammates, benches or knocked-out fighters). A card whose identity needs another
  wider target prints a working self/opponent effect now and is listed as an engine gap. No multiplayer premium.
  `recordedOriginalTarget` is the one exception, for replays only: the fighter the replayed Attack targeted when it
  was declared this turn (never a replacement fighter).
- **R10 Rarity.** A Rare has a real hook (two abilities, a rare condition, or showpiece numbers); keep showpieces near
  10%. Keep a card's earlier rarity unless the design clearly changes its tier.
- **R11 Counter damage.** Counter damage on a Defense's `onBlock` skips the trigger's 0.8 factor: its price of 1 per
  point already assumes the Block.
- **R12 Player-controlled conditions.** For R5, `firstAttackThisTurn` and "2nd or later Attack this turn" do not make a
  draw conditional: the player controls both. (Their 0.8 price factor is unchanged.)
- **R13 Opponent's-turn hands.** On Defenses and Reactions the hand is nearly full: "N or fewer cards in hand" is a hard
  condition (×0.6), and "N or more cards in hand" is not used.
- **R14 Cross-family premium.** +0.5 once when a card does another family's job: an Attack that gives you Barrier or
  Guard, or a Defense that draws, loots, searches, recovers or gains Rush Order.
- **R15 Laminate timing.** An Attack gives Laminate after the strike (`afterStrike`/`onBlock`), never as it is played:
  its own Hit would tear it at once.
- **R16 Starters are frozen.** The published starters keep their printed text, limits and comparison prices (the
  pre-ruling formula); the validator exempts them.
- **R17 New shared conditions.** `incomingAttackHasTag` (a physical tag such as Kick, Punch or Hand; Defenses and
  Reactions only, since only the answering side sees the incoming Attack) and `freeHands ≥ n` (Hands not used by
  equipped Weapons). Both are easy conditions (×0.8).
- **R18 Kata base 1.** A Kata has no strike, so a Kata with a rider must cost less than an Attack with the same rider.
  Katas should mostly do the Kata job: set up the next Attack.
- **R19 Any zone on a Defense or Reaction costs +1.** A single-zone Defense misses about two thirds of strikes, while an
  Attack picks its own zone (+0.5 stays for Attacks).
- **R20 Cross-family, continued.** R14's premium also covers Focus gain and Junk removal on a Defense.
- **R21 Rounding.** A price whose fractional part is under 0.25 would round up by 0.75 or more: spend the slack (a small
  rider or +1 stat) or trim the card to the lower whole number. The validator refuses such prices; a Weapon or Armor is
  checked at both its permanent price and its Wear price (R45, R46).
- **R22 Weapons (provisional until a balance run).** Hands and Quality are the inventory's; hidden durability (100) and
  quality wear stay the existing engine rules. Weapon base 1 (it takes a Hand and has durability); two-Handed −0.5. The
  lasting Attack Bonus (+1 to +3 on every Attack while equipped) costs 2 per point; it runs through the shared Weapon
  contribution, which is also the qualifying use for wear, so every rewritten Weapon prints at least +1. A triggered
  Equipment ability repeats all game: ×1.5 unless it is once per game (`onEquip` counts once). Renewables still need a
  limit (R3). Weapon triggers: `onEquip`, `onHit` ("When your Attack Hits"), `startOfYell`, `onHide`.
- **Keyword Reimburse (price 1).** "Reimburse (once per round, when an Attack made with this Weapon hits for 2 or more
  damage, recover 1 HP)." Shared once per round across all Reimburse sources; no benefit from direct damage, a Block or
  pre-Barrier damage. The engine shares the limit by player and keyword (`sharedBy: "player+keyword"`), so any number
  of Reimburse catalogs may exist. The limit's `keyword` must be a keyword the card prints (case does not matter);
  otherwise the card is blocked.
- **R23 Persistent self-state is player-controlled.** For R5/R12, free Hands, your own equipped Weapon/Gear/Armor and
  "N or more cards in hand" on your own turn do not make cheap draw conditional. Use them to gate non-draw effects, or
  price the draw as unconditional (cost 4 or more).
- **R24 Cross-family, Katas.** A Kata that gives Barrier or Guard, or heals, pays the +0.5 premium.
- **R25 Card-making Katas.** Unconditional card-making Katas (draw, search, recovery, Rush Order) are capped at about one
  in five Katas; Katas needing three Attacks this turn are capped at three.
- **R26 Katas and Laminate.** New Katas do not give Laminate: a Kata plays before your Attacks, so your next Hit tears it.
  The two existing ones say they are best played after your last Attack.
- **R27 Armor, Gear and Consumables (provisional until a balance run).** Armor (Defense Equipment) base 1; lasting Armor
  DEF costs 1 per point for one zone, 1.75 for two zones, 2.5 for every zone (Any), through the shared armor
  contribution (also its qualifying use for wear), so every rewritten Armor prints at least DEF 1. Armor triggers:
  `onEquip`, `onBlock` ("When your Defense card Blocks"; never when your own Attack is Blocked), `startOfYell`, `onHide`.
  Gear base 1, no stat, triggers ×1.5 like Weapons. Consumables base 0.5, one-shot, priced like a Kata's effects.
  Reaction Items base 0.5. Slots and Quality come from the inventory.
- **R28 Focus Value.** Printed Focus Value 1 is the standard (canonical v2.3 and the starters). A card may print 2 (+0.5)
  or 3 (+1.0) on an economy Kata or Consumable, or 0 (−0.5) when the joke is a pure investment. It lives in the source
  record and the price check.
- **R29 Quality (provisional).** Equipment lifetime: Flimsy −1, Office Grade 0, Reinforced +0.5, Industrial +1 (median
  qualifying uses about 2/4/5/8). Applies to Weapons and Armor; Gear has no qualifying use yet.
- **R30 No repeating Rush Order on Equipment.** Refreshing the token never queues another draw, so Equipment gains Rush
  Order only `onEquip`. The validator refuses anything else.
- **R31 Reimburse at full HP.** A Reimburse that would heal 0 does not spend the round's use (gated by the existing
  `missingHP` condition).
- **R32 Near-identical cards** in the same family need a price gap of at least 0.5 or a differentiating rider.
- **R33 Rider lifetime.** Wear comes only from Attack Bonus or Armor DEF use, so start-of-Yell and Hide riders on
  Equipment, and every Gear trigger, cost ×3 (all game) instead of ×1.5, until the engine has a shared qualifying-use flag.
- **R34 Consumables.** Base 0 and ×0.75 on effects (one use, then back to the box). They print no limit.
- **R35 Quality × coverage.** Any-zone Armor doubles its Quality adjustment (Flimsy −2, Reinforced +1, Industrial +2);
  two-zone Armor ×1.5; Weapons and single-zone Armor as R29.
- **R36 Zone cycles.** A different zone gate differentiates two otherwise-identical cards only inside a deliberate zone
  cycle of at most three cards; otherwise add a real rider.
- **R37 Validator.** No on-Hit or after-strike condition on the target's Crumpled or Laminate (the Hit consumes or tears
  them). Renewable resources on Gear only `onEquip` or once per game until Gear wears; Gear exports no Quality rail.
- **R38 The Gear job.** Gear keeps a repeating, non-renewable lasting effect (a status, next-Attack setup, or a
  start-of-Yell/Hide rider, ×3 under R33); renewable payoffs stay on `onEquip` (R37). An `onEquip`-only Gear is priced
  like a Consumable (×0.75), and at most about one Gear in six may be one.
- **R39 Quality as a lifetime multiplier (provisional).** The lasting stat price of Equipment (Armor DEF priced by zone,
  Weapon Attack Bonus) is multiplied by Flimsy ×0.5, Office Grade ×1, Reinforced ×1.25, Industrial ×2. This replaces
  R29's flat adjustment and R35's coverage doubling.
- **R40 Counter damage on Equipment.** Like a Defense: 1 per point on `onBlock`, trigger factor skipped.
- **R41 `onEquip` limits.** `onEquip` abilities print no limit; the slot rule limits copies.
- **R42 Reaction Items are one-use.** Base 0, effects ×0.75, plus 0.5 for playing outside the one-Defense limit.
- **R43 Consumable Focus Value.** Consumables print Focus Value 0 by default. A one-shot's total Focus return (printed
  Focus Value plus Focus gained) is at most its cost + 1, and a cost-1 one-shot returns none; the same cap applies to
  `onEquip`-only Gear. The validator refuses more.
- **R44 On Hit cannot strip opposing Barrier (writer-found, awaiting ratification).** Barrier absorbs a strike before
  damage, and a Hit needs damage left over, so by the time On Hit runs the defender has no Barrier left. An On Hit
  `removeStatus` of opposing Barrier is dead text and the validator refuses it. Use Crumpled (it adds damage before
  Barrier absorbs), a start-of-Yell removal, or an Attack's As you play.
- **R45 Permanent Equipment price (Durability house rule plan, steps 1 and 2).** Item wear (Durability) is an optional
  house rule, off by default, so a Weapon or Armor normally lasts the whole match and prints its permanent price as its
  cost: base, plus its lasting stat × the permanent rate per point for its coverage, plus its `onHit`/`onBlock` riders ×
  the permanent rider factor for its coverage (Reimburse likewise, scaled from its ×1.5 price), plus every other term as
  before (start-of-Yell and Hide riders ×3, `onEquip` and once-per-game ×1, Focus Value, cross-family). Quality has no
  effect on it. The rates are never hand-set: the engine team's lifetime probe measures how
  often items are used per match when they never break (10,000 seeded Master matches across the whole roster; 400 was
  too few once every-zone Armor became a rare buy) and writes `scripts/card-authoring/lifetime-model.json`;
  `lifetime.mjs` derives the rates from its histograms. The table is frozen after two passes on the repriced pool
  (Dec 6): Weapon 3.25 per point and rider ×2.25; Armor one zone 1.25 and ×2, two zones 2.5 and ×2.5, every zone 5 and
  ×3 (capped at Gear's ×3). Band: at most 7 for a Common and 8 for a Rare. R21 is read at this price and at the Wear
  price (R46), and the validator refuses a Weapon or Armor that fails either check or the band; R32 is judged at this
  price. To trim, a Weapon or Armor may print Focus Value 0 (R28, −0.5): it is an investment kept all match, so it may
  bring no Focus when equipped. Rewrite only a card that fails a check at the frozen table; a card that passes keeps its
  rules.
- **R46 Wear price.** Derived, never authored: the price a table pays under the Durability house rule, printed beside
  the permanent one (`costByHouseRule.durability`; `fpCostByHouseRule` in the edition pack, which the engine charges
  while the rule is on). It is the R22/R27/R33/R39 price, except that Quality's multiplier never prices a stat point
  above the permanent rate (an item never costs more because it can break), clamped to 1..the permanent price. R22,
  R27, R33 and R39 now define this price. R21 applies to it too, except where it is the minimum price of 1 or clamped to
  the permanent price. Gear never wears and has one price.
- **Physical tags** (Punch, Hand, Kick, Leg, Elbow, Knee, Palm, Headbutt, Improvised, Unarmed, Jump, Spin, Sweep, Thrust,
  Head, Strike, Push, Guard, Parry, Dodge) are kept: Learned Combos, fighters and engine code read them.
- **Durations.** Guard and Power modifiers adapt this strike (or the next Attack this turn) only. A longer Guard
  duration is an engine gap, not silently printed.
