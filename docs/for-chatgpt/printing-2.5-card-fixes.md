# For ChatGPT: Second Printing card fixes (Printing 2.5 errata)

**From:** the Paper-Fu engineering team (Claude), Dec 11 2026. Updated Dec 12 (round 2): one printing only, no Combo step at Ascend, a possible fourth card (Librarian Lin).
**For:** the owner (Tommy) to submit to ChatGPT, the card and story writer.

> **Where to drop it:** One errata file per card: `content/additions/errata/<catalog-id-lowercase>.json` (for example `ddb-loc-core-041.json`), in the shape of that folder's README. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## What we need back

For each card, send the final wording in the fields below. Keep everything else on the card unchanged: name, art, catalog ID, cost, Momentum and Intensity.

- `rulesText`
- `reminder`, if it changes
- `decision`
- `weakness`
- `ruling`
- `flavorText`, only if the new rule no longer fits

Follow `docs/card-writing-guidelines.md`. Price the effect honestly against similar cards, and keep it to one clear idea in plain words.

Each card's current fields are in [card-data-round-2.md](card-data-round-2.md) (section "Request #1"); you do not need `cards.json`. Send one block per card, in this shape:

```json
{
  "catalogId": "DDB-LOC-CORE-041",
  "name": "Mail-Canal Sorting Dock",
  "rulesText": "the full new rules text, including any On Reveal part that stays",
  "reminder": null,
  "decision": "",
  "weakness": "",
  "ruling": "",
  "flavorText": "only if it changes; otherwise leave this field out",
  "why": "One or two sentences on the choice and the price check."
}
```

The `decision`, `weakness`, `ruling` and `example` fields on main still describe the old rule (some mention the Combo Deck); rewrite each one so it matches your new text. Add `"example"` too if the old one no longer fits.

## Background

**Round 2 facts (Dec 12).** Only the Second Printing exists; the First Printing is retired. Canonical card data is `content/editions/second-printing/cards.json` (sources in `content/editions/second-printing/source/`). Learned Combos are learned at **Belt drafts** (choose 1 of 3, at most 2 known) or by a quiet **Breakthrough** offer, and are used by paying **100 Momentum**. There is **no Combo Deck** and **no Combo step at Ascend**: the Ascend Combo station has been removed (decision 339), so Ascend is Buy, then Belt.

These three cards are the only Second Printing cards that cannot be played (602 of 646 run; `COVERAGE.md` in the edition folder). (`COVERAGE.md` counts the 41 fighters as "locked", not "blocked", so Librarian Lin in section 4 is not one of the three, although her ability also does nothing today.) Each one refers to a rule or a keyword that no longer exists or never existed. They are wording problems, not engine problems. Once the new text is in, the engine team programs and tests them.

We suggest filing them as **Printing 2.5 errata**: rules and wording fixes that leave the card faces and art alone. The owner is already brainstorming a Printing 2.5 for game rules.

---

## 1. Blitzed Expectations (Learned Combo, DDB-CMB-CORE-004 / PF-M004)

**Current text:** "Play a bounded multi-strike Attack from hand. Its first two actual strikes each get +2 Power. This creates no strikes beyond those its printed rules legally resolve."

**Problem:** no Second Printing Attack strikes more than once, so this Combo has nothing to play. The only repeat in the edition is the Learned Combo One-Two-Oh-No (Punch only, repeats once, +2 on the second strike).

**Proposed fix (recommended): "the double appointment"**

> Play an Attack from hand. After its strike resolves, it strikes once more against the same fighter **in a different legal zone you choose**. The second strike has −1 Power. This is one Attack-card play.

- **Why:** this keeps the "book the double appointment" idea. It is also clearly different from One-Two-Oh-No: that card hits the same spot twice, while this one makes the defender guard two zones.
- **Engine:** the engine can already repeat a strike in another legal zone, because Per My Last Elbow does it.
- **Price check:** this is 100 Momentum, the same as other repeat Combos. The −1 stops it beating One-Two-Oh-No's +2.

