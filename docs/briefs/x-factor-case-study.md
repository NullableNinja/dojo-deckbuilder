# Case study: what makes four mobile hits so sticky, and how Dojo Deckbuilder can earn the same pull

*Prepared by the lead game designer for the owner of Dojo Deckbuilder. Sources: the research pack on Monopoly GO!, Capybara Go!, Rogue Legend and Card Guardians, the public sources it cites, and the read-only game map checked against `origin/main` at `90983770`. A claim marked **(assumption)** is not backed by the research or by a source this review could open. That covers claims I could not trace and figures that appear only in paywalled snippets.*

*Review caveats. (1) The research sections on Rogue Legend and Card Guardians, and Capybara Go!'s player-complaint list, were cut off in the copy available for review. I checked those claims against the public sources directly: 36Kr, the App Store and Common Sense Media. Anything I could not find in a source is marked. (2) Commit `90983770` is not reachable from the review checkout. That checkout's `origin/main` is at `d0387dc` and has no `phone-mat.css` and no `firstPack` setting. So this review has **not** re-checked the figures taken from the game map: route scores, the 59% overlap, Merit amounts, file paths and term counts. Confirm them against `90983770` before acting on them.*

---

## 1. The short answer: the X factor in 5 bullets

1. **One tap, an instant answer, and a surprise.** In three of the four games the main action is a single thumb tap that pays out within a moment, and you can never quite predict what it pays. Monopoly GO! has one big GO button, Capybara Go! has "Next Day", and Rogue Legend has a dice button that 36Kr compares to a slot lever. Scopely spent "over a year" on the dice roll alone. Its rule was "if [rolling the dice] wasn't fun, we have no game" (Maietti, PocketGamer.biz). Card Guardians, the deckbuilder, is the counterexample. Its main action is playing cards, and Common Sense Media calls it a "strategy-based attack game at a snail's pace."
2. **A small real choice at the right moment.** In Capybara Go! and Rogue Legend, the automatic parts are broken up by a quick "pick 1 of 3." Card Guardians drafts a card after a win (assumption: draft cadence not verified). The player makes the call, so the run feels like theirs. Monopoly GO! is the exception. Its only real choice is the bet size, and Android Central's reviewer says "there's no impactful choice."
3. **Losing still moves a bar.** In Capybara Go!, a failed run still pays into Talents, gear, pets and other tracks. An Appservatory teaser puts it this way: "even a lost run makes the next one stronger." You lose on day 40 of 60, you can see how close you came, and you know what to upgrade.
4. **Short sessions on several clocks.** A free Monopoly GO! session lasts about 5 to 15 minutes before the dice run out, and then it ends naturally. The reasons to return run on different timers: an 8-hour free gift, a daily Quick Wins reset and weekly meters. Capybara Go! has a 5-hour free energy pack (assumption: paywalled snippet). Scopely reports more than 3 opens a day per player. It also says over 70% of daily players play every day of the week.
5. **Feel comes first.** Sound, timing and one-thumb play carry these games. Android Central says Monopoly GO!'s "sound design is where the game really shines" and calls its landmark hits and cash bursts "extremely satisfying." Card Guardians, the game closest to ours, is the warning. Common Sense Media says cards "can be dealt somewhat slowly," that the monsters "don't show much of a reaction to attacks," and that playing a card "can lag." Third-party revenue estimates for it are modest and conflicting. Claims that its developer has shipped repeated speed-up patches are **(assumption)**.

**What this means for us.** Dojo Deckbuilder already has the deep parts: a real deckbuilder, a roguelite Ladder, collections, offline pay, and Auto with speed controls. What we lack is the **first** bullet: a core moment that feels fast, clear and good under one thumb. The game map shows the gap (figures not re-checked, see caveat 2). A hand-played bout takes about 7 minutes. The phone mat scores 3.5 out of 5. The standing card covers 59% of the hand. Locked cards say only "LOCKED." Fix the feel and add a few well-placed choices, and the systems we already have will start to pull.

---

## 2. Each game on one page

### Monopoly GO! (Scopely, worldwide launch 11 April 2023)

**Why it hooks you.** It is a Coin Master-style slot machine wearing the most familiar board game on earth. You press one big button, two dice roll, your token moves, and the tile pays out. In Sensor Tower's sample, about half the landings were plain money tiles and half were special tiles, mini-games or modifiers. Every roll is a small bet. A never-ending stream of overlapping events turns each roll into progress on several goals at once. It reached $1B in about 7 months (PocketGamer.biz, Naavik). It then reached $6B in lifetime in-app revenue in 1,275 days, the fastest of any game (Sensor Tower, Jan 2026).

**The mechanics that matter most**
- **Dice as energy, refilled every hour up to a cap.** Each roll costs dice. Dice come back hourly but stop once the cap is full, so staying away "wastes" them, and that pulls you back before the cap fills. Guides report about 5 dice an hour and a cap of 30 at the start. Scopely has not published official numbers. Games Alchemy (Aug 2025) calls dice "the core heartbeat" and "the bottleneck."
- **The roll multiplier.** You can bet ×2, ×5, ×50 or more dice on one roll, and the payout is multiplied by the same amount. This is the "bet max" lever. It gives players an illusion of skill when they time a big bet before a special tile. It also burns dice faster (Sensor Tower Deconstructions, Dec 2025).
- **Stacked live events that feed each other.** One snapshot counted 25 events running at once, and 57% of them lasted 1 to 2 days. The rewards from one event give you a head start in the next. Events supply "more than 50% of free resources" (PocketGamer.biz / Fomina, Nov 2023; Games Alchemy).
- **Sticker albums with near misses.** Seasonal sets hold 9 stickers each. In Sensor Tower's sample, about 78% of orange packs dropped only tier 1–2 stickers. A set stuck at 8 of 9 is a built-in near miss.

