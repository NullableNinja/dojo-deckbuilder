# Decisions: the Quarterly Review's milestones meet Auto

Folded into docs/owner-decisions.md by the lead at the end of the push. It follows the Auto mode audit
(docs/decisions/daily/auto-mode-audit.md), which found the Quarterly Review punishing Auto even though the review is
always Auto. Lead decision, Dec 22: option A, with the ticket target restated, and the two calls swapped.

| # | Decision | Why |
| --- | --- | --- |
| 1 | The milestones move from 20/40/60/90/120 to **12/25/40/60/90**. Items move with Economy's cap: the third and fourth milestones pay a Ticket Stub and the fifth a Booster Ticket (the first two pay Merit only). | With no call made, the first milestone was reached in 43% of reviews. At 12 it is 63.6%, against the floor of 60%. |
| 2 | Merit per milestone is **25/40/55/65/100** (it was 40/60/80/100/150). | Keeping today's payouts would raise a week's expected Merit by 73%. The lead's cap is +20%, and this gives +19%. Economy (Auto Rewards) set the base and capped items too: see Pay. |
| 3 | The two coaching calls keep their names and their place in the fan. Their plans are now built on the **Combo hunter** style's habits (content/auto-styles.json): All-out offense leans to attack, Cover up to guard. Each call's line was reworded so it stays true. | Today's calls swapped the agent's planned market for a cruder one, so both did slightly worse than making no call. A call must never hurt. |
| 4 | **Floors as data** (content/quarterly-review.json `milestoneFloors`), checked by a slow test (tests/today/quarterly-milestone-floors.test.mjs): with no call made, the first milestone in at least 60% of reviews and the first Booster Ticket milestone in at least 2%; and no call may lower any milestone's share against making no call. | The lead's target 3 as restated. "Lower" means beyond the samples' noise: the upper end of the 95% interval of the paired difference, review by review, must not be below zero. The old Cover up fails this check on the test's own 156 reviews. |
| 5 | The Bosses V3 table (`milestonesByBossRevision.3`) is re-fitted the same way: each tier at the V3 damage reached as often as today's tier is reached, on tests/today/quarterly-v3-neutral.test.mjs's 40 weeks. | That test keeps V3 economy-neutral against today's table, so it has to move with it. |
| — | **Coaching doesn't move outcomes under today's rules.** Bosses V3's raid and agenda are where coaching is meant to matter. | Measured below. Routed by the lead to the Bosses lane. |

## Measured

On main 3ebb6484 (after Economy's K=2 look-ahead, #523), with 624 reviews: 208 ISO weeks from 2027-W01, three leads a week, set up by `weeklySetup` on today's
Boss rules. Each review is played stretch by stretch as the page plays it (scripts/measure/quarterly-milestones.mjs).
A call is held from the first pause to the end.

Share of reviews reaching each of the new milestones:

| Corner | Median damage | 12 | 25 | 40 | 60 | 90 |
| --- | --- | --- | --- | --- | --- | --- |
| No call | 17 | 63.6% | 31.1% | 11.5% | 5.0% | 2.4% |
| All-out offense (new) | 18 | 66.8% | 33.3% | 13.9% | 6.2% | 3.5% |
| Cover up (new) | 17 | 65.1% | 32.7% | 13.0% | 5.9% | 4.2% |
| Reactive (all-out above half HP, else cover up) | 18 | 66.8% | 33.0% | 13.1% | 5.9% | 4.0% |
| Best of a day's three attempts (no call, each call) | 20 | 69.2% | 37.3% | 17.8% | 9.3% | 6.2% |

The old calls, measured on main 947d5190 before the look-ahead change (no call then: 65.1%, 30.4%, 11.2%, 5.0%, 2.6%):

| Corner | Median damage | 12 | 25 | 40 | 60 | 90 |
| --- | --- | --- | --- | --- | --- | --- |
| All-out offense (old, market "power") | 16 | 66.0% | 29.3% | 10.1% | 3.7% | 1.1% |
| Cover up (old, market "guard") | 16 | 65.7% | 28.0% | 9.3% | 3.2% | 0.5% |

Other plans were tried on the same reviews: each of the five Auto styles' habits, and four Combo hunter variants. Only
Combo hunter and two of its variants (the two calls now shipped) never fell below no call at any milestone. Offensive,
Defensive and Initiative each lowered at least one.

**Why coaching hardly matters:** the week's seed fixes the matchup, the Manager's Equipment and the shuffle. The agent
loses most reviews within a few rounds of the first call (the median review deals 17 of the Manager's 250 HP), and a
call changes only how the agent buys and blocks from then on. A day's three attempts with different calls are what a
coach can actually change. Even then, best of three lifts the Booster Ticket milestone from 2.4% to 6.2%, and seven
attempts with every plan tried stay under twice the uncoached rate.

## Pay

From the same 624 reviews, uncoached (Balanced Auto, the opening plan), for one attempt a week. Per-tier reach on
12/25/40/60/90: 63.6%, 31.1%, 11.5%, 5.0% and 2.4%. The match pay is about 6 Merit, a watched loss paid as a Quick Duel
(scripts/measure/bosses-v3-economy.mjs `matchMerit`).

| Per week | Before | New thresholds, old payouts | Shipped |
| --- | --- | --- | --- |
| Milestone Merit | 33.0 | 61.9 | 40.3 |
| Merit, milestones and match | 39.0 | 67.9 (+74%) | 46.3 (**+19%**) |
| Ticket Stubs | 0.165 | 0.426 | 0.165 (0%) |
| Booster Tickets | 0.038 | 0.074 | 0.024 (−37%) |
| Ticket-equivalents (a stub is a third of a ticket, packs.json exchange rate) | 0.093 | 0.216 (+132%) | 0.079 (**−15%**) |

Economy (Auto Rewards lane) set two rules:
- **Merit per week is the base.** Milestones pay once a week, so more attempts earn only the match line. Milestone Merit
  counts in full toward the Clearance Level (its lines carry no `counted`), unlike the bout's own Auto-weighted match
  pay. So the +20% Merit cap is also, very nearly, a +20% cap on level credit.
- **Items are capped at +20% too,** counted in ticket-equivalents. Their placement is one item per higher tier, in tier
  order. It lands below today's, which Economy accepted as within the cap.

## Ship week

Milestone receipts are keyed by week and damage (`weekly:<week>:<damage>`). A player who already filed the old 20
milestone in the week this ships also gets the new 12 and 25 milestones once: at most +65 Merit, once. Accepted by the
lead.

## Not verified

- The Bosses V3 table is fitted to the 120 reviews of the V3-neutral test only, because V3 is not live.
- Players who coach differently from the corners above, such as a mixed sequence of calls chosen bout by bout, were not measured.
- The floors check today's Boss rules. They don't check V3, whose raid has its own targets (docs/bosses-v3.md).
