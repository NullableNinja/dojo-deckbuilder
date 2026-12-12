# Deck shuffles: the event, the effect, the mat

Owner request (Dec 12): track when a deck is shuffled, make it visible and audible, and leave room for cards that
shuffle on purpose. Presentation and one generic effect only: no printed card uses the effect yet (card content is
the owner's call).

## 1. The event

Every time a seat's deck is shuffled the engine pushes one event onto `game.events`, the stream the mat, the Foley
cues, Ringside commentary, the fight log and the reels already read:

```js
{ type: "shuffle", player: 0, reason: "refill", cards: 18, round: 4 }
```

| reason | when | where |
| --- | --- | --- |
| `setup` | the opening deal, the opening mulligan, a position's extra deck cards or redeal, a Boss's Arsenal dealt for its stage or encounter | `Game.makePlayer`, `engine/positions.mjs`, `engine/bosses/boss-seat.mjs` |
| `refill` | the deck is empty and the discard pile is shuffled back in to draw | `Game.draw` (both printings, every mode and seat count), a Boss's `drawArsenal` and telegraph search |
| `effect` | a card or rule shuffles on purpose: the generic shuffle effect below, a Boss phase's `arsenalAdd` | `Game.shuffleDeck`, `engine/bosses/boss-seat.mjs` |

`cards` is the size of the deck right after the shuffle. Setup shuffles are reported (the record is complete), but the
mat never shows them: it only reads events that arrive after the table is on screen, and its riffle and line are for
`refill` and `effect`.

Not reported: the Market, Combo and Location decks (not a seat's deck), and a deck-look's "shuffle the rest back on
top" (a handful of looked-at cards, not the deck).

### Determinism and the record

`Game.reportShuffle(seat, reason, cards)` only reports. The caller has already shuffled with the seeded RNG; nothing
in the report draws a die. A shuffle is presentation news, not a match fact, so:

- it bumps no `telemetry` counter;
- `result()` (what `run()` returns: the recorded match that replays, Sparring Reports, the fingerprint script and the
  golden digests hash) leaves shuffle events out of `events`.

- the bots' replay-safe randomness (`chance` in `engine/bots/difficulty.mjs`) keys on `game.recordedEventCount()` (the log
  less its shuffle reports), not the raw log length, so a Student bot or an Auto style plays the same moves; the Auto
  preview (`autoNextCard`) copies the shuffle count onto its clone for the same reason.

Recorded matches, replay codes and every golden digest read exactly as before shuffles were reported
(`tests/engine/deck-shuffle.test.mjs` plays matches with reporting switched off and compares the whole record).

### Match stats

`game.shuffleStats` counts them: `{ total, byReason: { setup, refill, effect }, bySeat: { [seat]: n } }`. A cloned
game (previews, look-ahead) counts and reports into its own copy and stream, never the real table's.

## 2. The generic shuffle effect

The vocabulary already had `core.shuffle` ("Randomize the order of the explicitly identified deck") marked
resolver-required and unused. The policy in `content/effects.json` says to reuse an existing ID for the same outcome,
so it is now generic rather than a new `deck.shuffle` synonym.

First Printing (`content/card-effects/*`, hydrated by `scripts/lib/card-effect-registry.mjs`):

```json
{ "id": "reshuffle", "effect": "core.shuffle", "trigger": "onPlay", "target": "self",
  "conditions": [{ "kind": "includeDiscard", "value": true }] }
```

- `target`: `self` (the controller's deck, the default) or `opponent`.
- `includeDiscard` (canonical condition, an effect parameter): the target's discard pile goes into the deck first.
- Hydrates to the generic action `shuffleDeck` (listed in `content/card-effect.schema.json`); no resolver.

Second Printing programs (`engine/effects/effect-program.mjs`):

```json
{ "trigger": "onPlay", "action": "shuffleDeck", "target": "opponent", "options": { "includeDiscard": true } }
```

Inspected strictly: only `includeDiscard` (a boolean), no `amount`, target `self` or `opponent`. The interpreter
hands it to the host (`host.shuffleDeck(seat, { includeDiscard })`), which calls `Game.shuffleDeck`.

`Game.shuffleDeck(seat, { includeDiscard })` shuffles with the game's seeded RNG and reports `reason: "effect"`. An
empty deck is left alone: no dice, no event.

## 3. On the mat

- **Riffle** (`app/mat/deck-shuffle.tsx`, `app/mat/deck-shuffle.css`): when a `refill` or `effect` shuffle arrives, the
  seat's draw pile riffles: two paper half-stacks split and fan back together, about 600 ms. Your own pile is full
  size; an opponent's is a smaller riffle on their side. Reduced motion: no movement, only a brief "Shuffled" stamp.
  Paper-Fu tokens, light and dark.
- **Announcement**: a polite live region says "Your deck was shuffled: 18 cards" (or "Parry's deck was shuffled").
- **Sound**: Paper Foley `riffle`, synthesized like every other Foley sound (two quick runs of filtered paper ticks
  and a soft bridge), respecting the sound setting and mute. A light haptic tick on your own refill, only where the
  device supports it and motion is allowed.
- **Fight log and Ringside**: "Parry shuffles the discard pile back into the deck." (refill) or "Parry's deck is
  shuffled." (effect). Fighters carry no pronoun data, so the lines never guess one.