**What players hate**
- Dice run short as you progress. One App Store review says it is "fun until you get high up on the board."
- Events get more expensive. One trader once finished a partner event "in under 5,000 dice" and recently "spent 20,000 dice without finishing" (r/MonopolyGoTrading).
- Offer pop-ups come "2 in a row, sometimes 3-4 in a row," and "Closing out these ads ... is half the tapping you'll do" (Android Central).
- Players believe it is rigged. Scopely answered with a design review of its random number generator by Trail of Bits. The review "found no evidence that the output of the PRNG is biased to reduce player rewards." The tuning lives in the payout tables and event design, not in loaded dice.
- "There's no impactful choice in Monopoly GO!" (Android Central).

### Capybara Go! (HABBY, soft launch Sep 2024, worldwide Nov 2024)

**Why it hooks you.** One button moves you on one "day." Each tap shows a short, funny text scene: a gamble, a fight-or-flee battle, or an Angel or Demon trade. Every battle win levels you up and offers a pick of 1 of 3 skills. Chapter 1 is 60 days, with strong enemies on days 25 and 40 and a boss on day 60. Other adventures run "30-60 days." Losing sends you back to day 1, but the gold and loot still buy permanent upgrades. Wrapped around all this is a meme capybara mascot ("Don't worry, Be capy!"). The draft also claimed the most common words in Korean reviews were "capybara" and "cute" **(assumption)**. The game passed $100M gross on 2 February 2025, about 2.5 months after the worldwide rollout. That figure excludes ad revenue (AppMagic via PocketGamer.biz).

**The mechanics that matter most**
- **Pick 1 of 3 skills after each level-up.** Skills combine into builds. For example, War Veteran gives +15% attack a round and stacks with Battle-Hardened's damage reduction. One reviewer won a fight with a single 492-damage hit (m-s-y). An App Store review: "love the RNG you get from each run and how you can synergise your skills."
- **Fixed walls inside each run.** One reviewer lost to the day-40 enemy twice, upgraded Talents and won on the third try (m-s-y). The near miss is easy to see, and so is the fix.
- **A lost run still pays.** Gold and loot feed Talents, six gear slots, Pets, Mounts, Artifacts and Guild Tech. A UA case study says the game launched with seven progression vectors, compared with one for HABBY's Survivor.io. That case study was seen only as a search snippet.
- **Energy that overflows into an inbox.** Each attempt costs 5 energy. **(assumption: paywalled, unverified Appservatory snippet)** Extra regen is banked in the inbox for up to 6 days. After a long absence, the analyst found 249 energy waiting, "nearly 50 runs."

**What players hate**
- The App Store review "the amount of energy you can have is super limited" is verified.
- The draft listed further complaints, all **(assumption)**: they come from a research section cut off before review. They were:
  - Pay-to-win later ("watch a million ads or pay to win to past a chapter").
  - Level gating that means you "grind for hours or pay up."
  - A UI "cluttered by in-game ads and shop icons."
  - Punch sounds that "repeat a lot and get old quickly."
  - No auto mode for the story. This one sits oddly with the verified fact that battles are automatic and skippable.
- The age rating lists loot boxes, and guides recommend hoarding 10K–50K gems for timed growth events. This is the "buy the gap" setup we will not copy.

### Rogue Legend (PocketHaven Games)

**Which game this is.** This is "Rogue Legend - Roguelike RPG" on the App Store (id6754965520), sold by PocketHaven Games Ltd. It is not the PC platformer *Rogue Legacy* or any other similar-sounding title. 36Kr, republishing Baijing Chuhai, describes PocketHaven as an Israeli studio founded around 2024. AppMagic first detected the game on 20 November 2025, and its revenue grew fast from March 2026, so "2026" is its breakout year rather than its launch year. Almost everything known about its design comes from that one 36Kr article and the App Store page. Treat it as a single-source case.

**Why it hooks you.** It combines the two ideas above. You tap a dice button and your character moves around a Monopoly-style board. The square you land on gives you one of three things:
- an enemy fight;
- an RPG-style buff or debuff;
- a Blackjack- or slot-style side game.

A shop on the board is **(assumption)**. After each win you pick 1 of 3 upgrades. Battles are sped up and partly idle. 2× speed is included and 4× is paid. A full run takes about 10 minutes **(assumption: no source found)**. PocketHaven's earlier games "none of them achieved remarkable results." AppMagic estimates that Rogue Legend's revenue after store fees passed $3M in September 2026 (36Kr). AppGoblin's estimate is far lower, so the figures conflict.

**The mechanics that matter most**
- **A dice tap as the slot lever.** 36Kr says the dice button works like a slot lever, "doubling the randomness" on top of the skill draft.
- **A 3-choose-1 pick after every fight.** The draft quoted an App Store review, "Every time I play I see new skills... all the skills interact and build on each other" **(assumption)**.
- **Speed as comfort, then as a product.** A monthly VIP subscription unlocks 4× speed, gives daily Gems and raises the stamina cap (36Kr). The draft quoted a review, "$8 dollars monthly just to play at regular speed" **(assumption)**.
- **A $9.99 Lifetime Ad-Free Card.** It permanently removes the rewarded-ad links and gives free gems and daily rewards (36Kr). The claim that it is the main first purchase is **(assumption)**.
- **A stamina gate.** Gems buy stamina (36Kr). A recent App Store review says "Completing all the tasks of an event won't get you enough energy to play the event," and calls the game "getting greedy" (Dec 2026).