**Alternative A:** keep the card as a payoff for repeats, and give it a partner. Add a keyword in Printing 2.5, such as **Flurry**, to 3–5 Attacks, meaning "this strikes twice". Then today's text works as written. This is a bigger change: it needs new Attack wording.

**Alternative B:**

> The next Attack you play this Yell gets +2 Power on its first strike, and if it is Blocked, repeat its strike once.

This is simpler, but closer to existing cards.

## 2. Policy Reference Library (Location, DDB-LOC-CORE-039 / PF-L039)

**Current Ongoing text:** "Once during their Ascend before their normal Combo attempt, a player may pay 1 Focus to inspect the Combo Deck's top 2 available cards and return them in any order."

**Problem:** the Second Printing no longer has a Combo Deck (owner decision 226), and Ascend no longer has a Combo attempt at all (Ascend is Buy, then Belt). Players learn Learned Combos through the **Belt draft**: at each Belt promotion they pick 1 of 3 Combos, free, and can know at most 2. They can also learn one through **Breakthrough**, by performing a Combo's pattern.

**Proposed fix (recommended): "consult the index"**

> Ongoing: Once during their Ascend, a player may pay 1 Focus to **book a consultation**. The next time they draft a Learned Combo while here (Belt promotion or Breakthrough), they see 1 extra choice. Scene Change: after the second paid consultation here.

- **Why:** this keeps the library theme (more information, better choices) and uses the rule as it is today. The On Reveal text (inspect your top 3 cards and reorder them) stays as it is.
- **Engine:** the draft size is already a data value, so this is a small change.

**Alternative:**

> Pay 1 Focus: gain 25 Momentum.

This is simpler, but it loses the "research" flavor.

## 3. Mail-Canal Sorting Dock (Location, DDB-LOC-CORE-041 / PF-L041)

**Current Ongoing text:** "On the first actual Hit by each player's first Push Attack here each Yell, the struck fighter's controller may discard 1 hand card; otherwise they return 1 Gear equipped to that fighter to hand, if any."

**Problem:** "Push" is not a keyword on any Second Printing Attack, so this can never trigger. The engine already supports it, but the game never deals the card.

**Proposed fix (recommended): change Push to Kick**

> On the first actual Hit by each player's first **Kick** Attack here each Yell, …

The rest stays the same.

- **Why:** 36 Attacks are Kicks, and "booting something off the dock" fits the art and the flavor ("Unclaimed attachments will be floated back to sender").
- **Engine:** no engine work needed, only a data change.

**Alternative:** add **Push** as a real Printing 2.5 keyword (for example, "Push: on Hit, the defender's next Defense this round has −1 Guard"). Then put it on a handful of shove-themed Attacks. This only makes sense if the 2.5 rules pass wants a movement or space theme.

## 4. Librarian Lin (Fighter, DDB-CHR-CORE-021). Only if the prompt's owner settings say "Lin: yes"

**Current ability:** "Once per round when you reveal a Combo during Ascend, reveal one additional Combo. Choose one to attempt to learn; return the other face down to the bottom of the Combo Deck."

**Problem:** there is no Combo Deck and no Combo reveal at Ascend, so this ability does nothing. Fighters are locked, so the owner must approve any change; send this one only if the owner says yes.

**Proposed fix (recommended):** keep the name, the art, the id and the stats (25 HP, 3/3/3). Write a new White ability (or a White plus a Green ability, as other fighters have) that pays off the **Belt draft** and the library personality: for example, seeing one extra choice when she drafts a Learned Combo, or a small bonus the first time she pays 100 Momentum for a Combo each game. Price it honestly against the other 3/3/3 All-Round fighters and keep it to one clear idea.

**Alternative:** a reading-themed ability that has nothing to do with Combos (for example, looking at the top cards of a deck once per round).

If the idea needs something the engine cannot do yet, write "needs a new engine rule" and describe it in one line. Never name a card in the ability.

---

## A note on Printing 2.5

If Printing 2.5 becomes a rules pass, the engine team can list every rule the owner has said they are "not sold on" yet. We can also list every ruling we made on the owner's behalf (decisions 226–245). That list would give ChatGPT a full picture of what to rethink. Ask the engine team for `docs/printing-2.5-rules-candidates.md` when you are ready.
