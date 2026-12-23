# Bosses V3: the flip (Boss Blitz deals revision 3)

| ID | Decision | Why |
|---|---|---|
| F-1 | `content/bosses/v3/roster.json` `live` is `true`: Your ladder, the Cases and the Quarterly Review deal Bosses V3. The Preview tab goes away with it (its tab and address fall back to Your ladder), and V2 stays in the code until #232 deletes it. | Lead order (a) gate → (b) tuning → (c) flip, after #557. Today's Boss Blitz on V2 is a free win on Auto. |
| F-2 | The balance numbers and named misses are #557's (docs/decisions/bosses-v3-p6.md P6-12); the flip moves none of them, because the gate always measures revision 3. | The switch picks which rules a new setup deals; the gate deals V3 directly. |
| F-3 | A Boss Blitz team whose three printed DEF values add up to 7 or less gets one pre-run line: "This team folds under pressure; mix in a sturdier fighter." The threshold and line live in `roster.json` `pressureWarning`; `app/play/team-pressure.ts` reads stats only. It shows under the team on the desk, on the phone ticket and in a Case's task force, as a polite status. | Lead: a team measuring under 15% must be told so. Measured on 96 seeded random teams × 24 ladders with Balanced Auto: DEF total ≤ 7 clears a median 17% (5 of 11 under 15%); 8 clears 25% (5 of 25 under); 9 or more, none of 61 under 15%. DEF total is the stat that sorts the teams; ATK and HP barely do. A threshold of 8 would warn a third of all teams. |
| F-4 | The warning stays a note, never a block: the team can still start. | The stress team (all DEF 2) must be able to "win sometimes"; the player decides. |
