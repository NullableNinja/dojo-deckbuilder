# Building equipment cards: construction grade and durability

**Status:** Approved direction for new card designs. The numbers below are the first playtest defaults, not live rules. This guide does not change the printed catalog, structured effects, or engine.

Use this guide when drafting a Weapon, shield, or other armor card. It replaces the earlier fixed-use expectations for equipment durability. Ordinary Gear and existing disposable Items stay as they are unless a card proposal explicitly opts in.

## 1. Pick a construction grade

Every qualifying item starts a match at **100 durability**. Grade determines how quickly it wears; it does not grant Attack Power, Guard, DEF, or an extra ability.

| Construction grade | Default wear per qualifying use | First-use break chance | Median uses, including the breaking use | Design role |
| --- | ---: | ---: | ---: | --- |
| Flimsy | 20 | 20% | 2 | Cheap, punchy equipment that may only last an exchange or two. |
| Standard | 10 | 10% | 4 | The baseline for ordinary Weapons and armor. |
| Reinforced | 5 | 5% | 5 | A steadier option for equipment you plan to rely on. |
| Industrial | 2 | 2% | 8 | Long-lived equipment. Make players pay for that lifespan through cost, slots, or lower immediate output. |

These medians assume the default wear is applied on every qualifying use; they are not guaranteed lifetimes. A Flimsy Weapon can hit harder than an Industrial Weapon. Avoid making the expensive item strictly better in power, cost efficiency, and lifespan.

## 2. Define what causes wear

- **Weapon:** Wear it when the Weapon actually powers or modifies a committed Attack, whether that Attack Hits, is Blocked, or misses. Simply being equipped does not count.
- **Shield or armor:** Wear it when it actually prevents incoming combat damage. A block achieved entirely by base DEF or a Defense card does not wear equipment. If several items contribute, credit actual prevention using a consistent resolution order; do not attribute the same prevented point to two items.
- **Multiple hits or effects:** Apply wear and make **one break check per participating item per Attack**, not per Hit, per modified stat, or per ability fired as part of that Attack. A canceled Attack, a preview, and ordinary damage-over-time ticks do not cause wear.
- **Exceptions:** If a proposal needs different wear, state the trigger and the amount explicitly. Do not assume every item drains durability on every action.

## 3. Use the shared break rule

1. Once a committed Attack identifies a qualifying contribution, subtract wear from that item's current durability and floor the result at zero. Defense wear is checked once the damage calculation confirms that the item prevented damage.
2. Roll once, uniformly from **1 to 100**. A roll greater than the remaining durability means it will break. At zero, breaking is guaranteed.
3. Resolve the use at full strength. Then remove the item and put it in **Scrap** if it broke. It does not enter the ordinary discard pile, and it cannot supply bonuses after this action.

Example: a fresh Standard shield actually prevents damage. It goes from 100 to 90. Rolls **91–100** break it after the block; **1–90** leave it equipped at 90. On its next qualifying use, it goes to 80 and has a 20% break chance. Re-equipping or cycling a surviving card does not refresh its durability: condition belongs to that card instance until the match ends. Repair and salvage are not prerequisites for the first test.

Show the **grade** when buying or inspecting the card. During play, show a condition cue such as **Sound**, **Worn**, or **Fraying**, not the exact meter or next roll. A preview must not consume wear, make a roll, or reveal a previously drawn roll. Break checks should be reproducible from the match seed and committed actions.

## 4. Fill out the card handoff

For each Weapon or armor proposal, include:

- Catalog ID or candidate ID, card name, family, Focus cost, and slot or Hands.
- Construction grade, default wear per use, and what counts as a qualifying use. Note any explicit exception.
- Printed rules text and executable-effect intent, keeping the shared durability formula out of individual card text.
- Why someone would buy it instead of a cheaper, harder-hitting, or longer-lived alternative.
- Test cases: unused equipment; first-use break and survival; the final use at full strength; no duplicate checks on multi-hit; and no durability reset on re-equip. For defense, also test a block where the item prevents nothing.

**Example authoring row:** `Paper Ruler • Weapon • Hands 1 • Focus 2 • Flimsy • 20 wear when it powers a committed Attack • Cheap burst; no additional durability rules.`

Only add a live data field or print a production grade badge when the engine and card schema support it. Until then, store grade in design briefs and candidate sheets, not as a new ad hoc JSON field.
