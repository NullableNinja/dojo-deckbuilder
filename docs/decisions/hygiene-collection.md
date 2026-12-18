# Decisions: AGENTS.md hygiene sweep, collection area

Folded into docs/owner-decisions.md by the lead at the end of the push. The method is HY-1 (docs/decisions/hygiene-shell.md).

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| HY-10 | Collection hex takes a token only where the token is the same colour in both themes | Card backs, diplomas, the pack-card back and the bag label are printed objects that look the same by day and night (decision 190), so their paper, ink, brass and manila become the theme-fixed object tokens: --pf-cutout-paper (#fffaf0), --pf-cutout-ink (#17263a), --pf-object-brass (#c7962e), --pf-object-manila (#dcc48e). Words on the pack ceremony's and pack counter's stage take --pf-on-ink (#fffaf0 in both themes). Each swap is the same colour in both themes, so nothing can move. | Claude (Daily Bout lane) | Done |
| HY-11 | Hex that matches a token in one theme only stays | #f0dca9 and #ecd59c (brass on ink by day / by night), #3b2f17 (manila ink by day), #183f62, #2f6db0, #e3b457 and #16181b match a token in one theme and differ in the other; swapping them would recolour the other theme. So does the `--qd-on-action` fallback (`--pf-on-action` changes at night). | Claude (Daily Bout lane) | Done |
| HY-12 | No dead collection selectors | Every candidate is built at run time from content: `cosmetic-back--${id}`, `wardrobe-frame--${id}`, `wardrobe-context--${slot}`, `reward-chip--${kind}`, `paper-bag--${size}`, `is-${phase}`, `glow-${glow}`. The one green (#3f8f5a) is the green-diploma belt colour, not a guard meaning. | Claude (Daily Bout lane) | Done |
