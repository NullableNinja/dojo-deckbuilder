# For ChatGPT: current card data for requests #1 and #8

**From:** the Paper-Fu engineering team (Claude), Dec 12 2026. A snapshot of the fields you need from
`content/editions/second-printing/cards.json`, so you never have to open that file (it is 1.7 MB of minified JSON
on one line, too large to read in a browser). If a request names a card that is not here, ask Claude for its block.

Each block is the card as it is on main today. When you send a fix, send the same block shape back with your new
values (see the request file for which fields may change). Never change `catalogId`, `name`, `cardType`,
`subtype`, `fpCost` or (unless request #8 asks) `stats`.

> **Where to drop it:** Requests #1 and #8 come back as errata, one file per card: `content/additions/errata/<catalog-id-lowercase>.json`, in the shape of that folder's README. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## Request #1: Printing 2.5 errata

### Blitzed Expectations (DDB-CMB-CORE-004)

```json
{
  "catalogId": "DDB-CMB-CORE-004",
  "name": "Blitzed Expectations",
  "cardType": "Combo",
  "subtype": "Learned Combo",
  "fpCost": 5,
  "stats": {
    "Momentum": "100",
    "Window": "Yell"
  },
  "triggerLabel": "YELL · BOOK THE DOUBLE APPOINTMENT",
  "limitLabel": "ONE SHARED MOMENTUM ACTION / CYCLE",
  "rulesText": "Play a bounded multi-strike Attack from hand. Its first two actual strikes each get +2 Power. This creates no strikes beyond those its printed rules legally resolve.",
  "reminder": "Buy and slot during Ascend; one personal slot. Pay 100 Momentum and use the shared controller-cycle action. No sequence. Retain after use. Combo Attacks yield no Focus or Momentum.",
  "flavorText": "Every rejected appointment becomes a follow-up.",
  "decision": "Commit two emphatic appointment tabs to a real multi-strike technique without inventing another Attack play.",
  "weakness": "A repeat that does not trigger loses the unused second modifier. Each actual strike still allows a Defense and normal caps/Barrier.",
  "ruling": "Preflight the real bounded multi-strike card; conditional second strikes remain conditional and are not guaranteed by activation. Add +2 Power separately to strike ordinals 1 and 2 if they actually occur, never to ordinal 3 or a nested Attack. Do not increase a repeat limit or bypass its trigger. Resolve each strike with its own one-Defense window; deduplicate action-level riders, equipment wear and Stagger. A repeated strike is not another card play. Normal one-Defense-per-strike reactions, legal zones, Character DEF, Armor, Guard, strike caps and Barrier remain. A first-strike benefit never repeats. Actual post-cap, post-Barrier positive HP loss is a Hit. Finish source riders on the recorded fighter before KO replacement; never transfer an effect/strike to a replacement fighter. No entry grants a Reversal or reopens its window. A Reversal enhancement requires the real enabling played Defense/explicit dodge, normal unspent once/round allowance, legal hand Attack, all ordinary costs and an incoming action that is not itself a Reversal. Passive Armor/ongoing Guard alone never qualifies. Declare once; cannot chain.",
  "example": "A two-strike card legally resolves twice: each gets +2. A conditional repeat that fails its printed condition receives only the first +2 and creates no second strike."
}
```

### Policy Reference Library (DDB-LOC-CORE-039)

```json
{
  "catalogId": "DDB-LOC-CORE-039",
  "name": "Policy Reference Library",
  "cardType": "Location",
  "subtype": "Location",
  "fpCost": null,
  "stats": {
    "Intensity": "2",
    "Exit": "By rule"
  },
  "triggerLabel": "CONSULT THE INDEX",
  "limitLabel": "ONE CONSULTATION / ASCEND",
  "rulesText": "On Reveal: Each player may inspect their deck's top 3 available cards and return them in any order. Ongoing: Once during their Ascend before their normal Combo attempt, a player may pay 1 Focus to inspect the Combo Deck's top 2 available cards and return them in any order. Scene Change: After the second paid consultation here.",
  "reminder": null,
  "flavorText": "The answer is in the index. The index has a waiting list.",
  "decision": "Spend acquisition Focus to choose which of two available Combos will meet your single normal learning attempt.",
  "weakness": "Inspection gives no cards or extra attempts, and the remaining Focus still has to pay the revealed Combo's real price.",
  "ruling": "Do not offer a paid consultation if the Combo Deck has no available cards. With one card, inspect only that one. Consulting does not create an attempt or bypass the two-known-Combo limit. No Boss consults or alters a shared deck through a player-only choice. Reserve firstOpportunity BEFORE testing additional conditions. The first matching actual card/event consumes it even if the extra test fails or its optional benefit is declined. Filters define the class (Low, Spin, etc.), not the bonus eligibility. Practice and repeated strikes are not card plays. Per-player catalog limits survive tags and same-period returns (DDB-RUL-105). Attack modifiers and declared-zone snapshots lock before Reactions; Defense hand snapshots follow payment/removal from hand but precede Defense draw effects. A full Attack includes all strikes, Reactions, normal Reversal, Combo payoff, Flow draw, item wear and KO handling. No scene exits in the middle of that enclosing action. DDB-RUL-110: apply only legal combat-value/HP portions to a Boss; never invent its hand, deck, Focus, XP, Equipment, player-only selection or payment. Automatic scene bookkeeping is not a Boss choice. Boss Guard is post-comparison DAMAGE REDUCTION, not DEF or added Guard (DDB-RUL-117), and remains separate from Armor/Piercing. Preserve normal Rival/Mini-Boss 5 XP and Final Boss +2 XP, then Scenario Victory (DDB-RUL-118); no Location changes these awards.",
  "example": "With 5 Focus before your attempt, pay 1 to inspect the available top two Combos. Put a cost-4 Combo first, then reveal and pay 4 through the normal attempt. You learn one Combo and retain zero Focus."
}
```

### Mail-Canal Sorting Dock (DDB-LOC-CORE-041)

```json
{
  "catalogId": "DDB-LOC-CORE-041",
  "name": "Mail-Canal Sorting Dock",
  "cardType": "Location",
  "subtype": "Location",
  "fpCost": null,
  "stats": {
    "Intensity": "2",
    "Exit": "By rule"
  },
  "triggerLabel": "MAKE ROOM AT THE DOCK",
  "limitLabel": "FIRST PUSH / YELL",
  "rulesText": "Ongoing: On the first actual Hit by each player's first Push Attack here each Yell, the struck fighter's controller may discard 1 hand card; otherwise they return 1 Gear equipped to that fighter to hand, if any. Scene Change: After Gear returns this way.",
  "reminder": null,
  "flavorText": "Unclaimed attachments will be floated back to sender.",
  "decision": "Land the first Push to offer a real choice between a hand card and temporarily losing an equipped engine.",
  "weakness": "The defender chooses the cheaper option, and an opponent without Gear can simply decline the discard.",
  "ruling": "Do not request a discard or Gear choice from a Boss. If there is no Gear, the defender may decline and nothing further happens. The exit requires an actual Gear return, not merely declining payment. Repeated strikes cannot tax the same Push card twice. Reserve firstOpportunity BEFORE testing additional conditions. The first matching actual card/event consumes it even if the extra test fails or its optional benefit is declined. Filters define the class (Low, Spin, etc.), not the bonus eligibility. Practice and repeated strikes are not card plays. Per-player catalog limits survive tags and same-period returns (DDB-RUL-105). Attack modifiers and declared-zone snapshots lock before Reactions; Defense hand snapshots follow payment/removal from hand but precede Defense draw effects. A full Attack includes all strikes, Reactions, normal Reversal, Combo payoff, Flow draw, item wear and KO handling. No scene exits in the middle of that enclosing action. DDB-RUL-110: apply only legal combat-value/HP portions to a Boss; never invent its hand, deck, Focus, XP, Equipment, player-only selection or payment. Automatic scene bookkeeping is not a Boss choice. Boss Guard is post-comparison DAMAGE REDUCTION, not DEF or added Guard (DDB-RUL-117), and remains separate from Armor/Piercing. Preserve normal Rival/Mini-Boss 5 XP and Final Boss +2 XP, then Scenario Victory (DDB-RUL-118); no Location changes these awards.",
  "example": "Your first Push Hits a fighter wearing Carbon Copy Clip. Its controller may discard a hand card to keep the Clip. If they decline, return the Clip to their hand, end its equipped benefits, and change scenes after the effect finishes."
}
```

### Librarian Lin (DDB-CHR-CORE-021)

```json
{
  "catalogId": "DDB-CHR-CORE-021",
  "name": "Librarian Lin",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "3",
    "Speed": "3"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Once per round when you reveal a Combo during Ascend, reveal one additional Combo. Choose one to attempt to learn; return the other face down to the bottom of the Combo Deck.",
  "reminder": null,
  "flavorText": "Whisper in the archive. Yell during the finisher. Those are the rules.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

## Request #8: Speed and Tempo tuning

The eleven Speed-4 fighters, in catalog order, then Skylight Pitch Terrace.

### Baron von Backflip (DDB-CHR-CORE-002)

```json
{
  "catalogId": "DDB-CHR-CORE-002",
  "name": "Baron von Backflip",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "2",
    "DEF": "3",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "White — Formal Reversal of Gravity: Once per round, after your Speed changes, your next Attack this turn may be declared as Any zone. Green — Encore Landing: The first time each turn an Attack changed this way Hits, gain 1 Focus.",
  "reminder": null,
  "flavorText": "He considers the floor an optional clause.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Coupon Carl, Black Belt in Fine Print (DDB-CHR-CORE-006)

```json
{
  "catalogId": "DDB-CHR-CORE-006",
  "name": "Coupon Carl, Black Belt in Fine Print",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "2",
    "DEF": "3",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Once per round during Ascend, one Market card costing 5 or more Focus costs you 1 less Focus, to a minimum cost of 4.",
  "reminder": null,
  "flavorText": "The coupon expired yesterday. His roundhouse did not.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Disco Dojo Dan (DDB-CHR-CORE-009)

```json
{
  "catalogId": "DDB-CHR-CORE-009",
  "name": "Disco Dojo Dan",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "White — Stay on the Beat: The first time each turn you play cards in two different zones, gain +1 Speed until end of round. Green — Mirror-Ball Momentum: If you have Tempo after gaining Speed this way, your next Attack this turn gains Flow.",
  "reminder": null,
  "flavorText": "The rhythm is sacred. The shirt is under investigation.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### El Pollo Rojo (DDB-CHR-CORE-011)

```json
{
  "catalogId": "DDB-CHR-CORE-011",
  "name": "El Pollo Rojo",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "2",
    "DEF": "3",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "If an opponent has more XP than you, the first time an Attack you make Hits them each turn, deal 1 additional damage.",
  "reminder": null,
  "flavorText": "Fights in a chicken mask. Nobody’s asked why.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Glitterpunch (DDB-CHR-CORE-013)

```json
{
  "catalogId": "DDB-CHR-CORE-013",
  "name": "Glitterpunch",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "White — Visible From Orbit: Your first High Attack each turn may be declared as Mid instead. Green — Evidence Everywhere: The first time each turn an Attack changed this way Hits, draw 1 card, then discard 1 card.",
  "reminder": null,
  "flavorText": "The cleanup crew has requested hazard pay and darker carpeting.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Master Bento Blitz (DDB-CHR-CORE-023)

```json
{
  "catalogId": "DDB-CHR-CORE-023",
  "name": "Master Bento Blitz",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "At Initiate, if you have a Consumable in hand, you may reveal it to draw 1 card, then discard 1 card.",
  "reminder": null,
  "flavorText": "Defeated a ninja clan using only his lunch utensils.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Paper Crane (DDB-CHR-CORE-027)

```json
{
  "catalogId": "DDB-CHR-CORE-027",
  "name": "Paper Crane",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "2",
    "DEF": "3",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "White — Folded Footwork: The first time each turn you play a Kata, gain +1 Speed until end of round. Green — One Thousand Forms: Once per round, after you play your second Kata in a turn, draw 1 card, then discard 1 card and gain 1 Focus.",
  "reminder": null,
  "flavorText": "Delicate, precise, and surprisingly strict about crease direction.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Sir Kixalot (DDB-CHR-CORE-032)

```json
{
  "catalogId": "DDB-CHR-CORE-032",
  "name": "Sir Kixalot",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Once per turn, after you play your second Kick, your next Kick gains Flow.",
  "reminder": null,
  "flavorText": "Knighted for crimes against kneecaps.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Three Squirrels in One Gi (DDB-CHR-CORE-037)

```json
{
  "catalogId": "DDB-CHR-CORE-037",
  "name": "Three Squirrels in One Gi",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Once per turn, after you play or equip your third different card type that turn, draw 1 card, then discard 1 card.",
  "reminder": null,
  "flavorText": "Their stance is unstable. Their meeting minutes are impeccable.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Tia Three Gates (DDB-CHR-CORE-038)

```json
{
  "catalogId": "DDB-CHR-CORE-038",
  "name": "Tia Three Gates",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "2",
    "DEF": "3",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Once per turn, after you play an Attack, your next Attack that turn may be declared as a different zone instead of its printed zone.",
  "reminder": null,
  "flavorText": "High gate, low gate, side gate. Nobody said the dojo had only one entrance.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Whirlwind Wynn (DDB-CHR-CORE-041)

```json
{
  "catalogId": "DDB-CHR-CORE-041",
  "name": "Whirlwind Wynn",
  "cardType": "Character",
  "subtype": "Fighter",
  "fpCost": null,
  "stats": {
    "HP": "25",
    "ATK": "3",
    "DEF": "2",
    "Speed": "4"
  },
  "triggerLabel": "RETAINED ABILITY",
  "limitLabel": "CANONICAL v2.3",
  "rulesText": "Your first Spin Attack each round may be declared as Any zone.",
  "reminder": null,
  "flavorText": "Wind speed: 75 MPH. Fashion: untouchable.",
  "decision": "Retain this fighter’s existing identity, stats, artwork and ability under the user’s instruction.",
  "weakness": "Use the unchanged core rules and the fighter’s printed canonical limitations.",
  "ruling": "No gameplay redesign. Canonical ability text and base statistics are carried over without modification; Belt and mode modifiers still follow the core rules.",
  "example": "Apply the printed v2.3 ability exactly as written; no new card effect or fighter is added."
}
```

### Skylight Pitch Terrace (DDB-LOC-CORE-042)

```json
{
  "catalogId": "DDB-LOC-CORE-042",
  "name": "Skylight Pitch Terrace",
  "cardType": "Location",
  "subtype": "Location",
  "fpCost": null,
  "stats": {
    "Intensity": "3",
    "Exit": "By rule"
  },
  "triggerLabel": "MAKE THE BIG PITCH",
  "limitLabel": "NORMAL TEMPO LIMIT",
  "rulesText": "Ongoing: When a player legally uses Tempo on their first High Attack here on their own turn, Tempo gives +2 Attack Power instead of +1 to its first strike. If that first strike is Blocked, they lose 1 HP directly. Scene Change: After such a Block.",
  "reminder": null,
  "flavorText": "Your presentation has reached an unsustainable altitude.",
  "decision": "Commit legal unused Tempo to a larger High opening, accepting a small backlash and abrupt exit if the pitch is rejected.",
  "weakness": "You must actually be faster and able to spend Tempo. Guard or Barrier can turn the extra power into a punished Block.",
  "ruling": "This replaces the power benefit of a normal legal Tempo spend; it grants no extra allowance, Speed exception or off-turn permission. The first High Attack opportunity is spent even if Tempo was unavailable or declined. Other Attacks and defensive Tempo keep their normal benefit. Check zero actual HP loss after all protection, including Boss Guard damage reduction and Barrier. On a Block, the attacker loses 1 HP directly with no opposing KO credit; finish the enclosing Attack and merge the requested exit with any resulting KO exit. This changes neither initiative nor spent Tempo. Reserve firstOpportunity BEFORE testing additional conditions. The first matching actual card/event consumes it even if the extra test fails or its optional benefit is declined. Filters define the class (Low, Spin, etc.), not the bonus eligibility. Practice and repeated strikes are not card plays. Per-player catalog limits survive tags and same-period returns (DDB-RUL-105). Attack modifiers and declared-zone snapshots lock before Reactions; Defense hand snapshots follow payment/removal from hand but precede Defense draw effects. A full Attack includes all strikes, Reactions, normal Reversal, Combo payoff, Flow draw, item wear and KO handling. No scene exits in the middle of that enclosing action. DDB-RUL-110: apply only legal combat-value/HP portions to a Boss; never invent its hand, deck, Focus, XP, Equipment, player-only selection or payment. Automatic scene bookkeeping is not a Boss choice. Boss Guard is post-comparison DAMAGE REDUCTION, not DEF or added Guard (DDB-RUL-117), and remains separate from Armor/Piercing. Preserve normal Rival/Mini-Boss 5 XP and Final Boss +2 XP, then Scenario Victory (DDB-RUL-118); no Location changes these awards.",
  "example": "A faster fighter spends unused legal Tempo on their first High Attack: Power 2 + ATK 3 + Tempo 2 totals 7. DEF 4 and Guard 3 stop it completely. The attacker loses 1 direct HP, then the scene changes after the complete Attack. Against a Boss, matching Boss Guard would reduce damage after the ATK/DEF comparison instead."
}
```