**What players hate**
- The energy gate, and events that feel greedy. Both are verified in App Store reviews, as is "I've spent a few hundred bucks ... and I'm not getting what I should."
- The draft listed further complaints, all **(assumption)**:
  - offers coming "like 7 at a time" after fights;
  - events that need $15 to $40 to finish;
  - "rigged" dice that land on the jail corner more than the gold chest;
  - gems spent without a confirmation step;
  - accounts lost on a phone change;
  - recent US reviews averaging 3.0.
- The App Store currently shows **4.9 from 9.7K ratings** and lists "Contains Loot Boxes" and advertising.

### Card Guardians (Tapps Games)

**Why it matters to us.** This is our closest relative, a deck-building roguelike card game on a phone (Pocket Gamer; App Store id1566663161). The draft described several structural features, all **(assumption)** because the research section was cut off:
- a card draft after each win;
- a choice of path and a boss at the end of each region;
- an Archero-style gear layer with gold levelling, 4-copy merges, set bonuses and chests;
- about 2.7M Android installs;
- updates since 2021.

App Store ratings are in the mid-4s: 4.7 from 2.2K ratings on one storefront, and AppGoblin shows about 4.66. Revenue estimates conflict. One tracker shows about $30K a month and AppGoblin shows under $10K a month. Both are modelled, so treat its success as real but modest and unverified.

**The mechanics that matter most**
- **A gentle start.** Common Sense Media: "Clear instructions and a thorough tutorial make starting to play simple." A new-player event in version 4.1.0 is **(assumption)**.
- **Optional ads and small purchases.** Common Sense Media notes an optional ad that revives you with half HP, and packages at $5.99 or $7.99 that are "not necessary to play."
- The draft also listed:
  - a draft that gives "one more run to try this build";
  - a gear meta that persists between runs;
  - mid-run auto-save;
  - "pick the game up and drop it easily";
  - "works offline even for a bit."

  All of these are **(assumption)**.

**What players hate**
- **Slow and static fights** (Common Sense Media). Cards "can be dealt somewhat slowly," monsters "don't show much of a reaction to attacks," and putting a card into play "can lag." This is the lesson that matters most to us.
- The draft also listed:
  - gear beating the deck ("Can't win a fight? It's probably not your deck...");
  - no permanent deck editor as the most requested feature;
  - post-battle ads at launch that felt "effectively forced."

  All three are **(assumption)**. The last sits oddly with Common Sense Media describing the revive ad as optional.

**The lesson for us.** Keep the deck as the thing that wins fights. Make the fight feel alive.

---

## 3. The common pattern: eight shared principles, and the honest psychology

| # | Principle | Where it shows up | The psychology, stated honestly |
|---|---|---|---|
| P1 | **One-tap core action with an instant, juicy, variable payoff** | Dice roll (MGO, Rogue Legend), Next Day (Capybara). Card Guardians is the slow counterexample. | **Variable-ratio reward**, the schedule slot machines use. You can't predict the next payout, so each tap carries a small spike of anticipation. It is one of the most persistent reinforcement schedules in behavioural research, and one of the easiest to abuse. |
| P2 | **A small real choice at key moments** | Pick 1 of 3 (Capybara, Rogue Legend); the bet size (MGO) | **Agency and competence**: players feel clever about a build. Where the choice is thin, as with MGO's multiplier, reviewers notice and complain. |
| P3 | **Losing still moves a bar, and near misses are visible** | The day-40 wall; gold and gear from lost runs; sticker sets at 8 of 9; pity meters | **The goal-gradient effect** (you push harder near a finish line) and the **near-miss effect** ("Almost winning feels closer to winning than to losing", Sensor Tower). Fair when the near miss is real. Predatory when it is staged. |
| P4 | **A short session with a natural end and a reason to come back** | MGO's 5–15 minutes of dice; timers at 5 h (Capybara, assumption), 8 h, daily and weekly | **Appointment play and habit**: several small timers make several small visits. The dark version is the regen cap that "punishes staying away" (loss aversion). |
| P5 | **Something is waiting when you return** | Dice regen, AFK rewards, an overflow inbox (assumption), a newsfeed | **The endowment effect**: a pile with your name on it feels like yours already. Capybara's inbox does this kindly. MGO's full cap does it with guilt. |
| P6 | **Constant visible progress and collection sets** | Net Worth and a level screen that previews every reward; combat power in the millions; albums; gear merge | **The Zeigarnik effect** (unfinished sets nag at you) and **endowed progress** (a bar that starts part-filled feels closer). |
| P7 | **Time-limited goals that chain into each other** | MGO's 25 overlapping events; Capybara's 7-Day Carnival (it runs 14 days, with new tasks on days 1–7) | **Novelty plus fear of missing out.** Healthy as fresh variety. Predatory with short timers and a "buy the gap" at the deadline. |
| P8 | **Auto-play and speed, with the player stepping in for the big moments** | Skippable auto battles (Capybara), 2×/4× speed (Rogue Legend), hold GO to keep rolling (MGO) | **Flow**: friction is removed so that only the fun decisions remain. When speed is sold, as in Rogue Legend, the same lever becomes a tax on your time. |

One principle we deliberately leave out is **social obligation**. Partner events, team races and guilds make you feel you'll let friends down. Backing Partners raised Monopoly GO! revenue by 34% (Sensor Tower), so it clearly works. But it runs on guilt and needs servers, and Dojo Deckbuilder is single player.

