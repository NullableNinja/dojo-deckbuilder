# Daily Bout v2: the card's challenge

Owner brief (2026-12-17, docs/handoff/2026-12-17-owner-push-brief.md):

> Each day is a challenge built around that day's card: I start with it and must use it. Win = add it to my deck, or
> foil it if I own it. Design the rotation to run for the whole card pool (~600 days) without repeats, with a mix of
> challenge types so it doesn't get stale.

This replaces the free Card of the Day claim.

## What is wrong today

- **Two dailies that do not talk to each other.** The Daily Bout (app/today/daily-bout.ts) is a seeded fight with no
  card in it. The Card of the Day (app/home/home-card-of-the-day.tsx, app/today/daily-claim.tsx) is a free card for a
  tap, with no play at all.
- **The Card of the Day repeats.** `pickBySeed` (app/today/daily-card.ts) strides by 2,654,435 = 5·7·75,841. Against a
  pool of 609 it shows 87 different cards. Fixing the pool to 560 would cut that to 16.
- **Boss pieces leak in.** The filter checks `designType !== "Boss"`, but the types are "Boss Attack", "Boss Defense",
  "Boss Profile", "Boss Stage" and "Boss Technique" (49 cards).
- **"Draw another"** lets a player roll the card of the day, so it is not a shared daily at all.

## Goals

1. One daily: a bout built around one card. You start with that card and must use it.
2. Win (meet the challenge) and the card joins your collection, or turns foil if you already own it.
3. Every collectible card appears exactly once per cycle. No repeats inside a cycle.
4. A mix of challenge types, so a long run never feels the same.
5. Every pairing in the rotation is proven winnable at Certified by a seeded simulation.
6. Rules stay in canonical JSON plus generic engine code. Nothing branches on a card or fighter ID or name.

## The pool and the cycle

- **Pool:** content/editions/second-printing/collectible.json. That is every Second Printing card a player can own:
  549 cards (Fighters, Boss pieces and the starter Junk are not collectible). The survey's "about 560" counted the
  Junk card and ten starter Techniques; none of them can be granted, so none can be a reward.
- **Six hundred days without a repeat is impossible from 549 cards.** We use a full permutation instead: each cycle
  is a seeded shuffle of the pool (`textRng("daily-bout:cycle:<k>")`). Every card shows once per cycle.
- **Two proven cycles, then wrap.** The rotation file holds two cycles with different orders and different challenge
  types. That gives 2 × cycle length days (about three years) before the first exact repeat. A card's second showing
  is in a different week with a different challenge.
- **Cycle length: 511 cards** (the cards that pass the proof), so **1,022 days** before the first exact repeat.

## The challenge types (content/daily-bout.json)

Each type is data: what it fits, how the bout is set up, and the goal. The engine checks the goal generically
(engine/daily/challenge.mjs) from the finished game. "Use" means the engine's own play record for the seat: a card
played, a Defense used to block, an item equipped or used, a Learned Combo completed, or a Location acting for you.

| Id | Name | Fits | Setup | Goal |
|---|---|---|---|---|
| field-test | Field Test | any card | the card in your opening hand | win, use it once |
| double-shift | Double Shift | hand cards, Combos | one in hand, one on top of your deck | win, use it twice |
| closer | The Closer | Attacks | two in hand, two on top; the opponent starts 8 HP down | win by K.O., and this card's strike took the last HP |
| hostile-takeover | Hostile Takeover | any card | the card in hand; the opponent gets +4 HP | win, use it once |
| hold-the-line | Hold the Line | any card | the card in hand | use it, and still be standing when round 5 starts (a win counts) |
| one-trick | One-Trick | Attacks | two in hand, four on top; the opponent starts 8 HP down | win, and every Attack you play is this card |
| kata-drill | Kata Drill (puzzle start) | any card | the card in hand; the opponent starts at 8 HP | win by the end of round 3, use it once |
| hit-your-numbers | Hit Your Numbers | any card | the card in hand, at the Quota table | win, use it once |

Placement is generic, read from the card's own type: a Location is staged as the opening scene (with copies on top
of the Location deck), a Learned Combo is slotted for you, everything else goes to your hand.

**Kata Drill** is the puzzle variant: a fixed mid-fight start (engine/positions.mjs, the same mechanism the Kata
Problems use) with a short clock. It is a "find the finish" problem built around the card.

## Legality and the proof

For each card, the generator (`npm run daily:build`, scripts/build/build-daily-rotation.mjs) works through the types
that fit it in an order that turns with the card's place in the cycle (so the mix stays even), and plays the real bout
at Certified:

