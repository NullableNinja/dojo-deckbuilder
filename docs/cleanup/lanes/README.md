# Great Cleanup lanes

One brief per lane (`lane-01.md` … `lane-49.md`), the timetable (`schedule.md`) and the merge desk procedure
(`merge-desk.md`). Each lane runs in its own cloud session on a `cleanup/lane-XX-*` branch and opens a pull request;
merge desks merge them into `main` in dependency order. The plan behind them is `docs/cleanup/plan.md`.

Every brief carries the same four working rules: this repository only; the guardrails of decision 375 (fast/slow test
tiers, the health ratchet, equivalence digests); content stability while ChatGPT delivers drop-in content; and the
code map of decision 383.
