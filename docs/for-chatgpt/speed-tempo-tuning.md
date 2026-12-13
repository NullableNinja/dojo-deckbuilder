# Speed and Tempo: tuning the fast fighters (and two cards)

Status: ready (Dec 12). Owner: "For the speed stuff, if we need to tune it, please make sure to add that to the list for chatgpt".

> **Where to drop it:** One errata file per card (fighters and the two cards alike): `content/additions/errata/<catalog-id-lowercase>.json`, in the shape of that folder's README. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## What we need back

1. **New stat lines and ability text for the eleven Second Printing Speed-4 fighters**, one card at a time, so each wins close to half its matches against the Speed-3 field. Keep every fighter's name, id, art, HP 25 and personality. You may move points between ATK, DEF and SPD, change the total, or rewrite the ability so their Speed matters more. Say which one you chose and why. Return each fighter as one block in the shape below, one fighter per block.
2. **New text for two cards** whose wording no longer matches the rule:
   - Skylight Pitch Terrace (DDB-LOC-CORE-042) says Tempo "gives +2 Attack Power instead of +1". Under the new rule a Location's bonus adds on top (+1 becomes +2, +2 becomes +3).
   - Disco Dojo Dan's Green ability says "if you have Tempo after gaining Speed this way". A Speed gain in the middle of a round no longer hands over Tempo, so it now only fires when Dan already goes first. Keep the idea and make it fire sensibly.
3. Optional: a better name than "Tempo" for the bonus if you have one. "Initiative" is taken by the Auto style, and the rules say "goes first".

We will measure each change in thousands of seeded matches and send back the numbers; expect a second round.

### Return shape (one block per card)

Each card's current data is in [card-data-round-2.md](card-data-round-2.md) (section "Request #8"). Copy its block,
change only what you mean to change, and send both versions with a reason:

```json
{
  "catalogId": "DDB-CHR-CORE-009",
  "name": "Disco Dojo Dan",
  "old": { "stats": { "HP": "25", "ATK": "3", "DEF": "2", "Speed": "4" }, "rulesText": "..." },
  "new": {
    "stats": { "HP": "25", "ATK": "3", "DEF": "2", "Speed": "4" },
    "rulesText": "White — Name: … Green — Name: …",
    "reminder": null,
    "flavorText": "unchanged unless the new ability no longer fits",
    "decision": "",
    "weakness": "",
    "ruling": "",
    "example": ""
  },
  "why": "One or two sentences: which lever you pulled and why."
}
```

- `old` holds only the fields you changed. `new` holds the full set above, so `decision`, `weakness`, `ruling` and
  `example` match the new ability (rewrite them whenever the ability or stats change). `HP` stays 25.
- Do not send `rail`: Claude rebuilds it from `stats`.
- For Skylight Pitch Terrace (a Location), send the same shape without `stats`.

## The rule as built (decision row for Speed and Tempo in `docs/owner-decisions.md`)

- Speed decides who goes first each round.
- Whoever goes first holds Tempo: +1 on one Attack (or +1 Guard on one block) once that round, or +2 if they were 2 or more Speed ahead.
- On a Speed tie, who goes first alternates each round. Bosses never hold Tempo.
- Every fighter today has ATK + DEF + SPD = 9.

## The numbers (Certified bot both seats, Quick Duel)

Speed-4 fighters win **30.2%** against Speed-3 fighters (50% is fair; it was 24.4% before the new rule). One ATK or DEF point is worth about +33 to +37 points of win rate, so giving each fighter a full point back probably overshoots. (Only the Second Printing exists now; the First Printing is retired, so ignore any older comparison with it.)

