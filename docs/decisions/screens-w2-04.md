# Decisions: screens/w2-04-one-lead (design study W2-04)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-52 | Home has one lead at every width: `homeLead()` moves to app/home/home-lead.ts (pure, tested), and both the phone card and the wide stage draw it. The order is unchanged from the phone: a kept match, then a Ladder run, then Orientation Day for a new player, then a Story run, then "The Corporate Ladder · Start a run". The wide stage's own "Pick your fight. / Play" copy is gone. | Desktop and phone led with different things for the same save (desktop: "Pick your fight → Quick Duel", phone: the Ladder). |
| SN-53 | The wide-screen Orientation Day band is removed: on desktop, as on a phone since W1-06, Orientation Day *is* the lead ("Fight the Dummy" plus a quiet "I know the drill"). Its styles go with it. | A new player's desktop Home had two leads stacked, each with its own orange button. |
| SN-54 | The wide stage keeps its paper standees, but stands someone opposite only for a kept match (the one lead with a real opponent); every other lead stands the fighter alone (`bout-ring--solo`). | A "VS" against an arbitrary sparring partner promised a fight the button doesn't start. |
| SN-55 | The lead's actions are one `action-pair` row (`home-lead-actions`) on both widths, so the pair sits side by side when both fit and stacks full-width when not; the action-groups probe now measures that row instead of the band's. | One primitive, one probe target. |
| SN-56 | Orientation Day as the lead holds the shell's notes on both widths (`ShellHold reason="intro"`), as the band did on desktop. | W1-06 moved the phone invitation into the lead card and lost the hold there. |
| SN-57 | Slow fighter art: each cut-out on Home sits in a `home-fighter-art` box that shows a plain paper standee silhouette (two radial gradients in `--pf-cutout-paper` at 30%) until the image's load event. A placeholder, not art. | A slow connection showed an empty stage. |
| SN-58 | The tablet width stays capped by the existing `max-width: 650px` phone column (inside the study's "about 680px"); no two-column tablet layout. | The cap already holds; two columns would be a second layout to keep in step. |
| SN-59 | The kept match's "N moves filed" note and the "41 fighters on file" note under the wide button are dropped with the wide copy. | They were wide-only; the phone never had them, and one lead means one set of words. |
