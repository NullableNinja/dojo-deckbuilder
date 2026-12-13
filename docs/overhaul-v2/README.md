# Paper-Fu overhaul assets v2

Art and copy for Story Mode, Corporate Ladder, and Boss Blitz V2. The package uses the December 13 approval sheet and Boss V2 decisions, checked against Paper-Fu main at `d60b09d0a3f1698cf9fa1377c036912d8278cff6`. It contains 9 copy files, 49 PNGs, 7 board layout files, and this inventory. The boards and portraits use original generated illustration. The UI marks and frame sequences use original drawn geometry.

## Copy integration

- `reminders.json` has four variants per requested event ID. The application chooses the trigger, opt-in eligibility and rotation. The variants have no scheduling or streak logic.
- `ladder-floors.json` is an ordered array keyed by the one-based floor number. Its seven floor names and job titles match `content/field-test.json`. Bind the dossier to the live Case, modifiers, and prize. Floor 1 describes the normal heal behavior, with attrition reserved for the opt-in burden. Floor 7's `Exit` is display copy.
- `ladder-dice.json` provides 12 outcome lines using `{die}` and `{stop}`. Show each gamble's `costFirst` line before its body. Resolve `{costHp}`, `{target}`, `{odds}`, and `{payout}` from the active rule data. The eight authored gamble IDs are proposal keys. Their cost metadata records the display contract of 1–6 HP and a zero-cost Walk away.
- `loss-lines.json` expects the actual HP gap as `{gap}` and the already-banked benefit as `{headStart}`. Use near-miss copy only when the run qualifies. `hero-cards.json` expects the selected fighter's display name as `{fighter}`. Its four legend keys are presentation keys.
- `daily-climb.json` includes seven weekday lines and twelve Notice headlines. The first five use existing Notice IDs. Proposed future headline IDs are `first-bell-trial`, `stairwell-inspection`, `clipboard-inventory`, `surplus-tray-count`, `early-delivery-window`, `visitor-badge-audit`, and `lift-test`. Pair those with authored rules before displaying them as active Notices.
- `item-plain-words.json` maps 26 exact live IDs to signed display descriptions. It covers Saga Desk Items and Liabilities, the four Story curses, and the Ladder's six boons. The shared Classic Story IDs `desk-leftovers-tub`, `desk-priceless-sleeve`, and `desk-spare-side-key` use current Saga effects. Use source-specific copy if presenting their Classic variants.

## Boss Blitz and Case Files

- `boss-v2-copy.json` uses the ten existing Profile IDs, their exact names, and one copy record per eligible stage. It includes four new Profile designs plus the pilot's approved signature actions. The phase lines follow the build brief's 1 / 2 / 3 convention for Rival / Mini-Boss / Final. Claude binds each memo to the corresponding planned action and counter in the encounter data.
- Resolve Intent memo placeholders from the published action plan. `{power}` in a conditional Strike is base Power; display the posted modifier separately. In `guardUp`, `{condition}` is the duration or expiry clause. In `status` it names the trigger. In `deadline` it names the due action. In `armorPart` it supplies the mitigation clause. Keep those substitutions consistent with the resolved plan and its reachable legal counter.
- Four keys are temporary until their catalog IDs are assigned. Map `PROVISIONAL-stamp-custodian` to The Stamp Custodian, `PROVISIONAL-backlog-registrar` to The Backlog Registrar, `PROVISIONAL-deputy-return-address` to Deputy Return Address, and `PROVISIONAL-cabinets-acting-lock` to The Cabinet's Acting Lock. Their portraits use matching name slugs. Backlog's planned expiry can place a posted Guard. Bind Deputy's repeated-zone trigger to a capped status from the approved vocabulary.
- `case-vending-incident-v2.json` uses the live case ID `refund-denial` and the existing Snack-Fu, Sister Cinder, Warranty Void order. It provides two choices at each intermission. The four Evidence option IDs and the references `cinder-permit-clip`, `cinder-objection-deadline`, `warranty-plating`, and `warranty-claim-deadline` belong to the proposed Case-only encounters. Author the referenced part and clock on each following fight. `exposePart` makes a part targetable on the first normal Attack without applying its mitigation ahead of schedule. Breaking it early cancels its deployment. `addDeadlineTurns` adds one to the authored starting count. Save the evidence with the active attempt and offer fresh choices on a new attempt.

