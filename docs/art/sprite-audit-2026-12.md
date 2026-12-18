# Fighter sprite audit, December 2026

Lane: character sprites (owner's push brief, Phase 2). Presentation only: no rules, card data or engine behaviour change.
Claude made no art. Every image here was drawn by ChatGPT; this lane converted formats, measured, wired and listed
what is still to be drawn.

## Summary

- **41 roster fighters.** 33 have a drawn pack (32 combat poses each; Some guy named Steve has 44). 8 have none and
  fall back to their portrait everywhere, which works (checked below).
- **Every pack faces right, sits on a transparent 1147x1372 canvas and maps its file names to the right poses.** One
  canvas is 1 px off (Custodian Kwon). Four packs have baseline drift and three have single poses drawn at a smaller
  scale: re-export or redraw requests below, none of them blocking.
- **The seven numbered-PNG packs were about 1 MB a pose.** They now go through the art intake like every other sprite
  (WebP, about 120 KB a pose, visually identical; masters kept in `art-sources/`).
- **Phones now load half-size twins** (574x686). A phone mat's opening sprite load went from a median 2.1 MB per
  fighter (worst 19 MB) to 0.6 MB (worst 1.3 MB), and decoded memory from about 88 MB to 22 MB per fighter.
- **Of the 32 contract poses, 30 were used; Dodge and Retreat never showed.** Both now play, along with poses that
  were drawn but never reached in the bout reel (Entrance, Critical Strike, the status reactions, Taunt). Steve's 12
  dialogue poses were never used; they now have fallbacks for every fighter, so Story can ask for them, and the mat
  uses Arms Crossed while the other fighter shops.
- **Expansion to about 50 poses:** worth it in three phases, smallest first (the 8 missing packs, then 12 dialogue
  poses, then 6 mat poses). Requests are at the end, in ART_REQUESTS form.

## How this was checked

- Every file in `app/assets/fighters/*/sprites/` was opened with Pillow (`python3 scripts/measure/sprite-audit.py`): canvas, mode, corner alpha, the opaque bounding box (baseline = its bottom as a share of the canvas height),
  partial-alpha share (halo check) and bytes.
- Facing, scale and pose identity were checked by eye on contact sheets of 9 key poses for all 33 packs, and of the
  attack poses for the 7 PNG packs.
- Loader tracing: `app/mat/fighter-sprites.ts` (file name to pose, fallbacks), `app/mat/fighter-sprite.tsx` (the live
  mat), `app/mat/pose-sequence.ts` (moment frames), `app/mat/bout-reel.ts` (the bout reel, live dock, K.O. comic),
  `app/replay/ko-poster.tsx`, `app/story/story-assets.ts`, `story-stage.tsx`, `story-sheet.tsx`, `story-arc*.tsx`,
  `content/story/stage-acting.json` and `app/assets/fighters/facing.json`.
- Rendered sizes and downloads were measured with Playwright on the built site (Quick Duel mat).

## Per-character table

"Feet" is where the bottom of the figure sits, as the median over the pack (the roster standard is 99.1%: feet on the
contract's ground line). "Faces" is the direction the pack is drawn facing; `facing.json` lists no sprite pack, which
is right.

| ID | Fighter | Folder | Sprite files (Dec 17) | Now | Canvas | Feet (median of the canvas height) | Faces | Notes |
|---|---|---|---|---|---|---|---|---|
| DDB-CHR-CORE-001 | Auntie Parry | `auntie-parry` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (1,163 KB a pose); converted. |
| DDB-CHR-CORE-002 | Baron von Backflip | `baron-von-backflip` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (997 KB); converted. Counterattack is a handstand and Signature Attack an upside-down flip: in character, keep. |
| DDB-CHR-CORE-003 | Blurred Monk | `blurred-monk` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-004 | Boo-Fu | `boo-fu` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | A pale ghost on paper: low contrast on the light mat by design; check in light mode only if the owner raises it. |
| DDB-CHR-CORE-005 | Coach Karen | `coach-karen` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-006 | Coupon Carl, Black Belt in Fine Print | `coupon-carl-black-belt-in-fine-print` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (863 KB); converted. Sprites and portrait now share `coupon-carl-black-belt-in-fine-print/` (moved from `coupon-carl/`; the loader alias is gone). 13 Advance Lunge is drawn smaller than his other poses. |
| DDB-CHR-CORE-007 | Crash Test Dummy | `crash-test-dummy` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (878 KB); converted. |
| DDB-CHR-CORE-008 | Custodian Kwon | `custodian-kwon` | 32 PNG | 32 WebP + 32 half | 1148x1371 | 97.8% | right | Was numbered PNG (1,023 KB); converted. Canvas 1148x1371 (contract 1147x1372). Feet sit at 97.8% of the canvas in most poses against the roster's 99.1% (about 18 px high); Strike Low at 89%. |
| DDB-CHR-CORE-009 | Disco Dojo Dan | `disco-dojo-dan` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (967 KB); converted. 04 Strike Low and 13 Advance Lunge are drawn at a smaller scale (the head shrinks). |
| DDB-CHR-CORE-010 | Doodle Bopper | `doodle-bopper` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 97.5% | right | 12 poses off the roster baseline (90.8-98.7%): jumps and the knockdown, which read as intended. Heaviest WebP pack (320 KB a pose). |
| DDB-CHR-CORE-011 | El Pollo Rojo | `el-pollo-rojo` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-012 | Flaming Monk Dude Broski | `flaming-monk-dude-broski` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-013 | Glitterpunch | `glitterpunch` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-014 | Gramma Uppercut | `gramma-uppercut` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-015 | Honorable Trash Panda | `honorable-trash-panda` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 96.4% | right | Ready Stance floats: feet at 94.3% (about 66 px high); 18 poses off baseline. |
| DDB-CHR-CORE-016 | Ink Fist | `ink-fist` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-017 | Janitor Joe | `janitor-joe` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-018 | Karatesaurus | `karatesaurus` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-019 | Knuckleton the Brawler | `knuckleton-the-brawler` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-020 | Late Bell Lee | `late-bell-lee` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-021 | Librarian Lin | `librarian-lin` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-022 | Margo Two-Forms | `margo-two-forms` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-023 | Master Bento Blitz | `master-bento-blitz` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-024 | Master Mimen | `master-mimen` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-025 | Miss Direction | `miss-direction` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-026 | Mr. Clip | `mr-clip` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-027 | Paper Crane | `paper-crane` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-028 | Punchline Pete | `punchline-pete` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 97.4% | right | 11 poses off baseline, all airborne or falling (Strike Low 88.9%, Knockdown 91.8%): reads as intended. |
| DDB-CHR-CORE-029 | Ronin Reroll | `ronin-reroll` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-030 | Sensei Ducktape | `sensei-ducktape` | 32 PNG | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Was numbered PNG (1,388 KB, the heaviest); converted. |
| DDB-CHR-CORE-031 | Sentry Bobby | `sentry-bobby` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 96.4% | right | A punching-bag dummy: Ready Stance base at 96.1% (about 41 px high); 22 poses off baseline. Defeat lies on its side (intended). |
| DDB-CHR-CORE-032 | Sir Kixalot | `sir-kixalot` | 32 WebP | 32 WebP + 32 half | 1147x1372 | 99.1% | right | Clean: one canvas, one baseline, transparent edges. |
| DDB-CHR-CORE-033 | Some guy named Steve | `some-guy-named-steve` | 44 WebP | 44 WebP + 44 half | 1147x1372 | 98.9% | right | 44 poses: the 32 plus 12 dialogue poses (33 Talk … 44 Shrug). 16 Knockdown is drawn much smaller than the rest. |
| DDB-CHR-CORE-034 | The Belt Collector | `the-belt-collector` | none | portrait only | 720x1080 portrait | n/a | left (facing.json) | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-035 | The Nerfhammer | `the-nerfhammer` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-036 | The Rebooter | `the-rebooter` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-037 | Three Squirrels in One Gi | `three-squirrels-in-one-gi` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-038 | Tia Three Gates | `tia-three-gates` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-039 | Venue Val | `venue-val` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-040 | Wavey Davey | `wavey-davey` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |
| DDB-CHR-CORE-041 | Whirlwind Wynn | `whirlwind-wynn` | none | portrait only | 720x1080 portrait | n/a | right / front | No sprite pack. Falls back to its transparent portrait on the mat, the bout reel, K.O. stills and Story (checked: portrait present). Commission: art request SPR-SET (below). |

### The pose-ID mapping of the seven PNG packs

ChatGPT asked for this before any conversion. All 224 files are named `NN-<pose>.png` in the 32-pose contract order,
and the loader reads the pose from the **name**, so the number never decided anything. Checked three ways: the name
of every file matches the contract's pose at its number (a test now enforces this for every pack:
`tests/mat/fighter-poses.test.mjs`), each pack has all 32, and the attack poses were compared by eye with the names.
One latent trap was found and closed: a file named only by a number (`07.png`) used to be read as the 7th of the old
25-pose list (Hit Reel), while every drawn pack's 07 is Guard Low. A bare number now means the 32-pose order.

The PNG packs used to win over WebP by a special path in the loader (from the time Parry and Carl had older 25-pose
WebPs, which have since been deleted). With the PNGs converted, that path is gone: one file per pose, WebP preferred.
The art intake no longer skips numbered PNGs.

### The eight fighters without a pack

The Belt Collector, The Nerfhammer, The Rebooter, Three Squirrels in One Gi, Tia Three Gates, Venue Val, Wavey Davey
and Whirlwind Wynn each have a transparent 720x1080 `portrait.webp` and no `sprites/` folder. Every caller resolves a
missing pose to the portrait (`resolveSprite` returns `source: "portrait"`): the mat shows the portrait without the
sprite cut-out class, the bout reel, K.O. stills and the Story stage show it as a standee, and Story's portrait-only
style (`img.is-portrait`) frames it. The Belt Collector's portrait faces left and is listed in `facing.json`, which the face-to-face pages use to turn
it; the other seven face right or the viewer. A test now checks every one of the 41 roster
cards has a pack or a portrait. Nothing to fix before their packs arrive.

## Which poses the game uses

Before this lane, game code asked for these poses (a fighter's drawn substitute stands in where the name differs):

| Where | Poses |
|---|---|
| Live mat moments (`poseForMoment`, `poseSequence`) | strikes by zone with Attack Wind-up and Attack Recovery, Critical Strike (7+), Reversal → Counterattack, guards by zone with Block Impact, Hit Reel, Heavy Hit → Critical Impact with Get Up, Knockdown → K.O., Combo → Advance Lunge + Signature Attack, Yell → Taunt, Kata, Focus, Use Item, Gearing Up → Use Item, Recovering → Recover/Heal, Status → Status Affliction, Tag → Entrance, Promotion → Power-Up + Belt Up Bow |
| Mat resting (`restingPose`) | Ready Stance, Entrance (round 1), Thinking (own Market), Winded → Weakened, Victory, Defeat |
| Bout reel, live dock, K.O. comic (`posesFor`) | Ready Stance, Winded, Attack Wind-up, strikes, Reversal, guards, Hit Reel, Heavy Hit, Belt Up Bow, Victory, Defeat, K.O. |
| Story | Ready Stance (board, VS sheet), Taunt (boss VS), Victory (arc complete); a beat's `pose` field (schema-supported, unused by content) |

**Never shown:** Dodge, Retreat (2 of the 32), and all 12 of Steve's dialogue poses. **Drawn but never reached in the
reel:** Entrance, Critical Strike, Taunt and the status reactions (the reel stood still on status beats).

### What this lane wired (all data, in `content/fighter-poses/`)

| Pose | Now used for | Where |
|---|---|---|
| Dodge (+ Retreat follow-through) | An unblocked strike that does no damage (a Barrier, a prevention) | Mat and bout reel; status "prevented" beats in the reel |
| Retreat / Taunt | A round break: the fighter behind on HP retreats, the leader taunts (level: both ready) | Bout reel and live dock |
| Entrance | The reel's opening face-off | Bout reel and live dock |
| Critical Strike | A 7+ strike in the reel (the mat already used it) | Bout reel, K.O. comic |
| Status Affliction, Hit Reel, Block Impact, Recover/Heal, Power-Up, Dodge | Status beats: applied/stacked/denied/zone-locked, ticks and tears, absorbed, reimbursed, resisted, prevented | Bout reel |
| Power-Up | A status that helps its wearer lands (Rush Order, Barrier: the status data's `buff` flag, never a name). Before, the mat showed Status Affliction for a buff too | Mat and bout reel |
| Arms Crossed | Waiting while the other fighter shops (only when drawn: Steve today, everyone after the dialogue set) | Mat |
| Thinking | Your own Market phase (unchanged; now data) | Mat |
| The 12 dialogue poses | Fallbacks for every fighter (Surprised → Hit Reel, Sad → Defeat, Laugh → Victory, Walk → Advance Lunge, Point → Taunt, Listen → Thinking …), so a Story beat's `pose` works for anyone | Story's hook (`beat.pose` → `sagaSprite`); the Story lane authors the beats |

Pose hooks for other lanes: `resolveSprite(card, pose)` and `sagaSprite(id, pose)` take any pose ID in
`app/mat/pose-ids.ts`; a missing pose falls back by `content/fighter-poses/fallbacks.json`. New uses are a line of
JSON in `acting.json`, never a branch on a fighter (a test fails if a fighter slug or card ID appears there).

Idle variety was kept deliberately small: a timed idle cycle on the mat would compete with the decode budget below and
with the moment poses for attention. The waiting and choosing poses give the long Market phases life without a timer.

## Performance

Measured on the built site with Playwright (Quick Duel mat, real device pixel ratios). Fighters are random per run, so
the per-fighter table is computed from the files: the 14 poses a mat decodes as soon as a fighter stands
(`FIGHT_POSES` in `fighter-sprite.tsx` plus Entrance).

Sprite bytes a phone downloads for one fighter's first 14 poses:

| Fighter | Before (KB) | After, full (KB) | After, half (KB) |
|---|---:|---:|---:|
| sensei-ducktape | 19,044 | 2,169 | 829 |
| auntie-parry | 15,695 | 1,659 | 636 |
| custodian-kwon | 15,075 | 1,662 | 643 |
| disco-dojo-dan | 13,322 | 1,456 | 629 |
| baron-von-backflip | 13,148 | 1,520 | 598 |
| coupon-carl-black-belt-in-fine-print | 11,739 | 1,478 | 609 |
| crash-test-dummy | 11,713 | 1,445 | 623 |
| doodle-bopper | 4,469 | 4,469 | 1,339 |
| glitterpunch | 3,447 | 3,447 | 1,006 |
| janitor-joe | 2,583 | 2,583 | 755 |
| flaming-monk-dude-broski | 2,355 | 2,355 | 744 |
| paper-crane | 2,281 | 2,281 | 699 |
| ronin-reroll | 2,273 | 2,273 | 698 |
| miss-direction | 2,157 | 2,157 | 691 |
| some-guy-named-steve | 2,116 | 2,116 | 833 |
| ink-fist | 2,105 | 2,105 | 665 |
| sir-kixalot | 2,087 | 2,087 | 632 |
| knuckleton-the-brawler | 2,039 | 2,039 | 596 |
| honorable-trash-panda | 1,993 | 1,993 | 662 |
| master-bento-blitz | 1,905 | 1,905 | 607 |
| gramma-uppercut | 1,883 | 1,883 | 592 |
| mr-clip | 1,802 | 1,802 | 576 |
| karatesaurus | 1,788 | 1,788 | 602 |
| punchline-pete | 1,769 | 1,769 | 581 |
| late-bell-lee | 1,756 | 1,756 | 569 |
| el-pollo-rojo | 1,624 | 1,624 | 544 |
| coach-karen | 1,622 | 1,622 | 523 |
| master-mimen | 1,607 | 1,607 | 548 |
| blurred-monk | 1,548 | 1,548 | 501 |
| librarian-lin | 1,482 | 1,482 | 516 |
| margo-two-forms | 1,461 | 1,461 | 474 |
| boo-fu | 1,283 | 1,283 | 404 |
| sentry-bobby | 1,201 | 1,201 | 396 |
| **Median** | **2,087** | **1,788** | **609** |
| **Worst** | **19,044** | **4,469** | **1,339** |

Live runs after the change: 360x800@3, 390x844@3, 412x915@2.6 and 844x390@3 loaded only `.half.webp` files (about
1.0 MB for both fighters' 28 poses); 1920x1080@1 also gets the twins (the standee is 413 px tall); 820x1180@2 and
1440x900@2 get the full files. Before, the same viewports loaded 13.9 to 17.3 MB of sprites per mat.

**Decoded memory** is what crashes phone tabs: a 1147x1372 pose is 6.3 MB of pixels once decoded, a twin 1.6 MB. A
phone mat used to hold about 88 MB per fighter (176 MB for a duel); it now holds about 22 MB per fighter.

**Sizes per DPR** (`app/mat/sprite-size.ts`, tested): the largest sprite anything draws is the Story stage's actor,
46% of the viewport height or 58% of its width. A screen gets the twin when that, times its device pixel ratio, is at
most 686 px (with 15% upscale tolerance). Every phone measured (360 to 430 wide, portrait and landscape) and a 1080p
or 1440p desktop at 1x get the twin; tablets and 2x desktops get the full sprite. Measured standee heights: phone mat
73 to 203 CSS px, landscape phone 112, tablet 170, desktop 298 to 413; reel 170 to 250; Story actor up to 237 on a
phone.

**Lazy loading** was already right and is kept: sprite URLs are a list (`import.meta.glob` with `?url`), so no image
loads until a pose is needed; the mat decodes the 14 common poses one at a time while the fighter rests, and each
moment's frames just before they show. Nothing new loads on Home: the sprite modules are not in the shell.

**Sprite sheets / atlases: no.** An atlas of a fighter's 32 poses at full size is 32 x 6.3 MB = 201 MB decoded the
moment one pose is drawn (50 MB at half size), against 22 MB for the 14 poses actually used. Individual files over
HTTP/2 cost little, cache per pose and decode only what shows. An atlas would only win for many tiny images.

**Bundles** (gzip, `npm run build`): the shell is unchanged at 249.6 KB (budget 250). The Story board route went from
238.9 KB to 238.5 KB (budget 240): the pose fallbacks moved into their own small module, and the acting rules (frames,
reel) no longer ride along to Story. Story Ringside 435.8 → 437.9 KB (budget 575; the reel now reads the status data for buffs). No budget was raised.

**Repository:** `app/assets/fighters` went from 351 MB to 199 MB (the PNG masters moved to `art-sources/`; the
twins add 50 MB).

## Expanding toward 50 poses

Worth it, in three phases, smallest and most useful first. A blanket 50 for all 41 fighters is 994 new images; the
phases let each pay off before the next is drawn.

1. **The eight missing packs (32 poses each, 256 images): needed to ship a sprite-complete roster.** Today these
   fighters stand still on the mat as a portrait while everyone else moves.
2. **The 12 dialogue poses for every fighter (Steve's set, 33-44; 40 fighters x 12 = 480 images): nice to have,
   high value.** The Story rebuild stages fighters talking; with today's fallbacks a "surprised" beat borrows Hit
   Reel. Order by the Story lane's casting (the opening arcs' Auntie Parry and Master Bento Blitz first, then the
   leads of each new chapter).
3. **Six mat poses, 45-50, for all 41 (246 images): nice to have, only after the owner sees 1 and 2.** They fill the
   last gaps the mat has:

| # | Pose ID | What it shows | Where it would be used |
|---|---|---|---|
| 45 | `idle-breath` | Ready Stance mid-breath: shoulders down, weight shifted to the back foot | A slow idle alternation on the mat during long human turns (wired with a timer once drawn) |
| 46 | `card-play` | Slapping a card down on the mat in front of them, other hand on hip | Playing a non-attack card (Technique, Kata, Location) |
| 47 | `hand-check` | Fanning a hand of cards close to the chest, eyes narrowed | Your own Draw phase; the waiting fighter during a long Ascend |
| 48 | `bow` | A formal dojo bow from the waist, fists at the sides | The opening face-off (reel and mat), before Entrance |
| 49 | `tag-out` | Stepping back over the rope with one hand raised for a tag | Tag Team: the fighter leaving (Entrance stays for the one arriving) |
| 50 | `cheer` | Both fists up, mouth open, cheering from the side | Tag Team bench; a teammate's K.O. win |

Each needs one ID in `app/mat/pose-ids.ts`, a fallback line and an acting line; 45 and 46 also need a small mat hook.
Cost: about 160 KB of repository per image (full + twin), so about 160 MB for all three phases; nothing more on any
page until a pose is shown.

## Requests for ChatGPT (art)

The list below is in ### Group A: the eight missing packs (needed to ship)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-SET-034 | The Belt Collector (`the-belt-collector`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A stocky, bald, scowling man with heavy brows, barefoot, wrapped head to toe in a robe made of dozens of striped martial-arts belts (every colour, layered like bandages) with a black belt knotted at the waist. His portrait faces left: draw the pack facing right. Signature attack: whipping a loose belt like a lasso; Use Item: tightening a new belt round his waist; Victory: holding a fresh belt overhead like a trophy. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-belt-collector/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-035 | The Nerfhammer (`the-nerfhammer`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A broad, bearded viking-style fighter in a horned helmet, red tunic, brown trousers, fur-trimmed boots and a gold belt buckle, carrying a huge grey foam mallet stamped with a yellow down arrow. Strikes swing the mallet (soft, squashy, comic, never bloody); Signature attack: an overhead slam that squashes the foam flat; Guard: the mallet head held up as a shield. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-nerfhammer/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-036 | The Rebooter (`the-rebooter`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A friendly blue-grey robot with a boxy head, a screen face with a simple smile, an antenna, a chest panel showing a circular reboot arrow, and segmented limbs. Hit and status poses show the screen glitching (static, a spinning wait icon); Knockdown: powered down with an empty screen; Get Up and Recover: the reboot arrow glowing; Victory: a big smiley on the screen. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-rebooter/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-037 | Three Squirrels in One Gi (`three-squirrels-in-one-gi`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | Three squirrels stacked inside one green gi with an orange belt: a red-orange squirrel with a headband on top (the face), a brown squirrel in the middle holding a clipboard, a grey squirrel peeking out at the bottom, tails sticking out at odd places. Keep all three visible in every pose; hits make the stack wobble apart a little; Signature attack: the three spring out at once; Defeat: the gi slumped with three sets of ears poking out. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/three-squirrels-in-one-gi/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-038 | Tia Three Gates (`tia-three-gates`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with dark hair in two long braids, a cream gi with red trim and red cuffs, a teal belt hung with three small gate charms (red, yellow and teal), yellow-and-red shoes. Precise, upright stance. Signature attack: three quick strikes with a gate charm lighting up for each; Focus and Kata: one hand raised, palm out, the charms glowing. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/tia-three-gates/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-039 | Venue Val (`venue-val`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A cheerful event organiser in a plum gi with a teal belt, a high ponytail, a lanyard badge, holding a fan of seating cards in one hand and a folded venue map in the other. Strikes use the clipboard of cards and the map as props (comic, not sharp); Use Item: checking the map; Thinking: tapping the cards against her chin; Victory: fanning the cards like a winning hand. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/venue-val/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-040 | Wavey Davey (`wavey-davey`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | An orange inflatable tube fighter (an air-dancer tube in three bulging segments) on a dark round base, like Sentry Bobby is a punching bag: no face unless the portrait shows one. Every pose is a bend, wave or wobble of the tube (strikes: the top segment flops forward like a punch; guards: the tube leans back; hits: crumples sideways; Knockdown and Defeat: deflated and folded over the base; Victory: fully upright, arms of air flailing). Keep the base fixed on the ground line. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/wavey-davey/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-041 | Whirlwind Wynn (`whirlwind-wynn`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with two puffs of hair tied high, a navy gi with a coral-red sash and teal swirl trims, barefoot, fast and spinning. Strikes are spinning kicks with curling wind ribbons in coral and teal; Dodge and Retreat: a spin with ribbons trailing; Signature attack: a tornado kick wrapped in ribbons; Victory: arms out, ribbons settling. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/whirlwind-wynn/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |

### Group B: fixes to existing packs (re-export or single redraws)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-FIX-01 | Custodian Kwon | All 32 | No redraw: re-export on the 1147x1372 canvas (today 1148x1371) with the feet on y = 1360 (today about 18 px higher in most poses). Masters are in `art-sources/app/assets/fighters/custodian-kwon/sprites/`. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-02 | Honorable Trash Panda | 01-ready-stance (and any standing pose off the line) | Ready Stance floats about 66 px above the ground line (feet at 94.3% of the canvas). Move the figure down so the feet sit on y = 1360; same for standing poses that float (11 attack wind-up, 12 attack recovery, 14 retreat, 30 taunt). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-03 | Sentry Bobby | 01-ready-stance and the upright poses | The base floats about 41 px above the ground line in Ready Stance. Put the base on y = 1360 in every upright pose (Defeat lying on its side is right). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-04 | Some guy named Steve | 16-knockdown | Drawn at a much smaller scale than his other poses. Redraw at the pack's scale (head the same size as in 09 Hit Reel). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-05 | Coupon Carl | 13-advance-lunge | Drawn smaller than the rest of his pack. Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-06 | Disco Dojo Dan | 04-strike-low, 13-advance-lunge | Both drawn at a smaller scale (the afro and head shrink). Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |

### Group C: the 12 dialogue poses for every fighter (nice to have, high value for Story)

Reference: Some guy named Steve's `33-talk.webp` … `44-shrug.webp`. Each request covers every fighter except Steve (40 fighters, including the eight of group A once their packs exist). Draw each fighter in character: props and quirks from their own pack. Order: the Story lane's casting order; until it publishes one, Auntie Parry and Master Bento Blitz first.

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-DLG-01 | Every fighter except Steve | `33-talk` | Talking to someone on their left (screen right): mouth open mid-word, one hand open, palm up, at chest height. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/33-talk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-02 | Every fighter except Steve | `34-talk-gesture` | Mid-sentence with a bigger gesture: hand out to the side, eyebrows up, explaining. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/34-talk-gesture.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-03 | Every fighter except Steve | `35-point` | Pointing firmly at someone off to the right, arm straight, mouth open (an accusation or 'you!'). | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/35-point.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-04 | Every fighter except Steve | `36-listen` | Listening: weight on one leg, head tilted, hands relaxed or clasped, mouth closed, attentive eyes. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/36-listen.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-05 | Every fighter except Steve | `37-surprised` | Startled: both hands up and open, eyes wide, mouth open, leaning back. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/37-surprised.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-06 | Every fighter except Steve | `38-laugh` | Laughing: eyes squeezed shut, head back, one hand on the belly. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/38-laugh.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-07 | Every fighter except Steve | `39-sad` | Downcast: shoulders slumped, eyes lowered, arms hanging, a small frown. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/39-sad.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-08 | Every fighter except Steve | `40-annoyed` | Annoyed: one hand on the hip, brows down, lips pressed, looking sideways. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/40-annoyed.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-09 | Every fighter except Steve | `41-walk` | Mid-stride walking to the right, arms swinging naturally. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/41-walk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-10 | Every fighter except Steve | `42-sit` | Sitting cross-legged on the floor, hands on knees, facing the viewer three-quarters right. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/42-sit.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-11 | Every fighter except Steve | `43-arms-crossed` | Standing with arms crossed, chin up, unimpressed. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/43-arms-crossed.png` | Transparent | Mat: waiting while the other fighter shops; Story stage beats | Nice to have |
| SPR-DLG-12 | Every fighter except Steve | `44-shrug` | Shrugging: both palms up at shoulder height, eyebrows raised, a lopsided mouth. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/44-shrug.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |

### Group D: six mat poses, 45-50, for all 41 (nice to have, after the owner sees A and B)

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-MAT-45 | All 41 fighters | `45-idle-breath` | Ready Stance mid-breath: shoulders lowered, weight on the back foot, a slight sway; must read as the same stance as 01. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/45-idle-breath.png` | Transparent | A slow idle alternation during long human turns on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-46 | All 41 fighters | `46-card-play` | Slapping a playing card down on the mat in front of them, the other hand on the hip. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/46-card-play.png` | Transparent | Playing a non-attack card (Technique, Kata, Location) on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-47 | All 41 fighters | `47-hand-check` | Holding a fan of five cards close to the chest, eyes narrowed over the top. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/47-hand-check.png` | Transparent | Your own Draw phase; waiting during a long Market phase (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-48 | All 41 fighters | `48-bow` | A formal dojo bow from the waist, fists at the sides, eyes down. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/48-bow.png` | Transparent | The opening face-off on the mat and the bout reel, before Entrance (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-49 | All 41 fighters | `49-tag-out` | Stepping back and to the left with one hand raised to tag a teammate, looking back over the shoulder. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/49-tag-out.png` | Transparent | Tag Team: the fighter leaving the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-50 | All 41 fighters | `50-cheer` | Both fists in the air, mouth wide open, cheering from the side. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/50-cheer.png` | Transparent | Tag Team bench; a teammate's win (needs a pose ID and an acting line when it lands) | Nice to have | form; the lead copies it into `### Group A: the eight missing packs (needed to ship)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-SET-034 | The Belt Collector (`the-belt-collector`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A stocky, bald, scowling man with heavy brows, barefoot, wrapped head to toe in a robe made of dozens of striped martial-arts belts (every colour, layered like bandages) with a black belt knotted at the waist. His portrait faces left: draw the pack facing right. Signature attack: whipping a loose belt like a lasso; Use Item: tightening a new belt round his waist; Victory: holding a fresh belt overhead like a trophy. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-belt-collector/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-035 | The Nerfhammer (`the-nerfhammer`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A broad, bearded viking-style fighter in a horned helmet, red tunic, brown trousers, fur-trimmed boots and a gold belt buckle, carrying a huge grey foam mallet stamped with a yellow down arrow. Strikes swing the mallet (soft, squashy, comic, never bloody); Signature attack: an overhead slam that squashes the foam flat; Guard: the mallet head held up as a shield. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-nerfhammer/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-036 | The Rebooter (`the-rebooter`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A friendly blue-grey robot with a boxy head, a screen face with a simple smile, an antenna, a chest panel showing a circular reboot arrow, and segmented limbs. Hit and status poses show the screen glitching (static, a spinning wait icon); Knockdown: powered down with an empty screen; Get Up and Recover: the reboot arrow glowing; Victory: a big smiley on the screen. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-rebooter/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-037 | Three Squirrels in One Gi (`three-squirrels-in-one-gi`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | Three squirrels stacked inside one green gi with an orange belt: a red-orange squirrel with a headband on top (the face), a brown squirrel in the middle holding a clipboard, a grey squirrel peeking out at the bottom, tails sticking out at odd places. Keep all three visible in every pose; hits make the stack wobble apart a little; Signature attack: the three spring out at once; Defeat: the gi slumped with three sets of ears poking out. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/three-squirrels-in-one-gi/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-038 | Tia Three Gates (`tia-three-gates`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with dark hair in two long braids, a cream gi with red trim and red cuffs, a teal belt hung with three small gate charms (red, yellow and teal), yellow-and-red shoes. Precise, upright stance. Signature attack: three quick strikes with a gate charm lighting up for each; Focus and Kata: one hand raised, palm out, the charms glowing. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/tia-three-gates/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-039 | Venue Val (`venue-val`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A cheerful event organiser in a plum gi with a teal belt, a high ponytail, a lanyard badge, holding a fan of seating cards in one hand and a folded venue map in the other. Strikes use the clipboard of cards and the map as props (comic, not sharp); Use Item: checking the map; Thinking: tapping the cards against her chin; Victory: fanning the cards like a winning hand. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/venue-val/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-040 | Wavey Davey (`wavey-davey`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | An orange inflatable tube fighter (an air-dancer tube in three bulging segments) on a dark round base, like Sentry Bobby is a punching bag: no face unless the portrait shows one. Every pose is a bend, wave or wobble of the tube (strikes: the top segment flops forward like a punch; guards: the tube leans back; hits: crumples sideways; Knockdown and Defeat: deflated and folded over the base; Victory: fully upright, arms of air flailing). Keep the base fixed on the ground line. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/wavey-davey/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-041 | Whirlwind Wynn (`whirlwind-wynn`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with two puffs of hair tied high, a navy gi with a coral-red sash and teal swirl trims, barefoot, fast and spinning. Strikes are spinning kicks with curling wind ribbons in coral and teal; Dodge and Retreat: a spin with ribbons trailing; Signature attack: a tornado kick wrapped in ribbons; Victory: arms out, ribbons settling. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/whirlwind-wynn/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |

### Group B: fixes to existing packs (re-export or single redraws)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-FIX-01 | Custodian Kwon | All 32 | No redraw: re-export on the 1147x1372 canvas (today 1148x1371) with the feet on y = 1360 (today about 18 px higher in most poses). Masters are in `art-sources/app/assets/fighters/custodian-kwon/sprites/`. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-02 | Honorable Trash Panda | 01-ready-stance (and any standing pose off the line) | Ready Stance floats about 66 px above the ground line (feet at 94.3% of the canvas). Move the figure down so the feet sit on y = 1360; same for standing poses that float (11 attack wind-up, 12 attack recovery, 14 retreat, 30 taunt). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-03 | Sentry Bobby | 01-ready-stance and the upright poses | The base floats about 41 px above the ground line in Ready Stance. Put the base on y = 1360 in every upright pose (Defeat lying on its side is right). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-04 | Some guy named Steve | 16-knockdown | Drawn at a much smaller scale than his other poses. Redraw at the pack's scale (head the same size as in 09 Hit Reel). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-05 | Coupon Carl | 13-advance-lunge | Drawn smaller than the rest of his pack. Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-06 | Disco Dojo Dan | 04-strike-low, 13-advance-lunge | Both drawn at a smaller scale (the afro and head shrink). Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |

### Group C: the 12 dialogue poses for every fighter (nice to have, high value for Story)

Reference: Some guy named Steve's `33-talk.webp` … `44-shrug.webp`. Each request covers every fighter except Steve (40 fighters, including the eight of group A once their packs exist). Draw each fighter in character: props and quirks from their own pack. Order: the Story lane's casting order; until it publishes one, Auntie Parry and Master Bento Blitz first.

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-DLG-01 | Every fighter except Steve | `33-talk` | Talking to someone on their left (screen right): mouth open mid-word, one hand open, palm up, at chest height. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/33-talk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-02 | Every fighter except Steve | `34-talk-gesture` | Mid-sentence with a bigger gesture: hand out to the side, eyebrows up, explaining. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/34-talk-gesture.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-03 | Every fighter except Steve | `35-point` | Pointing firmly at someone off to the right, arm straight, mouth open (an accusation or 'you!'). | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/35-point.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-04 | Every fighter except Steve | `36-listen` | Listening: weight on one leg, head tilted, hands relaxed or clasped, mouth closed, attentive eyes. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/36-listen.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-05 | Every fighter except Steve | `37-surprised` | Startled: both hands up and open, eyes wide, mouth open, leaning back. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/37-surprised.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-06 | Every fighter except Steve | `38-laugh` | Laughing: eyes squeezed shut, head back, one hand on the belly. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/38-laugh.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-07 | Every fighter except Steve | `39-sad` | Downcast: shoulders slumped, eyes lowered, arms hanging, a small frown. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/39-sad.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-08 | Every fighter except Steve | `40-annoyed` | Annoyed: one hand on the hip, brows down, lips pressed, looking sideways. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/40-annoyed.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-09 | Every fighter except Steve | `41-walk` | Mid-stride walking to the right, arms swinging naturally. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/41-walk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-10 | Every fighter except Steve | `42-sit` | Sitting cross-legged on the floor, hands on knees, facing the viewer three-quarters right. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/42-sit.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-11 | Every fighter except Steve | `43-arms-crossed` | Standing with arms crossed, chin up, unimpressed. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/43-arms-crossed.png` | Transparent | Mat: waiting while the other fighter shops; Story stage beats | Nice to have |
| SPR-DLG-12 | Every fighter except Steve | `44-shrug` | Shrugging: both palms up at shoulder height, eyebrows raised, a lopsided mouth. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/44-shrug.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |

### Group D: six mat poses, 45-50, for all 41 (nice to have, after the owner sees A and B)

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-MAT-45 | All 41 fighters | `45-idle-breath` | Ready Stance mid-breath: shoulders lowered, weight on the back foot, a slight sway; must read as the same stance as 01. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/45-idle-breath.png` | Transparent | A slow idle alternation during long human turns on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-46 | All 41 fighters | `46-card-play` | Slapping a playing card down on the mat in front of them, the other hand on the hip. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/46-card-play.png` | Transparent | Playing a non-attack card (Technique, Kata, Location) on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-47 | All 41 fighters | `47-hand-check` | Holding a fan of five cards close to the chest, eyes narrowed over the top. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/47-hand-check.png` | Transparent | Your own Draw phase; waiting during a long Market phase (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-48 | All 41 fighters | `48-bow` | A formal dojo bow from the waist, fists at the sides, eyes down. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/48-bow.png` | Transparent | The opening face-off on the mat and the bout reel, before Entrance (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-49 | All 41 fighters | `49-tag-out` | Stepping back and to the left with one hand raised to tag a teammate, looking back over the shoulder. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/49-tag-out.png` | Transparent | Tag Team: the fighter leaving the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-50 | All 41 fighters | `50-cheer` | Both fists in the air, mouth wide open, cheering from the side. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/50-cheer.png` | Transparent | Tag Team bench; a teammate's win (needs a pose ID and an acting line when it lands) | Nice to have |.md` and
`docs/for-chatgpt/ACTIVE-REQUESTS.md`. Shared rules for every sprite request:

- **Style:** match the fighter's own `portrait.webp` and, for an existing pack, its own sprites; most packs (for
  example `app/assets/fighters/sensei-ducktape/sprites/`) have a layered cut-paper and felt craft look, soft warm ink outline, flat
  even light from the upper left, a thin paper edge highlight, chunky proportions (about 3.5 heads tall), no cast
  shadow on the ground.
- **Canvas:** 1147x1372 (or 2294x2744), transparent PNG, figure facing right, feet on the ground line at y = 1360 in
  every standing pose, the same scale in every pose (head the same size), nothing touching the edges.
- **Delivery:** `app/assets/fighters/<slug>/sprites/NN-<pose>.png`. The art intake converts it to WebP and makes the
  phone twin; no other step.

### Group A: the eight missing packs (needed to ship)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-SET-034 | The Belt Collector (`the-belt-collector`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A stocky, bald, scowling man with heavy brows, barefoot, wrapped head to toe in a robe made of dozens of striped martial-arts belts (every colour, layered like bandages) with a black belt knotted at the waist. His portrait faces left: draw the pack facing right. Signature attack: whipping a loose belt like a lasso; Use Item: tightening a new belt round his waist; Victory: holding a fresh belt overhead like a trophy. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-belt-collector/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-035 | The Nerfhammer (`the-nerfhammer`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A broad, bearded viking-style fighter in a horned helmet, red tunic, brown trousers, fur-trimmed boots and a gold belt buckle, carrying a huge grey foam mallet stamped with a yellow down arrow. Strikes swing the mallet (soft, squashy, comic, never bloody); Signature attack: an overhead slam that squashes the foam flat; Guard: the mallet head held up as a shield. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-nerfhammer/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-036 | The Rebooter (`the-rebooter`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A friendly blue-grey robot with a boxy head, a screen face with a simple smile, an antenna, a chest panel showing a circular reboot arrow, and segmented limbs. Hit and status poses show the screen glitching (static, a spinning wait icon); Knockdown: powered down with an empty screen; Get Up and Recover: the reboot arrow glowing; Victory: a big smiley on the screen. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/the-rebooter/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-037 | Three Squirrels in One Gi (`three-squirrels-in-one-gi`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | Three squirrels stacked inside one green gi with an orange belt: a red-orange squirrel with a headband on top (the face), a brown squirrel in the middle holding a clipboard, a grey squirrel peeking out at the bottom, tails sticking out at odd places. Keep all three visible in every pose; hits make the stack wobble apart a little; Signature attack: the three spring out at once; Defeat: the gi slumped with three sets of ears poking out. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/three-squirrels-in-one-gi/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-038 | Tia Three Gates (`tia-three-gates`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with dark hair in two long braids, a cream gi with red trim and red cuffs, a teal belt hung with three small gate charms (red, yellow and teal), yellow-and-red shoes. Precise, upright stance. Signature attack: three quick strikes with a gate charm lighting up for each; Focus and Kata: one hand raised, palm out, the charms glowing. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/tia-three-gates/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-039 | Venue Val (`venue-val`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A cheerful event organiser in a plum gi with a teal belt, a high ponytail, a lanyard badge, holding a fan of seating cards in one hand and a folded venue map in the other. Strikes use the clipboard of cards and the map as props (comic, not sharp); Use Item: checking the map; Thinking: tapping the cards against her chin; Victory: fanning the cards like a winning hand. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/venue-val/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-040 | Wavey Davey (`wavey-davey`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | An orange inflatable tube fighter (an air-dancer tube in three bulging segments) on a dark round base, like Sentry Bobby is a punching bag: no face unless the portrait shows one. Every pose is a bend, wave or wobble of the tube (strikes: the top segment flops forward like a punch; guards: the tube leans back; hits: crumples sideways; Knockdown and Defeat: deflated and folded over the base; Victory: fully upright, arms of air flailing). Keep the base fixed on the ground line. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/wavey-davey/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |
| SPR-SET-041 | Whirlwind Wynn (`whirlwind-wynn`) | All 32: 01-ready-stance, 02-strike-high, 03-strike-mid, 04-strike-low, 05-guard-high, 06-guard-mid, 07-guard-low, 08-block-impact, 09-hit-reel, 10-dodge, 11-attack-windup, 12-attack-recovery, 13-advance-lunge, 14-retreat, 15-counterattack, 16-knockdown, 17-get-up, 18-critical-strike, 19-critical-impact, 20-focus, 21-kata, 22-use-item, 23-signature-attack, 24-power-up, 25-recover-heal, 26-thinking, 27-status-affliction, 28-weakened, 29-entrance, 30-taunt, 31-victory, 32-defeat | A young woman with two puffs of hair tied high, a navy gi with a coral-red sash and teal swirl trims, barefoot, fast and spinning. Strikes are spinning kicks with curling wind ribbons in coral and teal; Dodge and Retreat: a spin with ribbons trailing; Signature attack: a tornado kick wrapped in ribbons; Victory: arms out, ribbons settling. Each pose as the contract names it (see Sensei Ducktape's pack for the meaning of each). | 1147x1372 (or 2x) PNG, one file per pose, `app/assets/fighters/whirlwind-wynn/sprites/NN-<pose>.png` | Transparent | Live mat, bout reel, live dock, K.O. comic and poster, Story stage and boards | Needed to ship |

### Group B: fixes to existing packs (re-export or single redraws)

| ID | Character | Poses | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-FIX-01 | Custodian Kwon | All 32 | No redraw: re-export on the 1147x1372 canvas (today 1148x1371) with the feet on y = 1360 (today about 18 px higher in most poses). Masters are in `art-sources/app/assets/fighters/custodian-kwon/sprites/`. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-02 | Honorable Trash Panda | 01-ready-stance (and any standing pose off the line) | Ready Stance floats about 66 px above the ground line (feet at 94.3% of the canvas). Move the figure down so the feet sit on y = 1360; same for standing poses that float (11 attack wind-up, 12 attack recovery, 14 retreat, 30 taunt). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-03 | Sentry Bobby | 01-ready-stance and the upright poses | The base floats about 41 px above the ground line in Ready Stance. Put the base on y = 1360 in every upright pose (Defeat lying on its side is right). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-04 | Some guy named Steve | 16-knockdown | Drawn at a much smaller scale than his other poses. Redraw at the pack's scale (head the same size as in 09 Hit Reel). | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-05 | Coupon Carl | 13-advance-lunge | Drawn smaller than the rest of his pack. Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |
| SPR-FIX-06 | Disco Dojo Dan | 04-strike-low, 13-advance-lunge | Both drawn at a smaller scale (the afro and head shrink). Redraw at the pack's scale. | 1147x1372 PNG, same file names | Transparent | Live mat and bout reel | Nice to have |

### Group C: the 12 dialogue poses for every fighter (nice to have, high value for Story)

Reference: Some guy named Steve's `33-talk.webp` … `44-shrug.webp`. Each request covers every fighter except Steve (40 fighters, including the eight of group A once their packs exist). Draw each fighter in character: props and quirks from their own pack. Order: the Story lane's casting order; until it publishes one, Auntie Parry and Master Bento Blitz first.

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-DLG-01 | Every fighter except Steve | `33-talk` | Talking to someone on their left (screen right): mouth open mid-word, one hand open, palm up, at chest height. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/33-talk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-02 | Every fighter except Steve | `34-talk-gesture` | Mid-sentence with a bigger gesture: hand out to the side, eyebrows up, explaining. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/34-talk-gesture.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-03 | Every fighter except Steve | `35-point` | Pointing firmly at someone off to the right, arm straight, mouth open (an accusation or 'you!'). | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/35-point.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-04 | Every fighter except Steve | `36-listen` | Listening: weight on one leg, head tilted, hands relaxed or clasped, mouth closed, attentive eyes. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/36-listen.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-05 | Every fighter except Steve | `37-surprised` | Startled: both hands up and open, eyes wide, mouth open, leaning back. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/37-surprised.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-06 | Every fighter except Steve | `38-laugh` | Laughing: eyes squeezed shut, head back, one hand on the belly. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/38-laugh.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-07 | Every fighter except Steve | `39-sad` | Downcast: shoulders slumped, eyes lowered, arms hanging, a small frown. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/39-sad.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-08 | Every fighter except Steve | `40-annoyed` | Annoyed: one hand on the hip, brows down, lips pressed, looking sideways. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/40-annoyed.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-09 | Every fighter except Steve | `41-walk` | Mid-stride walking to the right, arms swinging naturally. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/41-walk.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-10 | Every fighter except Steve | `42-sit` | Sitting cross-legged on the floor, hands on knees, facing the viewer three-quarters right. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/42-sit.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |
| SPR-DLG-11 | Every fighter except Steve | `43-arms-crossed` | Standing with arms crossed, chin up, unimpressed. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/43-arms-crossed.png` | Transparent | Mat: waiting while the other fighter shops; Story stage beats | Nice to have |
| SPR-DLG-12 | Every fighter except Steve | `44-shrug` | Shrugging: both palms up at shoulder height, eyebrows raised, a lopsided mouth. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/44-shrug.png` | Transparent | Story stage beats (a beat's `pose`), Story boards | Nice to have |

### Group D: six mat poses, 45-50, for all 41 (nice to have, after the owner sees A and B)

| ID | Character | Pose | Description | Size / format | Background | Where used | Priority |
|---|---|---|---|---|---|---|---|
| SPR-MAT-45 | All 41 fighters | `45-idle-breath` | Ready Stance mid-breath: shoulders lowered, weight on the back foot, a slight sway; must read as the same stance as 01. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/45-idle-breath.png` | Transparent | A slow idle alternation during long human turns on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-46 | All 41 fighters | `46-card-play` | Slapping a playing card down on the mat in front of them, the other hand on the hip. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/46-card-play.png` | Transparent | Playing a non-attack card (Technique, Kata, Location) on the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-47 | All 41 fighters | `47-hand-check` | Holding a fan of five cards close to the chest, eyes narrowed over the top. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/47-hand-check.png` | Transparent | Your own Draw phase; waiting during a long Market phase (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-48 | All 41 fighters | `48-bow` | A formal dojo bow from the waist, fists at the sides, eyes down. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/48-bow.png` | Transparent | The opening face-off on the mat and the bout reel, before Entrance (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-49 | All 41 fighters | `49-tag-out` | Stepping back and to the left with one hand raised to tag a teammate, looking back over the shoulder. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/49-tag-out.png` | Transparent | Tag Team: the fighter leaving the mat (needs a pose ID and an acting line when it lands) | Nice to have |
| SPR-MAT-50 | All 41 fighters | `50-cheer` | Both fists in the air, mouth wide open, cheering from the side. | 1147x1372 PNG, `app/assets/fighters/<slug>/sprites/50-cheer.png` | Transparent | Tag Team bench; a teammate's win (needs a pose ID and an acting line when it lands) | Nice to have |
