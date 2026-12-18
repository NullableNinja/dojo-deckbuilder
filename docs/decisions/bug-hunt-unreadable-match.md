# Decisions: fix/unreadable-match-notice (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. The optional follow-up from the lead's review of #278.

| ID | Decision | Why |
| --- | --- | --- |
| BH-UM-1 | A saved match the mat can't read shows one notice, "This match can't be read, so it can't be played on. Your career and progress are safe.", with Back, and Remove when it is the mat's own save | The mat showed nothing and closed. A resumed save that wouldn't restore was deleted without asking. The save is now kept until the player removes it: a later build may read it again. |
| BH-UM-2 | The retired-match slip becomes `MatchNotice` (a kind and its actions); `RetiredMatchNotice` wraps it | One slip, one look and one set of tokens for both reasons a match can't open; nothing new to style. |
| BH-UM-3 | A save from another rules version is still let go quietly, as before | That case is a deliberate discard on a rules change, not an unreadable save. It is out of scope here. |