| Fighter (catalog ID) | ATK | DEF | SPD | Win % vs Speed 3 | Gap to 50 |
|---|---|---|---|---|---|
| Paper Crane (DDB-CHR-CORE-027) | 2 | 3 | 4 | 21 | −29 |
| Baron von Backflip (DDB-CHR-CORE-002) | 2 | 3 | 4 | 23 | −27 |
| El Pollo Rojo (DDB-CHR-CORE-011) | 2 | 3 | 4 | 23 | −27 |
| Sir Kixalot (DDB-CHR-CORE-032) | 3 | 2 | 4 | 23 | −27 |
| Disco Dojo Dan (DDB-CHR-CORE-009) | 3 | 2 | 4 | 25 | −25 |
| Three Squirrels in One Gi (DDB-CHR-CORE-037) | 3 | 2 | 4 | 27 | −23 |
| Master Bento Blitz (DDB-CHR-CORE-023) | 3 | 2 | 4 | 29 | −21 |
| Tia Three Gates (DDB-CHR-CORE-038) | 2 | 3 | 4 | 30 | −20 |
| Whirlwind Wynn (DDB-CHR-CORE-041) | 3 | 2 | 4 | 30 | −20 |
| Glitterpunch (DDB-CHR-CORE-013) | 3 | 2 | 4 | 36 | −14 |
| Coupon Carl, Black Belt in Fine Print (DDB-CHR-CORE-006) | 2 | 3 | 4 | 38 | −12 |

Current abilities (the full card blocks are in [card-data-round-2.md](card-data-round-2.md)):

- **Baron von Backflip** (DDB-CHR-CORE-002): White — Formal Reversal of Gravity: Once per round, after your Speed changes, your next Attack this turn may be declared as Any zone. Green — Encore Landing: The first time each turn an Attack changed this way Hits, gain 1 Focus.
- **Coupon Carl, Black Belt in Fine Print** (DDB-CHR-CORE-006): Once per round during Ascend, one Market card costing 5 or more Focus costs you 1 less Focus, to a minimum cost of 4.
- **Disco Dojo Dan** (DDB-CHR-CORE-009): White — Stay on the Beat: The first time each turn you play cards in two different zones, gain +1 Speed until end of round. Green — Mirror-Ball Momentum: If you have Tempo after gaining Speed this way, your next Attack this turn gains Flow.
- **El Pollo Rojo** (DDB-CHR-CORE-011): If an opponent has more XP than you, the first time an Attack you make Hits them each turn, deal 1 additional damage.
- **Glitterpunch** (DDB-CHR-CORE-013): White — Visible From Orbit: Your first High Attack each turn may be declared as Mid instead. Green — Evidence Everywhere: The first time each turn an Attack changed this way Hits, draw 1 card, then discard 1 card.
- **Master Bento Blitz** (DDB-CHR-CORE-023): At Initiate, if you have a Consumable in hand, you may reveal it to draw 1 card, then discard 1 card.
- **Paper Crane** (DDB-CHR-CORE-027): White — Folded Footwork: The first time each turn you play a Kata, gain +1 Speed until end of round. Green — One Thousand Forms: Once per round, after you play your second Kata in a turn, draw 1 card, then discard 1 card and gain 1 Focus.
- **Sir Kixalot** (DDB-CHR-CORE-032): Once per turn, after you play your second Kick, your next Kick gains Flow.
- **Three Squirrels in One Gi** (DDB-CHR-CORE-037): Once per turn, after you play or equip your third different card type that turn, draw 1 card, then discard 1 card.
- **Tia Three Gates** (DDB-CHR-CORE-038): Once per turn, after you play an Attack, your next Attack that turn may be declared as a different zone instead of its printed zone.
- **Whirlwind Wynn** (DDB-CHR-CORE-041): Your first Spin Attack each round may be declared as Any zone.

Each row is 56 matches (about ±12); the tier total is the reliable number. Full study: `docs/design/speed-tempo/` (findings, options, explainer) and `speed-4-fighters.md`.

## Order with request #6 (Signature moves)

Disco Dojo Dan is also in the first wave of Signature moves (#6), whose rider is written against his current Green ability. So do Dan in this request before #6 wave 1, or say in your #6 answer that his ability may still change.

## Our recommendation

Prefer abilities that pay off going first (for example "when you go first this round, your first Attack also …") over raw stat points, because a stat point is a big swing. Keep each card's joke and voice.
