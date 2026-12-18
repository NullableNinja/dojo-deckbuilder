# Decisions: screens/away-save-format (PR #86)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-3 | Away-sparring saves on format 2: Sparring reports seat both judgements as setup controllers (computer + spec), so their saves are format 2; no migration and no record version bump, because the away record never stored a bout save. | the owner chose the new format (overriding the survey's "keep format 1"); the bout is unchanged, so only the away digest's savedHash was re-recorded. |
