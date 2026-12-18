# Decisions: security review lane, Internal Audit notices (December 2026)

Same columns as `docs/owner-decisions.md`; the lead folds these rows into the main log. Security details stay generic.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| SR-18 | Internal Audit wiring | A guard that refuses or corrects an attempt reports its rule (app/platform/internal-audit.ts); the shell shows that rule's notice from content/audit-notices.json. The report changes nothing: the guard already acted. Reason: data-driven, one tiny bus, copy loaded only when shown. | Claude (security lane) | Done |
| SR-19 | When a notice shows | Once per rule per visit, as waiting news (the cosmetic toast lane): on a quiet Home, never over a match or another page, never pushed out unread. Reason: a joke should never interrupt play. | Claude (security lane) | Done |
| SR-20 | Which variant | The local day picks one of the three variants, so a day always reads the same and the copy rotates. Reason: seeded, no randomness. | Claude (security lane) | Done |
| SR-21 | Honest cases never reported | Another day's Daily Bout or Quarterly launch (queued before midnight) and a Job Board bout from yesterday (crossed midnight) are refused or re-dated as before but not reported. Reason: the notice is for edits, not for players who played late. | Claude (security lane) | Done |
| SR-22 | Cosmetic rewards in the copy | The titles and stamp named in the copy are not granted. Reason: granting anything for a caught edit is a reward decision for the owner (see the PR's question). | Claude (security lane) | Superseded by SR-24 |
| SR-23 | Rules with copy but no guard yet | audit-ledger-mismatch, audit-receipt-replay and audit-overtime are listed as not wired (a test keeps the list honest). Reason: no guard detects them distinctly today; an already-paid receipt is also what an honest reload files. | Claude (security lane) | Open |
| SR-24 | Cosmetic titles in the notice copy | The lead decided (Dec 18): grant the titles and stamp the copy names, as cosmetics only, with no power. Not built yet: owed to the screens lane (the lead passes it on), as a small change through the cosmetics store. | Lead (security lane follow-up) | Decided; owed to the screens lane |
| SR-25 | audit-overtime | The lead decided (Dec 18): no play-time nudges. The game never pushes how long anyone plays, so the overtime notice stays unwired. | Lead (security lane follow-up) | Decided |
