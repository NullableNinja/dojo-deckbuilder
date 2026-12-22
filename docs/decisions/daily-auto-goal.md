# Decisions: Auto plays to the Daily Bout's challenge (owner priority B: Auto must not be punished)

Folded into docs/owner-decisions.md by the lead at the end of the push. Source: the Daily lane's Auto-vs-hand audit
(Dec 22), measured on the real engine: Auto won 83% of 86 sampled Daily Bouts but met the day's challenge (which grants
the card) only 73%, because Auto's styles play to win and the challenge asks for more (a finishing blow, only one card,
a round). The rotation's own proof policy met all 86.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| DAG-1 | Auto aims for the day's goal | A setup may name a goal for a seat (`autoGoal`: the challenge's goal and card). That seat's Auto wraps its chosen style in the challenge's own policy (engine/daily/challenge.mjs challengePolicy, the proof's), in engine/bout/session.mjs `seatPolicy`. Generic: any mode could name a goal; only the Daily does. The computer seat, and a seat a person holds, are untouched. | Lead, Dec 22 (option a) | Done |
| DAG-2 | It survives a resume | The Daily's launch request carries `autoGoal`; the mat keeps it on the setup, so a saved bout resumed later plays to it too. A launch the guard refuses drops it with its event and position. | Claude (Daily lane) | Done |
| DAG-3 | Measured | Same 86 entries, real EngineSession path, Auto in seat 0. Balanced (the default): met 73% → 86% (closer 1/5 → 5/5, hostile-takeover 11/18 → 13/18, hit-your-numbers 6/9 → 6/9), won 83% → 86%. With the goal, Offensive 73%, Defensive 76%, Tempo 77%, Combo hunter 77%. | Claude (Daily lane) | Done; the other styles' floor is with the lead |
| DAG-4 | The other styles, and saying so | Ship as is (lead, Dec 22, option 1): a player's chosen style means something, and the default clears 85%. The Daily's pay line adds, after the pay: "Auto aims for today's challenge. Balanced is best at it." (the default style's name read from content/auto-styles.json). | Lead | Done |
| DAG-5 | Generic, and nothing else moves | `autoGoal` is a plain setup field any mode may name; the engine has no Daily branch (engine/bout/session.mjs `seatPolicy` reads only the field). Every equivalence digest is byte-identical (17/17). | Lead | Done |