These are the same psychological tools whether a game delights or exploits. The line is simple. **Does the player get a fair, known deal, and can they put the game down without losing anything?** Our engine uses only seeded, deterministic randomness, and the repository is meant to be open. That gives us an honest answer to the "it's rigged" fear that Monopoly GO! faces (and, per unverified complaints, Rogue Legend too). The answer only counts if a player can actually see the seed and replay it, so that has to be built into the UI.

---

## 4. Where Dojo Deckbuilder stands against each principle

*All evidence in this table comes from the game map and was not re-checked in review (see caveat 2).*

| Principle | Rating | Evidence from the map |
|---|---|---|
| **P1 One-tap core with an instant, juicy payoff** | **Weak** on the mat; **Fair** in the Ladder reel | See the list after this table. |
| **P2 A small real choice at key moments** | **Strong in the rules, hidden in play** | The Market, zones and Belts give real depth. The Ladder has boon, event, supply and vending stops. But Auto-continue ("Standing Orders") makes **every** choice for you as a pure function of the orders, so a chained run can pass with no decision at all. Whether Ladder boons are shown as a "pick 1 of 3" is **(assumption)**. |
| **P3 Losing pays; near misses are visible** | **Fair design, weak presentation** | A loss by hand pays 40 Merit plus a Ticket Stub. A run pays 50 per floor. But an auto-bout pays **5 to 19 Merit**, of which about 7 counts toward the level. The owner's complaint was "7 Merit from an auto battle." The pay is fair per minute by design (AR-4), but each stamp *looks* like nothing. |
| **P4 A short session with a reason to come back** | **Weak** | "There are no natural 1–2 minute hand-played units except Kata and Orientation." A full Quick Duel by hand doesn't fit in 5 minutes. The reasons to return are good: Daily Bout, Job Board, Quarterly Review, Office Pool, a local reminder and an app badge. |
| **P5 Something is waiting when you return** | **Strong** | Sparring reports (1 an hour, up to 24), the Paid Time Off bank (up to 720) and the "While you were out" sheet. This is the kind version of the Capybara inbox. |
| **P6 Visible progress and collections** | **Strong systems, confusing to read** | 30 Clearance Levels with rewards at every quarter, 9 booster series, foils, a binder, the Personnel Track and Gold Stars. But the **Field Manual needs 27 terms** to explain the currencies. "Petty Cash" means two different things. Merit is split into "counted" and "Merit only." The first pack in session one is built but switched off. |
| **P7 Time-limited goals** | **Fair, and deliberately gentle** | Daily Bout with its streak and card, Job Board, Daily Climb, Night Shift, weekly Quarterly Review milestones, Office Pool, Weekly Incident. There is no chain of goals leading from one event into the next. That is fine: we should not build MGO's 25-event pile. |
| **P8 Auto-play with stepping in** | **Strong, and ahead of the field** | See the list after this table. |
| *Social obligation* | Missing, on purpose | Fight a Friend only, by pass-and-play or postcard. That is correct for a free, single-player game. |
| **Trust** | **At risk from two bugs** | "Play skips the game choice": any kept match reopens the mat. "Story Auto finish": the board keeps offering a bout that is already done. Both are briefed but not landed. |

**P1 evidence**
- A hand-played bout takes about 7 minutes.
- Mobile truth averages **3.5 out of 5** over 32 routes. 14 routes sit below 4, including mat-start, mat-selected and mat-attack.
- While a card stands, it covers about **59% of the hand**. Neighbouring cards keep about a 14×14px tap target (`phone-mat.css:668`).
- A tap on the standing card plays it, with no reading step. Nothing outside the stand puts the card back.
- Locked cards say only "LOCKED: an effect stops you playing this right now."
- The Combo warning sits in a tooltip that touch screens never show.
- Haptics fire on ceremonies and the hand fan, but not on the moment a card lands or a hit connects **(assumption)**: no such cue appears in the map's list of haptic call sites.

**P8 evidence**
- Watched and unwatched Auto.
- A reel with Step, 1×, 2× and 4×, all **free**, unlike Rogue Legend.
- A split stage with Take over and "Fight the next bout myself."
- A reload that resumes the bout.

What's missing is a reason to step in at the right moment.

**In one line:** the back end of our loop (progress, collections, offline, Auto) matches these games or beats them. The front end (the tap, the turn, reading the screen) is where they beat us.

---

## 5. THE PLAN: 12 proposals, ranked by impact divided by effort

Sizes are **(assumption)**: **S** is about 1 to 3 days for one lane, **M** about a week, **L** several weeks.

Rules for every item:
- **(assumption)** The game has no analytics server, and adding a paid one is off the table. "Measure" therefore means the mobile rescore, scripted playtests, and local-only counters we can read in a debug panel.
- Every item must pass the project rules:
  - light and dark mode designed and checked separately, including the brass, ink and ember accents each item adds;
  - 44px touch targets;
  - visible focus;
  - reduced motion honoured (no pops, shimmer or tick-ups when requested);
  - haptics guarded and never the only feedback;
  - no accidental green;
  - `npm run build` and `npm test`.
- Any new rules logic goes into canonical JSON plus a generic engine resolver. Nothing branches on a card ID or name, and nothing goes into `app/playtest.tsx`.
- Items marked **(owner decision)** touch rules, engine contracts or economy data and need your approval under the Phase 1 boundary.

