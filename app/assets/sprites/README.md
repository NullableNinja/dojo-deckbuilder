# Fighter sprites: Character Sprite Standard v1.0

The **32 named poses** below are the production checklist for every fighter.
Use one folder per fighter under `app/assets/sprites/<fighter-slug>/`. Export one
transparent PNG or WebP per pose on a consistent canvas and baseline, facing
right. The game mirrors the opponent.

Use the exact filename stem in the table. A number may prefix a known name
(for example, `07-guard-low.webp`); the **name**, not the number, identifies
the pose. Do not submit number-only files: older and newer sheets give the
same numbers different meanings. An exact new filename takes precedence over
an older numbered duplicate. Do not overwrite or rename an old file by slot
number.

| Slot | Pose | Filename stem |
| ---: | --- | --- |
| 01 | Ready Stance | `ready-stance` |
| 02 | Strike High | `strike-high` |
| 03 | Strike Mid | `strike-mid` |
| 04 | Strike Low | `strike-low` |
| 05 | Guard High | `guard-high` |
| 06 | Guard Mid | `guard-mid` |
| 07 | Guard Low | `guard-low` |
| 08 | Block Impact | `block-impact` |
| 09 | Hit Reel | `hit-reel` |
| 10 | Dodge | `dodge` |
| 11 | Attack Windup | `attack-windup` |
| 12 | Attack Recovery | `attack-recovery` |
| 13 | Advance / Lunge | `advance-lunge` |
| 14 | Retreat | `retreat` |
| 15 | Counterattack | `counterattack` |
| 16 | Knockdown | `knockdown` |
| 17 | Get Up | `get-up` |
| 18 | Critical Strike | `critical-strike` |
| 19 | Critical Impact | `critical-impact` |
| 20 | Focus | `focus` |
| 21 | Kata | `kata` |
| 22 | Use Item | `use-item` |
| 23 | Signature Attack | `signature-attack` |
| 24 | Power Up | `power-up` |
| 25 | Recover / Heal | `recover-heal` |
| 26 | Thinking | `thinking` |
| 27 | Status Affliction | `status-affliction` |
| 28 | Weakened | `weakened` |
| 29 | Entrance | `entrance` |
| 30 | Taunt | `taunt` |
| 31 | Victory | `victory` |
| 32 | Defeat | `defeat` |

## Verify a set

1. In **Test Arena → Sprites** (`#arena`), select the fighter, then **Play all
   32**. Each tile can also be pinned to the real mat. Test both sides for
   alignment, mirroring and crop at desktop and phone widths in light and dark.
2. Check the sheet's drawn count and unmatched filename warning. **Drawn**
   means art for that exact pose; **Stand-in** identifies the substitute. A
   fighter without art keeps its portrait. The same sheet can be reviewed
   with reduced motion.
3. Use **Let the fight pose** to exercise event-driven poses. The mat drives
   attacks and guards by zone, block impact (when drawn), damage, Reversal,
   Focus, Kata, item use, healing, status reactions, low HP and results.
   Critical Strike and Critical Impact are presentation cues for 7+ damage,
   not new rules. The other choreography poses are previewable in the Arena
   and do not invent new combat events.

## Migrating the original sets

Sensei Ducktape, Auntie Parry and Coupon Carl have older sets in the repo.
Keep their semantic names during the art redo. Existing matching poses can
stay visible; older names such as `heavy-hit`, `reversal`, and `winded`
serve as named stand-ins for Critical Impact, Counterattack and Weakened.
Older scene-specific images such as Belt Up Bow still work as optional extras
and are not counted toward the new checklist. Crash Test Dummy artwork from
outside this repo should be audited against this list before import. New
fighter briefs, including Baron von Backflip, should use this checklist.
