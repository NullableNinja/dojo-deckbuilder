# Card names: no nine-letter break on faces 101 to 139 px wide

Presentation only. Card names in canonical JSON are unchanged. This follows
[card-name-soft-hyphens.md](card-name-soft-hyphens.md), which limited eight-letter breaks to faces under 90 px and
left nine-letter words for a separate decision. This is that decision.

## The rule

- On a face at least 101 px and under 140 px wide, a nine-letter word in a name of 28 characters or fewer gets no soft
  hyphen. Everywhere else, every name keeps the breaks it has on main.
- Words of ten letters and up keep their break on every face. They are out of scope here.
- The rule uses only the face width and the name's length. No card name or ID appears in code.
- `middleFaceSoftBreak` in app/cards/card-name-breaks.ts gives that copy of the name. `CardNameHeading`
  (app/cards/card-name-heading.tsx) prints it as a third copy, `.pf-name-middle`, beside main's copy and the narrow-face
  copy. app/cards/card-face.css shows it only inside `@container (101px <= width < 140px)`. A name whose three copies
  all read the same is still printed once, as plain text.

## Why

Card names use `text-wrap: balance`. Balance takes any break it is offered if that evens out the lines, even when the
word fits. On main every nine-letter word carries a soft hyphen on every face. So faces 101 to 139 px wide print
"Manda- / tory Training Video" where "Mandatory / Training Video" fits.

The measurement covers all 119 Second Printing names with a nine-letter word (85 distinct words). Each name was laid out
on a cloned face on the built site, once with main's text and once with the nine-letter word left whole. It was measured
at the 18 face widths the routes really render (survey of #play, #cards, #ladder, #home and #forge at the six house
sizes, both themes), and again at every width from 50 to 200 px plus 210, 230, 267.5, 328, 340 and 372.4 px. A
"misuse" is a name where the nine-letter word fits whole but main's soft hyphen breaks it anyway.

| Standard face, 18 surface widths | Count |
|---|---|
| Misuses on main | 147 |
| Misuses this rule removes | 100, across 21 names |
| ... where the name keeps its line count | 74 |
| ... where the name takes one more line (2 to 3) | 26 |
| Names newly clipped by the three-line clamp | 0 |
| Nine-letter words newly broken mid-word, no hyphen (whole 50 to 372 px sweep, both face types) | 0 |

On the two-faces face, main has 234 misuses at the same widths. The rule removes 119 of them (84 keep their line
count, 35 take one more line) across 18 names, again with 0 newly clipped and 0 new mid-word breaks.

The 26 names that take a third line were approved: a whole word on three lines reads better than a word split to even
out two lines. None of them reaches the clamp.

47 misuses are left after the rule: 42 in names longer than 28 characters and 5 on the home card on a tablet (150 px).

### Where the bounds come from

- **101 px.** Below 101 px nine-letter words start to overflow their line, so main's break mends them there. The
  tablet hand's card is `clamp(100px, 12.4vw, 132px)` (app/mat/tablet-mat.css), which is 101.67 px at the house tablet
  size (820 px). A test in tests/collection/card-faces.test.mjs pins that value above 101 px. On a narrower tablet
  (an iPad mini at 768 px) the card is 100 px and keeps main's breaks, which is right for that width.
- **140 px.** The faces where the misuses are all sit between 101 and 131 px: the hand on phones and on the tablet,
  the Library on phones and the home Card of the Day on phones. 142 of main's 147 misuses are there. The one wider
  surface with misuses is the home card on a tablet (150 px, 5 names), which keeps main's breaks. The desktop hand,
  the Library at tablet and desktop sizes and the home card on desktop (168 to 340 px) have none.
- **28 characters.** A longer name needs every break it is offered to stay inside three lines on a middle face.

### Why not a plain width threshold

Dropping the nine-letter break on every face of 101 px and up, for every name, removes 147 misuses on the standard face
but clips 9 names at the surface widths (88 layouts across the sweep), and breaks 2 words mid-letter with no hyphen.
On the two-faces face it clips 16 (116 across the sweep). Limiting it to 101 to 139 px but keeping every name still
clips 8 standard and 13 two-faces names. The 28-character cut is what brings clipping to zero. A cut at 24 characters
also clips nothing, but it removes only 48 standard misuses instead of 100.

## A third copy, not `hyphens: none`

The first plan was `hyphens: none` on the name inside the same container query, set from the name's length. That
suppresses every soft hyphen in the name, not only the nine-letter ones. Six names of 28 characters or fewer also have
a word of ten letters or more (Accordion-Rib Compression, Department-Issue Stopwatch, Corporate Conference Room, ...).
On a middle face those longer words need their break.

The proof sweep (on the built site, both face types, both themes) compared three layouts of each of the 119 names at
every sweep width: the shipped markup, `hyphens: none` on main's markup, and the rule as measured above.

| | 18 surface widths (2,142 layouts per face and theme) | Full sweep (21,896 layouts per face and theme) |
|---|---|---|
| Third copy (shipped) differs from the rule | 0 | 0 |
| `hyphens: none` differs from the rule, standard face | 22 layouts, 4 names | 114 layouts, 4 names |
| `hyphens: none` differs from the rule, two-faces face | 20 layouts, 3 names | 112 layouts, 4 names |

With `hyphens: none`, "Department-Issue Stopwatch" at 101 px broke "Department" mid-word with no hyphen, and
"Accordion-Rib Compression" did the same to "Compression". So the name gets a third whole copy, as #479 did for
eight-letter words (a span around one word renders a fraction of a pixel apart).

The bounds hold at their edges. At 100.9 px and at 140 px the shipped markup lays out every name as main does, and at
101 px and 139.9 px it lays them out as the rule says. Near those edges (101 and 139 px), the rule changes the layout
of 12 to 19 names.

## Accessible name

The rule adds one more `display: none` copy. A screen reader still hears the name once, from the heading's
`aria-label`. `npm run cards:name-check` (run by `npm run a11y:check`) now also forces every face to 117 px, inside the
middle band, as well as to 82 px and to its own width.

## 10+ letters: measured, deferred to the card-by-card copy redesign

Words of 10 or more letters were measured on top of this rule (same method, the same surface widths and a 50–372 px
sweep). 119 names carry one (102 distinct words). With the rule above, balance still takes their soft hyphen where the
word fits whole: 340 times across the surface widths on the standard face (248 without saving a line), 460 on the
two-faces face (357), for example "Clarifi- / cation Kick" at 117 px.

No change that keeps one name copy per band is safe. Dropping the break in the middle copy splits ten-letter words
mid-word at 101–110 px, `hyphens: none` is safe only from 130 px and also drops breaks after hard hyphens, moving this
rule's lower bound up gives back its own nine-letter fixes, and from 140 px up dropping breaks clips names until about
230 px. The best candidate was a fourth copy at 110.5–139 px with no break in 10- and 11-letter words: it removed 124
same-line misuses (145 on two-faces) across 25 names with nothing newly clipped and no new mid-word breaks, but it
saves no lines, needs a fourth hidden copy, and its lower edge sits 0.1 px above the first failing width and 1 px below
Home's card of the day on a phone (111.5 px).

Deferred: the card-by-card copy redesign is the place for it. The preferred future fix is a single-copy fit (a name
that fits its face by its own layout), not more copies. The grids (main, this rule, and the fourth-copy candidate, both
face types, both themes) are on the `shots/l15-missing` branch, folder `card-names/ten-plus-letter/`.