### 1. A turn you can read with one thumb (mat-clunky PR 1, the standing card)
- **What the player feels:**
  - You tap a card in your hand. It lifts above the fan, not on top of it, and the rest of your hand stays whole and readable.
  - Playable cards carry a small ink mark. Cards you can't play yet carry a "NOT NOW" tab, so colour isn't the only signal.
  - A tap on the lifted card shows what it does, and a clear "Play" control plays it.
  - A tap anywhere else drops the card back into your hand with a soft paper slide, which becomes an instant return under reduced motion.
- **Builds on:** `phone-mat.css`, `phone-hand-fan.tsx`, `hand-layouts.ts`. This is also the Design Lab pattern AGENTS.md asks us to revisit, "one card upright, the hand fanned behind." Test it for touch, keyboard, focus and reduced motion.
- **Size:** S–M (already briefed). **Lane:** Mobile.
- **How we measure:**
  - mat-selected and mat-attack rescore at 4 or above in both themes;
  - zero mis-plays in a scripted 10-turn playtest;
  - neighbouring cards keep a tap target of 44px or larger.

### 2. Every "no" says why (mat-clunky PRs 2 and 3: Bad Habit pick and locked Attacks)
- **What the player feels:**
  - Your Attack card says "STAPLED HIGH" instead of "LOCKED."
  - A one-line notice reads "Karen's Combo: no more Attacks this turn," and the fight log records it.
  - If you hold two Bad Habits, each copy can be discarded. A brass chip offers "Discard a Bad Habit · +1 Focus," using the existing rule and cost, not a new one.
  - You never stare at a dead hand wondering whether the game is broken.
- **Builds on:** `why-not.mjs`, `content/why-chips.json`, `phone-decisions.ts`, `HAND_PRIORITY`, and `badHabitActions` in `engine/game-base.mjs`. The `badHabitActions` part is a contract change, one action per copy: **(owner decision)**, because it touches engine behaviour. The why-chip wording must come from the structured effect that blocks the card, never from a lookup keyed by card or effect name.
- **Size:** S + S. **Lane:** Bug hunt (engine contract) with Mobile (chips).
- **How we measure:**
  - in a playtest, players can say why a card is locked 9 times out of 10;
  - no generic "LOCKED" chip appears in a 20-bout simulator sweep;
  - engine tests pass with the per-copy Bad Habit action.

### 3. Fix the two trust bugs (Play skips the choice; Story Auto finish)
- **What the player feels:**
  - After "Fight the Dummy," then Back, then PLAY, you see "Pick a game," with a row on top: "Your match is waiting · Resume."
  - A Story bout you left on Auto is ticked off on the board as soon as it finishes, without a reload.
- **Builds on:** the briefs already carry `.patch` files. One adds `app/play/play-opening.ts` and a `#play/resume` route. The other adds `app/story/story-bout-return.ts`, which listens for `AUTO_FINISHED_EVENT`.
- **Size:** S. **Lane:** Bug hunt.
- **How we measure:** Both reproduction steps in the briefs pass. Cancel never strands a kept match.

### 4. The shift paycheck: auto pay shown as one honest, satisfying total
- **What the player feels:**
  - Auto-continue runs four bouts. Instead of four tiny "+7" stamps, a running tally ticks up on the control bar. Under reduced motion it updates in place.
  - When the chain stops, one paycheck slides in with a stamp and a register sound from Paper Foley: "Shift total: 61 Merit · 3 floors · Clearance L9 is 40% → 52%." If Foley has no register sound among its existing cues, reuse the closest stamp sound rather than commission one.
  - The number is the same as today. The moment is much better, because the bar visibly moves.
- **Builds on:** the Ladder auto-continue split stage (`ladder-chain-split.tsx`), `ladder-merit-stamp.ts`, `level-meter.tsx`, the payroll stamp and its haptic. Presentation only: **no change to `meritShare` or the Timesheet.**
- **Size:** S. **Lane:** Economy (wording) with Ladder.
- **How we measure:**
  - the owner's "7 Merit" complaint is closed;
  - in a playtest, players can say how much a chain earned and what it moved;
  - tests confirm payroll numbers in `engine/economy` are unchanged.

### 5. One goal always in view on Home
- **What the player feels:**
  - Under the main Home button sits a single line with a progress bar, for example "2 wins to your next Gold Star," "Series 3: 41 of 45 cards" or "Quarterly Review: 18 damage to the 60 milestone."
  - It always shows the **nearest** real reward, never a made-up one. Tap it and you go straight there.
  - A "what's ahead" view lists the next few rewards in order. This follows Monopoly GO!'s level screen, which previews every upcoming reward.
- **Builds on:** the `content/packs.json` level-track quarters, series completion, the Gold Star `sources`, the Personnel Track, Quarterly milestones, `home-lead.ts`.
- **Size:** S–M. **Lane:** Gold Stars (choosing the goal) with Screens.
- **How we measure:**
  - a local counter of goal-line taps per session;
  - in a playtest, a returning player can name their next reward without opening a menu.

### 6. Feel budget for the core action: every play lands
- **What the player feels:**
  - A card hits the zone with a short paper "slap" from Foley. Use two or three variants so it doesn't get old; repetitive combat sounds are a reported Capybara complaint **(assumption)**.
  - A 10 ms haptic tick fires, guarded and off in the quiet setting.
  - A damage number scales with the size of the hit. It is static under reduced motion.
  - The defender flinches, using an existing fighter pose. Whether the 32-pose set includes a usable flinch pose is **(assumption)**; if it doesn't, use a two-frame offset of the existing hit pose and add no new art.
  - The whole turn resolves in about 1.5 seconds at 1×, and the result shows within 100 ms of the tap.
  - Ending the turn is one thumb-reach button at the bottom.
