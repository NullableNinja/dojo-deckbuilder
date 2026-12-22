# Decisions: Auto's pay said before Fight on the Daily Bout and the Job Board (owner priority B)

Folded into docs/owner-decisions.md by the lead at the end of the push. Source: the Daily lane's Auto-vs-hand audit
(Dec 22): the Daily Bout and the Job Board pay Auto by the general rules (content/packs.json earnRules.autoPlay), and
the Daily page said nothing of it before the bout; the Job Board showed the fee but not the lost Booster Ticket.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| APL-1 | The rules stay | The Daily Bout and the Job Board are gameplay modes, so Auto keeps the general pay rules there (Story's hand-rate exemption is for a mode played for its story). | Lead, Dec 22 (option b) | Decided |
| APL-2 | Said before Fight, in plain words | One line, one component (app/career/auto-pay-line.tsx, words in auto-pay-words.ts, every number from the rules): "On Auto ⓘ: 80% Merit, no Booster Ticket unless you play half the turns. Watch it for full level credit." The ⓘ opens the Field Manual's Auto battle entry, which spells out the rest. A retune changes the words. | Lead, Dec 22 | Done |
| APL-3 | Where | The Daily Bout: in the hero's actions, right after the fight bar and outside it, so the bar pinned on phones keeps its height. The Job Board: under each open contract's fee lines (By hand, Unwatched Auto). | Claude (Daily lane) | Done |
