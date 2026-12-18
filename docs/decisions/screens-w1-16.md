# Decisions: screens/w1-16-ink-fill (design study W1-16)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-37 | New fill pair `--pf-blue-fill` / `--pf-on-blue-fill`: light #183f62 / #fffaf0 (unchanged look), dark #2b5580 / #fffaf0 (cream 7.4:1, brass focus 4.0:1). Every active tab, chip, segmented control, band and badge that filled with `--pf-blue` (36 rules in 15 files, the internal Design Lab excluded) uses it; `--pf-blue` stays for lines and text. | In dark `--pf-blue` is pale grey, so every active fill became a grey slab and the "ink-blue structure" was lost. This is the tabs-and-badges part; the wider dark stage question (W2-24) waits for the owner. |
| SN-38 | Card faces keep their own colours (card-face.css is untouched); the Desk tab's open state moves from ink-panel with `--pf-on-blue` (dark text on dark grey in dark mode) to the fill pair. | Cards are printed objects; the Desk tab was unreadable in dark. |
| SN-39 | A Thumb Tab on a deeper page it owns (`aria-current="true"`) gets the brass tick its own page has, on a firm 2px ink outline. | It read as "off" rather than "in here". |
