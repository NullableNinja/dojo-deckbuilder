# Today W2-05 lane: decisions

Rows to fold into docs/owner-decisions.md at the end of the push (branch today/w2-05-lead-with-fight, design study W2-05).

| Decision | Reason | Who | Status |
|---|---|---|---|
| Today W2-05: one "N things open" line, no chip list | The chips under "3 things still open today" repeated the tabs right below them (each tab already carries its dot and its hint), and pushed the day's fight under the fold on a phone. The one line stays; tapping a tab does what a chip did. | Claude (today/w2-05-lead-with-fight) | Done |
| Today W2-05: the fight first, the rule of the day under it | The tabs and the Contract of the Day now come straight after the head, so the fight is on screen one. The Memo of the Day follows the tabs as "Rule of the day", with the same words as before. | Claude (today/w2-05-lead-with-fight) | Done |
| Today W2-05: the "text-link builder" is a link to the house-rules builder | The study's builder for a rule is the Office Memos builder, which lives on the Friends desk (#duel), where house rules play. The rule of the day ends with a plain 44px "Write your own house rules →" link there, shown only when the Friends desk is open to the player. | Claude (today/w2-05-lead-with-fight) | Done |
| Today W2-05: the chip-list name test becomes the W2-05 test | tests/ui/a11y-names.test.mjs pinned the chip list's accessible names. The chips are gone by design, so that test now checks the new layout (the open-count line, no chips, tabs before the rule, the 44px builder link). | Claude (today/w2-05-lead-with-fight) | Done |