- **Builds on:** `app/ui/paper-foley.ts` (27 sounds), `app/mat/foley-cues.ts`, `app/ui/haptics.ts`, the existing fighter sprites, the HP ghost, the K.O. beat.
- **Size:** M. **Lane:** Mobile.
- **How we measure:**
  - tap-to-feedback time of 100 ms or less on a mid-range phone;
  - mobile rescore for the mat routes at 4 or above in **both** themes;
  - hand-played bout length down from about 7 minutes. **(assumption)** About 5 minutes is reachable through pacing alone, without changing rules.

### 7. "Finish it": take the knockout yourself
- **What the player feels:**
  - An auto reel is playing. The rival drops to 4 HP, and your hand holds the cards to finish them.
  - The reel pauses on a brass prompt: "Knockout on the table. Finish it?" One tap puts you on the mat for that one turn.
  - You play the finishing card, the K.O. beat hits, and a "Closed it yourself" stamp lands. It is a 30-second hand-played moment inside a 1-minute reel.
  - The prompt has no countdown. "Let it play" is an equal button, and a Standing Orders setting turns the prompts off. Nothing is lost either way, and no timer pressures players who need more time.
- **Builds on:** the Ladder auto-continue "Take over" control, the K.O. beat, and a generic engine query, "is a knockout available this turn?" The query lives in `engine/` and is not card-specific. Reusing the Kata Problems find-the-knockout validator for it is **(assumption)**.
- **Size:** M. **Lane:** Ladder.
- **How we measure:**
  - a local counter of the share of auto chains with at least one "Finish it";
  - sessions that include a hand-played moment.

  Whether the finishing turn pays at the hand-played rate is an **(owner decision)**, because it touches Timesheet weights.

### 8. "Your call" stops in Standing Orders
- **What the player feels:**
  - Auto-continue stops at the same stops as now, but halts at the one that shapes your run, the boon.
  - The boon choices fan up as cards, and you pick one with a thumb. Then the chain carries on.
  - A Standing Orders switch reads "Ask me on boons: on / off," so players who want pure Auto keep it.
- **Builds on:** `app/ladder/ladder-orders.ts`, `use-auto-continue.ts`, the boon stop, the hand-fan component from proposal 1.
- **Size:** M. **Lane:** Ladder.
- **How we measure:**
  - the share of runs with at least one hand pick;
  - a run completion rate that is unchanged or better;
  - playtesters say runs feel "like mine."

  **(assumption)** Whether boons already offer a pick of 3 needs checking in `content/field-test.json`. If they don't, showing three would be a rules change and an **(owner decision)**.

### 9. Turn on the first pack in session one
- **What the player feels:**
  - You beat the Crash Test Dummy, the welcome Merit stamps in, and a paper bag drops.
  - You tear it open with a guarded haptic rip, and five cards flip over with a shimmer that is off under reduced motion.
  - One of them is the card you'll try in your next fight.
- **Builds on:** `boosterRules.firstPack` (built, `enabled: false`), `pack-ceremony.tsx`, `paper-bag.tsx`.
- **Size:** S. **Lane:** Economy. **(Owner decision)**, because it flips an economy setting.
- **How we measure:**
  - the share of new players who open a pack in session one;
  - second-session return in playtests;
  - the economy simulator shows L1–L5 pacing unchanged or within the AE limits.

### 10. One page for money and names
- **What the player feels:**
  - A single "Pay stub" sheet shows what you have and what each thing is for, one line each.
  - "Petty Cash" means one thing only.
  - "Merit only" becomes plain words, for example "Merit (not toward your level)" **(assumption)**.
  - The Field Manual drops from 27 terms toward about 15.
- **Builds on:** `content/field-manual.json`, `career-payroll.tsx`, `timesheet-words.ts`. Words and screens only, with no engine changes.
- **Size:** M. **Lane:** Screens with Economy. **(Owner decision)** on the new names.
- **How we measure:**
  - the term count in the Field Manual;
  - in a playtest, players can explain each currency in one sentence.

### 11. The weekly page for the Daily Bout cards
- **What the player feels:**
  - Each Daily Bout card you earn slots into a binder page for the week: seven pockets with paper tape.
  - Fill five of seven and the page gets a brass "Certified" stamp and a Foil Sheet.
  - Missed a day? The page still certifies at five, so there is no streak-loss panic.
  - The missed card is not gone forever, because it comes back in the 1,022-day rotation. That is years away, so say so plainly rather than promise it "returns soon."
- **Builds on:** `content/daily-bout.json`, `daily-bout-rotation.json`, `daily-store.ts`, the binder, Foil Sheets.
- **Size:** M. **Lane:** Economy with Screens. **(Owner decision)** on the reward.
- **How we measure:**
  - Daily Bout days played per week, from local counters;
  - the streak-loss complaint rate in playtests.

### 12. Quarterly Review coaching as a real choice
- **What the player feels:**
  - It is round 3 against the Regional Manager. The watched reel pauses, and the coaching calls fan up as cards ("Go High," "Hold the Line," "Spend it all" …).
  - You pick one, and the damage meter moves toward the next milestone notch (20, 40, 60, 90, 120). Each notch is drawn on the bar ahead of time.
