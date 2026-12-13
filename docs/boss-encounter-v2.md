# Boss encounters, rules revision 2 (Boss Blitz V2, Milestone A)

The whole Boss Turn is readable. At stage start and after each Boss Turn (an *announcement boundary*) the Boss builds
**one stored plan** for its next turn, with the game's seeded RNG only. The Intent memo on the mat and the Boss Turn
that follows both read that plan, so what is shown is exactly what happens: the same cards, zones, targets and order.
A strike's announced Power is the Boss's base (printed + ATK + announced bonuses); the reserved card is named on the
memo with its printed rules, because its own riders ("+2 if the target holds 6 cards") and the defender's answers
(Reactions, Character abilities) are decided as it is played. A strike that a defender answers (its
Reaction Window) pauses the plan; the Boss Turn resumes at the next step. Reading the plan never touches the RNG.

This is opt-in. Only a session stamped `bossRevision: 2` deals it (`SecondPrintingBossV2Game`,
`engine/bosses/boss-v2-game.mjs`, chosen by `engine/game-factory.mjs`). Default Boss Blitz, Story Mode encounters
(`docs/boss-encounter-contract.md`), Case Files and every saved match and replay keep the unchanged
`SecondPrintingBossGame`, so their digests are byte-identical.

| Piece | Where |
|---|---|
| The five verbs | `engine/bosses/boss-v2-verbs.mjs` |
| Validation, phase triggers | `engine/bosses/boss-v2-encounter.mjs` |
| Roster and encounters (data) | `content/bosses/roster.json`, `content/bosses/encounters.json`, loaded by `engine/bosses/boss-v2-content.mjs` |
| The game | `engine/bosses/boss-v2-game.mjs` |
| Fairness | `engine/bosses/boss-v2-fairness.mjs`, `tests/engine/boss-v2-fairness.test.mjs` |
| Boss copy (owner) | `content/bosses/boss-v2-copy.json` (from `docs/overhaul-v2/copy/boss-v2-copy.json` on `assets/overhaul-v2`) |
| Mat UI | `app/mat/boss-telegraph.tsx`, `app/mat/boss-telegraph-state.ts`, `app/mat/boss-telegraph.css` |
| The opt-in | Boss Blitz setup → **Preview** tab → "Try the new Bosses (preview)" (`app/play/boss-preview-panel.tsx`) |
| "Your ladder" switch | `content/bosses/roster.json` `yourLadderV2` (now `true`: Boss Blitz plays revision 2 by default), read by `app/play/boss-rules-flag.ts`: when `true`, a new Your ladder Boss Blitz is stamped revision 2 and draws its random ladder from the V2 roster. Saved matches keep their own stamp. |
| Sim report | `node scripts/measure/boss-v2-sim.mjs [seeds]` |

## The five verbs

Turn verbs are planned at an announcement and executed in the Boss Turn after it:

| Verb | Step data | Plan (announced) | Execution |
|---|---|---|---|
| `strike` | `zone?`, `power?` 0–5, `target?` lowestHp/highestHp | Reserves a legal Boss Attack in the zone (deck end first; the discard is shuffled in only when needed; any zone as a last resort, and then the memo shows the card's real zone). Shows card, zone, Power (printed + Boss ATK + step Power + any due deadline Power) and target. | Plays that card at that target through the normal combat pipeline. If the target can no longer be struck, the lowest-HP fighter who can (seat order, no RNG) and a `boss-retarget` event. |
| `guardUp` | `zone?` | Reserves a Boss Defense; shows its zone and reduction. | Places it as the Boss Guard (the normal Guard path). |
| `status` | `status` (registered), `stacks` 1–cap, `target?` player/boss, `zone` (Stapled) | Shows status, stacks (capped), cap, duration and target. | Gives the status through the status ledger. |

Standing verbs start when their phase begins:

| Verb | Step data | Behaviour |
|---|---|---|
| `deadline` | `id`, `turns` 1–6, `postpone: { damage, times }`, `due: { nextStrikePower }`, `repeat?` | Ticks at the end of each Boss Turn. Actual HP the Boss loses since the clock started counts towards a postponement (+1 turn, `times` times). When it runs out, its due Power rides on the first strike of the next plan (shown on the memo) and the `deadlineFired` trigger latches. A repeating clock starts again. |
| `armorPart` | `id`, `hp` 1–40, `reduction` 1–5 | While it holds, each strike on the core loses up to `reduction` damage. A player may aim an Attack at it (legal actions gain `part: <id>`): the part takes the strike's damage up to its HP, the core takes none and the excess is discarded. Breaking it latches `partBroken`. |

## Phases

`phases[0]` starts the stage. Each later phase has one trigger: `hpAtMost`, `hpFractionAtMost`, `partBroken`,
`deadlineFired` or `round`. Phases move forward only, and only at an announcement boundary, to the deepest phase whose
trigger holds. A phase may add `attackBonus`/`defenseBonus` (−3..3) and `start` standing steps; its `turns` repeat in
order. The Boss Profile's own rule still runs as printed (Captain Cone's −2 for a repeated zone, for one).

