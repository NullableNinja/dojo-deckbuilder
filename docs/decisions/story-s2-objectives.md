# Decisions: story/s2-objectives (Story lane, build slice S2)

Design: docs/story/rebuild-2026-12.md §5.3 (objective vocabulary) and §7 (S2).

| ID | Decision | Why |
|---|---|---|
| S2-1 | Objectives are resolvers in `engine/story/objectives.mjs`, one per `objective.kind`, called at six moments: a landing, a pass, a lap's end, a lost bout, the open gate, and the end of every action. No resolver names a chapter, case or fighter | Rebuild §5.3 (P-207): the kinds are data words; W4 found every objective was one counter |
| S2-2 | The marked spaces (`tile.objective`) mean "goal" to the counting kinds (collect, key, exact) and "keep clear" to `avoid` and `escort`; `deliver` and `escort` name `pickup` and `dropoff` spaces | One board flag the art and validator already know, read by kind; no second marking scheme |
| S2-3 | `deliver`: a lost fight knocks the thing loose (pick it up again); `escort`: landing on or passing a marked space loses the Witness, a lost fight does not. Either finishes by landing on or passing the dropoff | Rebuild §5.3's two carrying kinds differ by what loses the thing; passing counts so the Front Desk can be a dropoff |
| S2-4 | `avoid`: a lap that ends with no more marked landings than `allowed` (default 0) files the goal; a spoiled lap resets at the Front Desk | "Finish the lap without landing on N marked hazards" (§5.3), with a retry each lap |
| S2-5 | `underRolls` (`count` rolls) and `hold` (`line` HP) are filed at the open gate and missed for good the moment the line breaks; their gate may not wait on `objectiveDone` | The goal is decided at the gate, so a gate waiting on it would never open early |
| S2-6 | A goal is a board bonus: missing one never ends a run. The strip shows its state in words ("2/3", "carrying", "not picked up yet", "4/15 rolls", "HP 18, line 10", "done", "missed") | The HUD shows each kind's progress (§7 S2) |
| S2-7 | Counting kinds still file a marked space as taken after the goal is met | Keeps every equivalence digest byte-identical |
| S2-8 | Carl's case uses `deliver` (the four-cent receipt from the locked cupboard to the Front Desk); Karen's uses `underRolls` (15 rolls). Sim, 200 seeds: Carl's goal is met in 22% of runs (12% as a key goal), Karen's in 55% | Rebuild §6.1 assigns these kinds to these cases; 15 rolls is the sim median, so about half the runs make it |
| S2-9 | The S1-16 follow-ups (trim stops to four boxes; Bobby's payoff) go in their own PR | One lane, one focused PR |