- **Builds on:** `content/quarterly-review.json`, the 4 coaching calls, `quarterly-*.tsx`, the card fan. Show all 4 calls, or explain in the brief why only 3 are offered. If coaching is not already a player choice in the rules, this is an **(owner decision)**.
- **Size:** S–M. **Lane:** L15.
- **How we measure:**
  - attempts used per week;
  - the share of players reaching the 60 milestone.

*Story, the next step after these 12.* Keep the Casebook rebuild rule: three on-screen questions and at most one new proper noun per case. Aim each case at "one sitting on Autopilot," about 6 minutes, ending on the "Next case" hand-off. **Size:** L. **Lane:** Story. It is not ranked above because it is already in progress and large.

### Gaps the research flags that the plan should also cover
- **The first five minutes.** Monopoly GO! teaches by doing, with near-zero onboarding friction. Capybara Go! times its 7-Day Carnival to the first week. Common Sense Media praises Card Guardians' tutorial. Proposal 9 covers the first pack, but nothing covers how quickly a new player reaches a satisfying first hand-played win. Check that Orientation and the Dummy bout get there in a couple of minutes, one-thumbed, in both themes.
- **Tone as a hook.** Capybara's funny text vignettes and meme mascot, and Monopoly GO!'s "playfulness and mischief," carry real weight. Paper-Fu's office comedy is our equivalent. It should show up in the moments above: the paycheck, the "STAPLED HIGH" tab, the "Closed it yourself" stamp. Card copy itself waits until after Phase 1.
- **Honest guarantees on packs.** Capybara Go! shows a pity meter that turns each miss into progress toward a guarantee. The fair version for us is a visible statement of what a booster can contain, plus any guarantee the economy already has. Adding a new guarantee is an **(owner decision)**.
- **Not losing your save.** Lost accounts on phone changes are a reported Rogue Legend complaint **(assumption)**. Without a server, a local save that can't be moved between devices is a trust risk. Whether Dojo Deckbuilder has an export/import path is **(assumption)** and should be checked.

---

## 6. What we will NOT copy, and why

- **No energy or stamina gate on play.** Dice caps (Monopoly GO!), 5-energy runs (Capybara Go!) and stamina bought with gems (Rogue Legend) draw the sharpest complaints in the three games we could verify: "super limited," "won't get you enough energy to play the event." You can always play Dojo Deckbuilder. The daily limit applies only to *earning without the player* (the Timesheet), and it should stay framed as pay, never as "you wasted it."
- **No buying power, no paid currency, no loot boxes for money.** Monopoly GO!, Capybara Go! and Rogue Legend all list loot boxes in their store ratings. In our game the deck and the player's decisions win fights. The Personnel Track stays bounded: a fully upgraded fighter wins no more than about 85% against an un-upgraded one (owner-approved tuning, Dec 18).
- **No offer pop-ups, no "buy the gap" deadlines, no timers that punish.** Monopoly GO! shows "2 in a row, sometimes 3-4." Capybara's guides tell players to hoard gems for deadline events. We have nothing to sell, and we should never imitate the pressure for its own sake.
- **No paid speed.** Rogue Legend puts 4× speed behind a monthly VIP subscription (36Kr). Our 1×, 2× and 4× stay free.
- **No staged near misses or hidden odds.** If a screen shows odds, they are the true odds. Our engine uses seeded, deterministic randomness, and the Field Manual can say so. If we also let a player see and replay a bout's seed, "it's rigged" becomes "check it yourself."
- **No social obligation.** We have no partners, teams or guilds who drain you or guilt you. The game is single player, with no server costs.
- **No paid services or big art jobs.** We can't afford licensed tie-ins, 30-sprite skins or celebrity ads, and we don't need them. Every proposal above reuses Paper Foley, existing sprites, existing ceremonies and existing content.
- **No borrowed content.** We take principles, not names, characters, art or levels. Our versions are "Finish it," "Your call" and the "Shift paycheck," built from Paper-Fu's own tape, stamps and office props.
- **Keep the player's trust above any metric.** Rogue Legend still shows 4.9 lifetime on the App Store, but its recent reviews already read "it's getting greedy" and "I'm not getting what I should." That is what happens when a sticky loop is squeezed. Our pitch is the opposite: free, fair, and it respects your time.

---

## 7. The first 3 things to build this week

1. **The readable turn: mat-clunky PR 1, the standing card** (proposal 1, Mobile lane). It is the single biggest reason the game "doesn't feel mobile," and it is fully briefed. Check it in light and dark, on phone and tablet, with touch, keyboard and reduced motion.
2. **Every "no" says why: mat-clunky PRs 2 and 3** (proposal 2, Bug hunt with Mobile). A hand that won't play and won't say why is the purest form of "clunky." These are two small, briefed changes. One is an engine contract fix covered by tests, and it needs your sign-off first.
3. **The shift paycheck** (proposal 4, Economy with Ladder). It answers the owner's "7 Merit from an auto battle" directly, in presentation only, with no change to the pay rules.

**Ride-along if the Bug hunt lane has spare hours:** the two trust bugs (proposal 3). Both briefs already carry patches.

---

## Review notes (what this revision changed)

