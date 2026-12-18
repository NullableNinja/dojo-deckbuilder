# Decisions: bosses-v3/drop-v2

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | Boss rules revision 2 is deleted: its game, encounters, roster, Boss copy, fairness checks, sim, mat header, tests and doc. | The owner: don't ship V2; V3 replaces it (docs/bosses-v3.md §3). Saves can break. |
| — | The plan verbs V3 keeps (status, deadline, armorPart, the target helpers) move to `engine/bosses/v3/plan-verbs.mjs`; V2's strike, guardUp and reserveCard go (V3 has its own). `triggerHolds`/`turnScript` move into `v3/encounter.mjs`, `fairnessTable` into `v3/fairness.mjs`. | V3 built on those three V2 files; moving only what V3 calls leaves no dead code behind. |
| — | A setup stamped with a Boss rules revision other than 3 is refused with a named error. | Replaying a V2 save on the original rules would deal a different fight; failing loudly is honest, and saves may break. |
| — | The aim switch's class is `boss-aim` (was `boss-v2-aim`), its rules live in `app/mat/boss-v3.css`. | It is V3's control now; the old name would point readers at deleted code. |
| — | The printed `bossRevision: 2` on Boss Profiles DDB-BPR-CORE-011..014 is left as is. | It only keeps them out of the original-rules Arsenal and the collection (any truthy stamp does); card data changes one card at a time, after sign-off. CORE-011 is dealt by V3 encounters regardless. |
