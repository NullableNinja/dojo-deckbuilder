# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-C1 | "How to earn tickets" and the 27 draft Manual entries | The Collection's "How to earn tickets" opens the published Rewards tab (`#manual/rewards`) until the owner approves the drafts; search's new progression shortcuts open only published screens. No draft entry is published by this PR. | Owner | Open (owner question) |
| IP2-E7 | Search finds the progression words (P2-09) | Search-only places (app/shell/search-shortcuts.ts) for Clearance Level, tickets and stubs, Petty Cash, the timesheet and Merit only, sound, dark mode, motion, hand layout and Breakthrough offers, each opening the published screen that shows it (Dojo Record, Pack Counter, the Manual's Rewards tab, the Settings tab or row). Settings was already a search place, so this adds no new exposure. | Claude (L15 improve, pass 2) | Done in improve/p2-search-and-copy |
| IP2-E8 | The quick-K.O. payroll line and the Fundamentals intro (P2-04 copy, P2-10) | A match that ends before the payroll's round reads "Quick K.O. — Payroll files from round 3" (stamp "Quick K.O."), not "Not filed · needs at least 3 rounds"; the Fundamentals intro says "Exams earn Merit when the bout goes 3 rounds or more." and calls Kata Problems optional only once they are open ("Kata Problems open at Clearance Level 6." before). The 3-round rule is unchanged; the number comes from content/packs.json. Settings and its accent toast no longer say "website". | Claude (L15 improve, pass 2) | Done in improve/p2-search-and-copy |
