# Decisions: W2-16, the mat choice sheet as glyph tiles

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| W2-16-1 | The glyph comes from the option's label, by pattern | Engine options carry only a label, so `app/mat/choice-glyph.ts` reads "Gain 2 Focus", "Pay 3 HP" and "Spend your Tempo: +2 Guard" style labels generically: a gain is "+N Noun", a cost "−N Noun", a signed amount ("+1", "×2") stays as written. Never by card or fighter. A label with no amount stays a plain text option, and card options stay cards. Reason: owner rule, no branching on IDs; and no engine change for a presentation item. | Claude (sprites lane) | Done |
| W2-16-2 | The result line: the rest of the label, then the stat it changes | "Spend your Tempo" under "+2 Guard"; "Focus 3 → 4" under "+1 Focus" (Focus and HP only, the seat stats the mat holds; HP capped at full, Focus and HP floored at 0). | Claude (sprites lane) | Done |
| W2-16-3 | Costs in stamp red, gains in ink | `--pf-danger` reads on paper in both themes at the glyph's size; ember stays for action. Green is not used. | Claude (sprites lane) | Done |
| W2-16-4 | Names for keyboard and screen readers | Each tile stays a button with its number-key shortcut; its accessible name is the full option then what it does ("Gain 1 Focus. Focus 3 to 4."). The visual glyph and result are hidden from the reader so nothing is read twice. | Claude (sprites lane) | Done |
| W2-16-5 | No Back button | The engine allows no cancel; the sheet already had no Back, and a test keeps it that way. An option the engine offers (Take nothing, Cancel the Attack) stays in the quieter footer row. | Claude (sprites lane) | Done |
