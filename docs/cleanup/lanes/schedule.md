# Compressed schedule (generated)

T0 = unfreeze = new repo live (39897db, Dec 12 ~21:55 UTC). Per lane: start when every hard
dependency is merged; merged = start + work (incl. own checks) + 25 min at a merge desk; "merge after" lanes only
order the merge.

**Critical path: lane 03 -> lane 17 -> lane 23 -> lane 37 -> lane 47 -> lane 49 = T+6:30 (6.5 h after unfreeze).**

Peak concurrency: 14 cloud sessions working at once. 5 merge desks (pool; longest remaining chain merges first); worst wait for a desk 35 min. Desk areas (routing hints; any free desk may take a branch): E=12 branches, A=9 branches, B=11 branches, C=9 branches, D=8 branches.

| Lane | Title | Depends on | Hot files held | Work min | Start | Merged | Desk |
|---|---|---|---|---:|---|---|---|
| 01 | Route table out of the shell | — | SHELL | 30 | T+0:00 | T+0:55 | E |
| 02 | Auto-play core: one runtime (M1 + M2 + host + BoutReel) | — | — | 60 | T+0:00 | T+1:40 | A |
| 03 | One run layer: engine/run + engine/ladder | — | LADDER | 60 | T+0:00 | T+1:25 | B |
| 04 | Job Board Phase 1: Dispatch out, fee leak closed | — | PACKS, PLAY | 50 | T+0:00 | T+1:15 | C |
| 05 | Idea foundation F2: scoring vocabulary | — | — | 35 | T+0:00 | T+1:00 | A |
| 06 | Idea foundations F3 + F4: draft runs and ghost shape | — | — | 40 | T+0:00 | T+1:05 | A |
| 07 | Mat split + LP-7 tablet team sheet | — | MAT | 60 | T+0:00 | T+1:30 | D |
| 08 | Economy split + one reward door (fileResult) | — | ECON | 60 | T+0:00 | T+1:45 | A |
| 09 | Engine giants: effect ops table, host() adapters, registries | — | ENGINE | 60 | T+0:00 | T+1:30 | A |
| 10 | Platform: defineRecord stores + typed engine API | — | — | 55 | T+0:00 | T+1:20 | E |
| 11 | Long pages: LP-2 Card Library + LP-5 Rules | — | — | 45 | T+0:30 | T+1:55 | E |
| 12 | Long pages: LP-3 Collection/Forge + Forge and Pack splits | — | — | 55 | T+0:30 | T+1:55 | E |
| 13 | Mode identity, Story renames, reserved words | — | MODES | 40 | T+0:00 | T+1:05 | B |
| 14 | Gameplay fixes (backlog 4, first batch) | — | — | 30 | T+0:45 | T+2:15 | B |
| 15 | (Optional) Content drop-in, steps 0-1: content:check | — | — | 40 | T+1:15 | T+2:20 | E |
| 16 | Auto-play M3: Story Ringside on the runtime | 02, 08 | — | 40 | T+1:45 | T+3:05 | B |
| 17 | Ladder page split + LP-1 + seams | — (merge after 03) | LADDER | 55 | T+0:00 | T+1:50 | B |
| 18 | Auto-play M5: Quarterly Review + Take over | 02, 08 | — | 35 | T+1:45 | T+2:45 | C |
| 19 | Auto-play M6: one bout worker | 02 | — | 30 | T+1:40 | T+2:35 | A |
| 20 | Auto-play M7: replays read the tape | 02 | — | 35 | T+1:40 | T+2:40 | A |
| 21 | Idea foundation F5: one earn-rules PR | 04 | PACKS | 30 | T+1:15 | T+2:10 | C |
| 22 | Cases into Boss Blitz + LP-6 + SetupView split | 04 | PLAY | 50 | T+1:15 | T+2:30 | E |
| 23 | Auto-play M4: Ladder + mid-bout Take over + your agent | 02, 08, 17 | LADDER | 60 | T+1:50 | T+3:20 | B |
| 24 | Job Board Phase 2: a better board | 04 (merge after 21) | — | 40 | T+1:15 | T+2:35 | C |
| 25 | Idea 2: Redo the Meeting | 20 (merge after 21) | RECEIPT | 50 | T+2:40 | T+3:55 | D |
| 26 | Today page (Daily + Job Board + Quarterly + Memo of the Day) | 01, 03, 04 | — | 65 | T+1:25 | T+2:55 | C |
| 27 | Idea 10: Pay Grades | 02, 17 (merge after 21) | — | 40 | T+1:50 | T+3:00 | B |
| 28 | Idea 1: Hiring Round (Temp contract run start) | 02, 06, 17 (merge after 21, 27) | — | 70 | T+1:50 | T+3:25 | B |
| 29 | Ideas 7+8: Former Employees (local) | 06, 17 (merge after 23) | — | 50 | T+1:50 | T+3:45 | B |
| 30 | Idea 3: Hit Your Numbers (Quota) on the mat | 05, 07, 09 (merge after 21, 22) | — | 60 | T+1:30 | T+3:00 | D |
| 31 | Idea 5: Escalate to HR | 02, 07, 09 (merge after 21, 19, 22) | — | 60 | T+1:40 | T+3:25 | D |
| 32 | Idea 4: Office Pool (Bulletin) | 02, 05 (merge after 21) | — | 45 | T+1:40 | T+3:10 | D |
| 33 | Idea 6: Lost & Found | — (merge after 21, 26) | — | 35 | T+1:30 | T+3:30 | C |
| 34 | Job Board Phase 3: bonus clauses + Story epilogue hooks | 05, 24 | — | 45 | T+2:35 | T+3:45 | C |
| 35 | Idea 3b: Quota contracts on Today | 26, 30 (merge after 34) | — | 35 | T+3:00 | T+4:10 | C |
| 36 | Idea 9: Department Rivalry (local) | 32 | — | 35 | T+3:10 | T+4:10 | D |
| 37 | Auto-play M9: delete the copies, one Auto button | 07, 16, 18, 19, 20, 23 | MAT | 40 | T+3:20 | T+4:25 | A |
| 38 | The menu (16 -> 12 modes, drawers 6+3 -> 4+1) | 01, 13, 22, 26 | SHELL, MODES | 40 | T+2:55 | T+4:00 | E |
| 39 | Cloud: Migration 3 community (ghosts, pulls, rivalry) | 06 (merge after 21, 29, 33, 36) | — | 45 | T+2:30 | T+4:35 | E |
| 40 | Clean code: shared shells (VerdictPanel, launch, progress tracker) | — | — | 40 | T+1:00 | T+2:05 | E |
| 41 | Clean Code sweep: mat + result + replay | 25, 30, 31, 37, 40 | MAT, RECEIPT | 40 | T+4:25 | T+5:30 | D |
| 42 | Clean Code sweep: story | 13, 14, 16, 19, 26, 40 | — | 40 | T+3:05 | T+4:10 | B |
| 43 | Clean Code sweep: ladder | 23, 27, 28, 29, 40 | LADDER | 40 | T+3:45 | T+4:50 | B |
| 44 | Clean Code sweep: today + home | 18, 33, 34, 35, 36, 40 | — | 40 | T+4:10 | T+5:15 | C |
| 45 | Clean Code sweep: career + collection + cards + forge | 08, 11, 12, 19, 27, 33, 40 | ECON | 40 | T+3:30 | T+4:35 | E |
| 46 | Clean Code sweep: shell + platform + ui + learn + play | 10, 11, 20, 22, 25, 31, 38, 40 | SHELL, PLAY | 40 | T+4:00 | T+5:05 | E |
| 47 | Clean Code sweep: engine + tests | 08, 09, 30, 31, 34, 37 | ENGINE | 45 | T+4:25 | T+5:35 | A |
| 48 | Office Memos rules builder | 26, 30, 31 (merge after 38, 35) | — | 75 | T+3:25 | T+5:05 | D |
| 49 | Final: globals.css, conventions, theme audit | 38, 39, 41, 42, 43, 44, 45, 46, 47, 48 | CSS | 30 | T+5:35 | T+6:30 | E |