## Art integration

- Ladder boards are opaque 2160×3840 PNGs. Each paired `floor-N.json` gives the unscaled source-pixel centers from the upper-left corner, with seven to nine stops in reading order and a separate corridor anchor. Use the canonical dealt route to decide each stop's icon and label. Reserve the corridor for the half-floor dice UI when the run calls for it. Floor 7 has no extra half-floor roll.
- Ladder and Blitz portraits are transparent 1200×1200 busts. The Cone, Clipwell, and Warranty files marked `phase-2` are alternate poses. A pose is an art slot and can be used for an introduction or a later phase when the encounter has one. Clipwell's alternate pose is a Blitz asset. Story appearances follow the Renewal Hearing canon.
- The four Ladder badges have 800×800 canvases. The Warranty and Acting Lock overlays are registered to their 800×800 canvases. Keep the same placement across damage states. The clock is 600×600. Place the live digits near (300, 305) within the blank inner radius of 147 px.
- The 1200×600 memo frame keeps x=145–875 and y=124–470 clear for UI text. The 256×256 icons map to `strike`, `guardUp`, `status`, `deadline`, and `armorPart`, using filenames `strike`, `guard`, `status`, `deadline`, and `part` respectively. The notification folder contains the same monochrome mark at 96×96 and 192×192.
- The FX atlases use 512×512 cells, ordered left to right and then top to bottom. Files have no gutters. Coordinates are in source pixels. Use the static cells for quiet or reduced-motion rendering. The game sets animation timing.

| FX asset | Grid | Use |
| --- | --- | --- |
| `paper-confetti.png` | 4×3 | 12 separate paper pieces |
| `ink-splat-rings.png` | 2×2 | 4 ring variants |
| `brass-stamp-slam.png` | 3×2 | 6 expanding dust-ring frames. Cell 2, zero-based, works as the still. |
| `tape-flap.png` | 2×2 | 4 tape-strip variations |
| `dice-tray-felt-light.png`, `dice-tray-felt-dark.png` | 1×1 each | Light and dark tray inserts |
| `lucky-die.png` | 1×1 | Static Lucky Die icon |
| `file-folder-slam.png` | 3×2 | 6 entrance frames. Cell 5, zero-based, is the settled folder. |
| `page-tear.png` | 3×2 | 6 phase-change frames. Cell 3, zero-based, works as the still. |

## File inventory

All sizes are uncompressed bytes.