## Roster

Every Boss Profile on file has a V2 encounter on each stage its printed Stage Fit names (the roster's `stageFit` array
agrees with the printed words; a test checks it). Each Profile's own rule still runs as printed.

| Profile | Stages | Shape |
|---|---|---|
| 001 Archive of Practical Fighting Wisdom | Mini-Boss, Final Boss | Strikes with announced Barrier on itself (`status`, target boss); a Guard in later phases; the Final Boss's last phase strikes twice. |
| 002 Captain Cone (pilot) | Rival | Rotates announced zones High → Mid → Low with a Guard on the lane it just used; at half HP, Double-Parked (+1 ATK, no Guard). |
| 003 Chairman Foldwell | Final Boss | Guard-heavy (its rule pays off Guard replacements): a Guard before most strikes; phase 3 strikes twice. |
| 004 Chief Inspector Buffer | Rival, Mini-Boss | Announced Wet Floor on the target; the Mini-Boss adds a Guard and a second Wet Floor turn at half HP. |
| 005 Director Clipwell (pilot) | Rival, Mini-Boss | Filing deadline: Rival 3 Boss turns, due +1 Power; Mini-Boss 2 Boss turns, due +2 and phase 2 when it fires. 3 actual damage postpones it once. |
| 006 Lord Leasehold | Mini-Boss | Plain strikes, then Rent Review at half HP (+1 ATK, Guards). |
| 007 Madam Misdemeanor | Final Boss | Plain strikes, Guards from 60% HP, two strikes on some turns from 30%. |
| 008 Sister Cinder | Mini-Boss | Plain strikes, then announced Scorch at half HP. |
| 009 Snack-Fu 5000 | Rival | A Guard before every strike, in a rotating zone. |
| 010 The Warranty Void (pilot) | Final Boss | 8-HP warranty plating (core strikes lose up to 2); breaking it starts phase 2; phase 3 at half core HP strikes twice. |
| 011 The Stamp Custodian (new) | Rival | A Guard before every pair of strikes, in a rotating zone. |
| 012 The Backlog Registrar (new) | Mini-Boss | Queue deadline: 2 Boss turns, postponed once by hits that cost it HP in two different zones; expiry gives +2 and starts The Backlog (Guards). |
| 013 Deputy Return Address (new) | Mini-Boss | Two strikes a turn; from half HP, announced Paper Cut on the target. Its rule Paper-Cuts a repeated-zone second Attack. |
| 014 The Cabinet's Acting Lock (new) | Final Boss | An 8-HP acting lock guards the core in Mid (up to 3 damage per Mid strike); break it for phase 2, phase 3 at 30% HP strikes twice. |

The four new Profiles (DDB-BPR-CORE-011..014) are canonical cards marked `bossRevision: 2`: the original Boss Blitz
never deals them (and refuses one named in a setup), the collection does not list them, and the V2 roster keeps them
a `rotation` flag: `false` keeps a Profile out of random draws (only a named ladder plays it). All four are in band
and in rotation now; set `rotation: false` on one in `content/bosses/roster.json` to hold it back.
Two verb options came with them, both generic: an `armorPart` may guard one `zone`, and a `deadline` may be postponed by
hits in `postpone.zones` different zones.

## Tuning (Milestone B)

Each encounter names its own `hp` (revision 2 only) and its phases carry an `attackBonus`, tuned against the shipped
Auto judgement (Certified) toward a clear rate of **Rival 65–80%, Mini-Boss 50–65%, Final Boss 35–55%**, one stage
from a full three-fighter team, solo, seeds 1..40. Rival and Mini-Boss turns strike twice: with one strike a turn no
value of HP or ATK threatened a three-fighter team at all. Every value passes the fairness check. The curves are
steep (a few HP move a Boss 10–25 points), so 40 seeds carry roughly ±8 points of noise; re-tune with
`scripts/measure/boss-v2-sim.mjs` after any rules change.

## Fairness

`fairnessProblems` reads the data alone. No Boss Turn may K.O. a fighter from full HP in the unblocked worst case
(every strike on one fighter, the strongest Attack its zone can reserve, all bonuses, the lowest printed DEF). A turn
whose worst case reaches 40% of that HP is *high pressure* and needs a timely legal counter: every plan is announced a
whole round ahead, and each of its strike zones must be Blockable by a starter Defense. The hardest pilot turn (the
Warranty Void's phase 3) is 16 of 25 HP, high pressure, with a counter.

## Versioning and rewards

`setup.bossRevision = 2` is stamped on the session and the engine's setup; `result().boss.revision` reports it. The
preview ladder is the `boss-preview` match event: off the clock, no Merit, no Case progress. The only reward path is
still `careerStore.fileResult`.

## Not in Milestone A

Boss Techniques are never revealed in a V2 plan. Auto does not yet aim at armor parts (the sim shows it never breaks
the plating). Quick (random) V2 ladders, co-op tuning and more Bosses wait for Milestone B.