## Concurrency profile (every 15 min: sessions working / branches at or waiting for a desk)

T+0:00 ############ 12 (0 at desks)
T+0:15 ############ 12 (0 at desks)
T+0:30 ############# 13 (1 at desks)
T+0:45 ########### 11 (4 at desks)
T+1:00 #### 4 (10 at desks)
T+1:15 ###### 6 (9 at desks)
T+1:30 ######## 8 (6 at desks)
T+1:45 ############ 12 (6 at desks)
T+2:00 ############## 14 (5 at desks)
T+2:15 ########## 10 (6 at desks)
T+2:30 ##### 5 (10 at desks)
T+2:45 ##### 5 (8 at desks)
T+3:00 ##### 5 (7 at desks)
T+3:15 ###### 6 (6 at desks)
T+3:30 ####### 7 (4 at desks)
T+3:45 #### 4 (6 at desks)
T+4:00 #### 4 (5 at desks)
T+4:15 #### 4 (3 at desks)
T+4:30 ##### 5 (3 at desks)
T+4:45 ### 3 (3 at desks)
T+5:00 ## 2 (3 at desks)
T+5:15  0 (2 at desks)
T+5:30  0 (1 at desks)
T+5:45 # 1 (0 at desks)
T+6:00 # 1 (0 at desks)
T+6:15  0 (1 at desks)
T+6:30  0 (0 at desks)

## Hot-file ownership timeline (one owner at a time)

- mat: app/mat/match-table.tsx [quick-duel-table.tsx], app/mat/phone-mat.tsx, app/mat/mat.css [playtest.css]: 07 (T+0:00-T+1:30) -> 37 (T+3:20-T+4:25) -> 41 (T+4:25-T+5:30)
- receipt: app/result/match-result.tsx: 25 (T+2:40-T+3:55) -> 41 (T+4:25-T+5:30)
- content/packs.json: 04 (T+0:00-T+1:15) -> 21 (T+1:15-T+2:10)
- Ladder files: app/ladder/* [field-test*, ladder-*], engine/ladder/* (owned per file: 03 run rules, 17 page split, then 23/27/28/29 each own the files their brief lists): 03 (T+0:00-T+1:25) -> 17 (T+0:00-T+1:50) -> 23 (T+1:50-T+3:20) -> 43 (T+3:45-T+4:50)
- shell: app/shell/companion-app.tsx, app/shell/site-navigation.ts: 01 (T+0:00-T+0:55) -> 38 (T+2:55-T+4:00) -> 46 (T+4:00-T+5:05)
- app/play/play-setup.tsx [playtest.tsx]: 04 (T+0:00-T+1:15) -> 22 (T+1:15-T+2:30) -> 46 (T+4:00-T+5:05)
- engine/economy/collection.mjs [engine/collection.mjs] + app/career/career.ts: 08 (T+0:00-T+1:45) -> 45 (T+3:30-T+4:35)
- app/ui/globals.css [app/globals.css]: 49 (T+5:35-T+6:30)
- engine core: engine/game.mjs [second-printing-game.mjs], engine/game-base.mjs [core.mjs], engine/effects/effect-program.mjs: 09 (T+0:00-T+1:30) -> 47 (T+4:25-T+5:35)
- content/modes.json: 13 (T+0:00-T+1:05) -> 38 (T+2:55-T+4:00)