| File | Bytes |
| --- | ---: |
| `README.md` | 10,648 |
| `overhaul-art/bosses/memo/icon-deadline.png` | 23,081 |
| `overhaul-art/bosses/memo/icon-guard.png` | 13,848 |
| `overhaul-art/bosses/memo/icon-part.png` | 16,673 |
| `overhaul-art/bosses/memo/icon-status.png` | 12,808 |
| `overhaul-art/bosses/memo/icon-strike.png` | 14,101 |
| `overhaul-art/bosses/memo/intent-memo-frame.png` | 49,461 |
| `overhaul-art/bosses/parts/acting-lock-broken.png` | 79,286 |
| `overhaul-art/bosses/parts/acting-lock-cracked.png` | 76,350 |
| `overhaul-art/bosses/parts/acting-lock-intact.png` | 62,685 |
| `overhaul-art/bosses/parts/deadline-clock-face.png` | 110,330 |
| `overhaul-art/bosses/parts/warranty-plating-broken.png` | 114,097 |
| `overhaul-art/bosses/parts/warranty-plating-cracked.png` | 102,949 |
| `overhaul-art/bosses/parts/warranty-plating-intact.png` | 78,045 |
| `overhaul-art/bosses/portraits/captain-cone-phase-2.png` | 782,616 |
| `overhaul-art/bosses/portraits/deputy-return-address.png` | 909,886 |
| `overhaul-art/bosses/portraits/director-clipwell-phase-2.png` | 848,034 |
| `overhaul-art/bosses/portraits/the-backlog-registrar.png` | 930,658 |
| `overhaul-art/bosses/portraits/the-cabinets-acting-lock.png` | 892,536 |
| `overhaul-art/bosses/portraits/the-stamp-custodian.png` | 882,834 |
| `overhaul-art/bosses/portraits/the-warranty-void-phase-2.png` | 815,587 |
| `overhaul-art/fx/brass-stamp-slam.png` | 152,234 |
| `overhaul-art/fx/dice-tray-felt-dark.png` | 118,897 |
| `overhaul-art/fx/dice-tray-felt-light.png` | 142,398 |
| `overhaul-art/fx/file-folder-slam.png` | 145,455 |
| `overhaul-art/fx/ink-splat-rings.png` | 204,367 |
| `overhaul-art/fx/lucky-die.png` | 43,546 |
| `overhaul-art/fx/page-tear.png` | 240,836 |
| `overhaul-art/fx/paper-confetti.png` | 266,209 |
| `overhaul-art/fx/tape-flap.png` | 164,593 |
| `overhaul-art/ladder/badges/floor-cleared-stamp.png` | 152,913 |
| `overhaul-art/ladder/badges/hired-stamp.png` | 143,677 |
| `overhaul-art/ladder/badges/probation-passed-seal.png` | 187,405 |
| `overhaul-art/ladder/badges/temporary-badge.png` | 104,956 |
| `overhaul-art/ladder/bosses/floor-1-head-of-sorting.png` | 837,695 |
| `overhaul-art/ladder/bosses/floor-2-key-operator.png` | 827,736 |
| `overhaul-art/ladder/bosses/floor-3-seating-chart-czar.png` | 945,769 |
| `overhaul-art/ladder/bosses/floor-4-fridge-monitor.png` | 795,989 |
| `overhaul-art/ladder/bosses/floor-5-grievance-officer.png` | 806,011 |
| `overhaul-art/ladder/bosses/floor-6-sysadmin-on-call.png` | 852,283 |
| `overhaul-art/ladder/bosses/floor-7-chair-of-the-board.png` | 917,335 |
| `overhaul-art/ladder/floors/floor-1.json` | 452 |
| `overhaul-art/ladder/floors/floor-1.png` | 2,579,573 |
| `overhaul-art/ladder/floors/floor-2.json` | 497 |
| `overhaul-art/ladder/floors/floor-2.png` | 2,302,644 |
| `overhaul-art/ladder/floors/floor-3.json` | 497 |
| `overhaul-art/ladder/floors/floor-3.png` | 2,040,417 |
| `overhaul-art/ladder/floors/floor-4.json` | 497 |
| `overhaul-art/ladder/floors/floor-4.png` | 2,345,084 |
| `overhaul-art/ladder/floors/floor-5.json` | 543 |
| `overhaul-art/ladder/floors/floor-5.png` | 1,869,185 |
| `overhaul-art/ladder/floors/floor-6.json` | 497 |
| `overhaul-art/ladder/floors/floor-6.png` | 1,945,193 |
| `overhaul-art/ladder/floors/floor-7.json` | 542 |
| `overhaul-art/ladder/floors/floor-7.png` | 2,409,363 |
| `overhaul-art/notifications/notification-mark-192.png` | 2,741 |
| `overhaul-art/notifications/notification-mark-96.png` | 1,557 |
| `overhaul-copy/boss-v2-copy.json` | 20,182 |
| `overhaul-copy/case-vending-incident-v2.json` | 2,737 |
| `overhaul-copy/daily-climb.json` | 1,901 |
| `overhaul-copy/hero-cards.json` | 1,095 |
| `overhaul-copy/item-plain-words.json` | 1,808 |
| `overhaul-copy/ladder-dice.json` | 4,254 |
| `overhaul-copy/ladder-floors.json` | 5,760 |
| `overhaul-copy/loss-lines.json` | 2,008 |
| `overhaul-copy/reminders.json` | 8,204 |