**(a) Unsupported or misstated claims.** All of the following are corrected or marked **(assumption)**:
- *Card Guardians.* "Show little reaction to attacks" was a misquote; the source says "don't show much of a reaction". Both it and "snail's pace" are from one Common Sense Media review, not "reviewers." The repeated speed-up patches, the install count, the gear and draft details, and all player-review quotes could not be traced.
- *Monopoly GO! wording.* "No impactful choice" and the sound praise each come from one Android Central review. Trail of Bits reviewed the RNG design and found no evidence of bias; that is narrower than "independent audit found it fair". "Daily Treats every 4th day" had been turned into a 4-hour timer.
- *Capybara Go!.* The 60 days and the walls on days 25, 40 and 60 are Chapter 1 only. The $100M timing is about 2.5 months and excludes ads. The Korean "cute" words and all five player complaints could not be traced.
- *Rogue Legend.* "Ring board" is a Monopoly-style board. The 10-minute run, the shop tiles, the "keeps the ad rewards" and "main first purchase" claims, every review quote except two, and the 3.0 recent rating could not be traced. The draft said all four games have energy gates; that is verified for three.
- *Psychology.* "Strongest habit-builder known" was overstated and has been softened.

**(b) Constraint fit.** No proposal needs paid services, new skins, a server or a predatory hook. The fixes:
- Proposal 2's per-copy Bad Habit action is an engine contract change, so it is now an owner decision. Its why-chips must be generic, not keyed by card.
- Proposal 7's knockout check belongs in `engine/`. Its timed auto-dismiss is replaced by an untimed, equal-weight choice.
- Proposal 6's flinch must reuse existing poses. Proposal 4's register sound must come from existing Foley.
- Proposals 8 and 12 become owner decisions if they change how many options the rules offer.
- Reduced-motion and dark-mode notes were added to each animated item.

**(c) Missing.** A new "Gaps" list was added: first-session speed to a satisfying win, tone and humour as a hook, honest pack contents and guarantees, and save portability without a server. Monopoly GO!'s reward-preview screen was folded into proposal 5.

**(d) Rogue Legend identity.** The draft never said which game it meant and gave "2026" as if it were the launch year. The identity is now pinned down: App Store id6754965520, PocketHaven Games Ltd (Israel), tracked since November 2025, breakout in 2026. It is flagged as a single-source case that is easy to confuse with *Rogue Legacy*.

**Map not re-verified.** Commit `90983770` is not reachable from the review checkout, so every map figure and path in sections 1, 4 and 5 still needs a check against that commit.

---

## Sources

- Scopely, "Reflecting on the journey of MONOPOLY GO!": https://www.scopely.com/en/news/reflecting-on-the-journey-of-monopoly-go
- PocketGamer.biz, Maietti interview (Jun 2023): https://www.pocketgamer.biz/interview/81810/making-of-how-monopoly-go-became-the-1-mobile-board-game-in-the-world/
- PocketGamer.biz / Fomina, live-ops strategy (Nov 2023): https://www.pocketgamer.biz/feature/82961/decoding-the-live-ops-strategy-of-monopoly-go/
- PocketGamer.biz / Kurskaya, deconstruction at $2B (Mar 2024): https://www.pocketgamer.biz/feature/82065/under-the-hood-deconstructing-monopoly-go-as-it-passes-2-billion-in-revenue/
- Sensor Tower, Monopoly GO! revenue milestone: https://sensortower.com/blog/monopoly-go-app-revenue-milestone
- Sensor Tower Deconstructions, "Why Chance-Based Mechanics Keep Us Hooked" (Dec 2025): https://investgame.net/wp-content/uploads/2025/12/2025-12-17-STChanceBasedMonopolyGO.pdf
- Games Alchemy, Monopoly GO! deconstruction (Aug 2025): https://gamesalchemy.substack.com/p/54-deconstructing-monopoly-go-through
- Naavik, Monopoly GO! KPIs: https://naavik.co/digest/monopoly-go-kpis/
- Android Central, Monopoly GO! review: https://www.androidcentral.com/gaming/android-games/monopoly-go-review
- Trail of Bits, Monopoly GO! PRNG case study: https://resources.trailofbits.com/hubfs/Case%20studies/trailofbits-20250605-monopolygo-casestudy.pdf
- r/MonopolyGoTrading thread (event cost quote): https://axebps-redlib.hf.space/r/MonopolyGoTrading/comments/1doiymq/screw_this_event/ladzklf/?context=3
- Capybara Go! on the App Store (SG): https://apps.apple.com/sg/app/capybara-go/id6596787726
- m-s-y, Capybara Go! review: https://m-s-y.com/en/app/review/capybara-go/
- Theria Games, Capybara Go! skills and beginner guides: https://theriagames.com/capybara-go/guides/ultimate-guide-to-capybara-go-skills and https://theriagames.com/capybara-go/guides/beginners
- Theria Games, 7-Day Carnival: https://theriagames.com/capybara-go/guides/7-day-carnival-event
- Appservatory, Capybara Go! case study (teaser only): https://appservatory.com/case-studies/capybara-go/
- 36Kr (via Baijing Chuhai), Rogue Legend and PocketHaven: https://eu.36kr.com/en/p/4011573673660551
- Rogue Legend - Roguelike RPG on the App Store: https://apps.apple.com/us/app/id6754965520
- AppGoblin, Rogue Legend: https://appgoblin.info/apps/6754965520
- Common Sense Media, Card Guardians review: https://www.commonsensemedia.org/app-reviews/card-guardians-deck-builder
- Card Guardians on the App Store: https://apps.apple.com/us/app/-/id1566663161
- AppGoblin, Card Guardians: https://appgoblin.info/apps/1566663161
- Pocket Gamer, Card Guardians on Android: https://www.pocketgamer.com/card-guardians/card-guardians-is-a-deck-building-roguelike-card-game-now-out-for-android
- Project rules: `/home/user/dojo-deckbuilder-2b/AGENTS.md`; game map at `origin/main` `90983770` (not re-verified in review)