- the exact setup the browser deals (EngineSession, Second Printing, the daily table, the challenge's position);
- seat 0 plays a challenge-seeking policy (it takes any legal decision that uses the card, never plays a second
  Attack under One-Trick, and otherwise plays like the Master bot); seat 1 is the Certified computer;
- up to six seeds per type (each seed also picks the two fighters).

The first seed and type that meet the challenge are written to content/daily-bout-rotation.json. A card no type can
pass is left out of the pool and listed with its reason. `npm run daily:check` replays every entry and fails if any
no longer meets its challenge (an engine change that breaks a proof shows up there). The slow test replays a sample.

The proof shows that a player can win each day's bout. It is not a claim that it is easy.

**Result (Dec 18):** 511 of 549 cards a cycle; 38 left out (3 not dealt by the browser because their programs are not
wired, 35 met no type in 6 seeds per type, mostly Locations and Learned Combos). Mix over the 1,022 days: Field Test
156, Double Shift 151, The Closer 21, Hostile Takeover 188, Hold the Line 158, One-Trick 18, Kata Drill 157, Hit Your
Numbers 173. The Closer and One-Trick fit Attacks only (84 cards), so about 20 days each is their share.

**Clear rates at Certified** (`npm run daily:rates`: a spread of up to 40 fitting cards per type, four seeds each, one
try per seed): Field Test 65%, Double Shift 59%, The Closer 40%, Hostile Takeover 52%, Hold the Line 83%, One-Trick
62%, Kata Drill 66%, Hit Your Numbers 65%. One-Trick (5% as first drafted) and The Closer (about 29%) were eased with
more copies of the card and an opponent 8 HP down, so neither is a trap: One-Trick sits at the median, The Closer
stays the spice type above 35%. That bar is read at the lower end of a 95% interval clustered by card: on all 83 fitting
Attacks, twelve seeds each, The Closer clears 42.3% (38.2–46.4%; docs/decisions/daily-bout.md DB-16).

## Reward: one door

A bout that meets the challenge pays through `careerStore.fileIdeaPay("daily-bout", "daily-bout:<day>", { card })`:
a new earn rule in content/packs.json whose grant is the day's card. The economy's `grantRewards` files it:

- not owned: the card joins the collection;
- owned: a foil of it;
- already foil: nothing more (the win is still filed and the match still pays its normal Merit through `fileResult`).

Guards:

- **Once per day:** the receipt id `daily-bout:<day>` is paid once, for good.
- **Same day only:** the card is granted only when the bout's day is today on the filed clock
  (app/today/local-day.ts `localDayNumber`, which never goes back before the latest day filed). Finishing yesterday's
  saved bout after midnight still files its result, but grants no card.
- **Retries:** the first finished bout is still the official result (streak, share receipt). A retry the same day that
  meets the challenge still earns the card: "Retry for the card; your streak keeps the first result." (Lead's call,
  Dec 18, per the owner's "stop penalising" direction.)
- Auto may play the bout. Whatever the finished game shows is what is checked; Auto is not penalised.

## Weekends

The Night Shift stays the Contract of the Day on Saturday and Sunday, and the Daily Bout stays below it as "Keep your
streak", now showing the card and the challenge. Merging them would tie a Story chapter to a card challenge with
different rewards and a different clock; keeping two clear rows is simpler. (Decision recorded.)

## Hit Your Numbers

The weekly Quota day of the Contract of the Day (content/job-board.json `contractOfTheDay`) becomes one of the
challenge types instead. The rotation picks it like any other type, so the Quota table still turns up on the Daily
Bout, and every Quota day is proven. Quota contracts on the Job Board are unchanged.

## Surfaces

- **Today → Daily tab:** the card's face, the challenge name and its one-line rules, what a win gives you ("Joins your
  collection", "Turns foil", "Already in foil"), the fighters, and the fight button.
- **Daily Bout page (#daily):** the same brief in the hero, and the receipt shows each goal ticked or missed and the
  reward filed.
- **Home:** the Card of the Day block becomes a "Today's challenge card" teaser that opens the Daily Bout. No claim
  button and no "Draw another".
- **The mat:** the challenge and the card name sit in the event strip during the bout.

Both themes, 44px targets, reduced motion honoured. No new art: the card face is the existing CardFace.

## Directions considered

1. **Keep the free claim, fix the stride.** Cheapest, but it ignores the brief (the card must be earned in play).
2. **Challenge per day, fighters per day (today's pairing) and a card on top.** The fighters would change between
   cycles, so a pairing proven in cycle 1 would be unproven in cycle 2. Proof would need re-running for every future
   day.
3. **Chosen: each rotation entry pins its card, type, seed and fighters.** Every entry is proven once and stays
   proven; the cycle can wrap forever.
