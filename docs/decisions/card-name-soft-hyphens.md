# Card names: soft hyphens from eight letters

Presentation only. Card names in canonical JSON are unchanged. When a face renders a name, it adds an invisible soft
hyphen (U+00AD) to the name's long words (`softBreak` and `narrowFaceSoftBreak` in app/cards/card-name-breaks.ts,
rendered by `CardNameHeading` in app/cards/card-name-heading.tsx). The browser shows the hyphen only if the line breaks there.

## The rule

- Eight-letter words now get a soft hyphen too. Before, only words of nine or more letters did, so on the narrowest
  faces an eight-letter word broke mid-word with no hyphen: an 82 px face in the sideways phone hand showed "Footwo" /
  "rk". Words of seven letters or fewer are never touched. In a hyphenated name ("Kick-Jam Doorstop"), each part is
  its own word.
- An eight-letter word's break counts only on faces under 90 px wide. A name with an eight-letter word is printed twice
  (`CardNameHeading`, app/cards/card-name-heading.tsx): `.pf-name-wide` with main's breaks, and `.pf-name-narrow` with the
  eight-letter breaks too. app/cards/card-face.css shows the narrow copy only under 90 px. Nine-letter-and-up words keep
  their break on every face, as before. The reason is in the next section. (Since
  [card-name-nine-letter-breaks.md](card-name-nine-letter-breaks.md) such a name has a third copy, `.pf-name-middle`.)
- The break is chosen from the positions nearest the middle that leave at least three letters on each side (unchanged).
  The rules are tried in order, and the first that finds a position wins:
  1. Before a consonant that opens the next syllable: "Head-gear", "Mobi-lity" (unchanged).
  2. Between two consonants that do not belong together: "Back-fist", "Shred-der" (unchanged).
  3. New, narrow faces only: before a common ending (`ing`, `ment`, `ness`, `less`, `ful`, `tion`, `sion`):
     "Knock-ing", "Breath-ing". It never applies where a consonant + l would be cut off from its ending ("Recy-cling").
  4. New, narrow faces only: after a common beginning (`dis`, `mis`, `out`, `over`, `under`, `inter`, `trans`): "Dis-count".
  5. New, narrow faces only: before a consonant pair that opens a syllable after a vowel (`ch`, `th`, `pl`, `br`, ...):
     "Key-chain", "Sta-plers". Pairs starting with s are left out because they usually split ("Cres-cent").
  6. Otherwise the middle (unchanged).
- An eight-letter word has only three places to break, so it often reaches the middle fallback. Rules 3 to 5 catch most
  of those cases. They come after the old rules, so they only replace the middle fallback.
- On every other face, every name prints exactly as on main (`softBreak` is unchanged, checked over all 675 names).
  Rules 3 to 5 would move two longer words there too (Brea-thing -> Breath-ing, Skyb-ridge -> Sky-bridge), and the
  first shots showed balance taking the new break on a 102 px face ("Breath- / ing Drill" where "Breathing / Drill" had
  fitted). So those two words get their new break only on faces under 90 px. Moving rule 3 to the front would also give
  "Throw-ing" and "Train-ing" below, but it would move 24 longer words ("Listen-ing", "Certifica-tion", "Shredd-ing"),
  so that is left for a separate decision.
- No card name or ID appears in code. The tables hold only letter patterns.

## Why the break is limited to narrow faces

Card names (`h3`) use `text-wrap: balance` (app/ui/globals.css). Balance takes any break it is offered if that makes
the lines more even, even when the word fits. With a soft hyphen in every eight-letter word, the first shots showed
"Spar-ring Headgear" in the sideways hand where "Sparring / Headgear" had fitted, "Budget- / Cut Backfist" and "Upward
Mobi- / lity Dropkick" in the Card Library, and "Baron / von Backflip" on the Ladder. In those places no word had been
split before.

Measured on a standard face (a face cloned at each width on the built site; all 150 Second Printing names with an
eight-letter word; "mended" means a word split mid-letter before is not any more):

| Face width | Eight-letter words that overflow the name line (of 124) | Names the soft hyphen mends | Names where balance adds a hyphen the name did not need |
|---|---|---|---|
| 82 px | 115 | 87 | 1 |
| 86 px | 68 | 77 | 3 |
| 88 px | 35 | 44 | 6 |
| 89 px | 17 | 28 | 11 |
| 90 px | 9 | 23 | 14 |
| 91 px | 4 | 16 | 12 |
| 94-98 px | 1 or 2 | 7 to 10 | 10 to 12 |
| 102 px and up | 0 | 0 | 0 |

Up to 88 px the soft hyphen mends at least seven names for each one balance misuses. From about 90 px almost every
eight-letter word fits, the mends fall off and the misuses catch up, so 90 px is the cut. It is a measured number,
not a face size tier (the dense pip tier is everything under 96 px). Between 90 and 101 px, an eight-letter word that
still overflows (9 words at 90 px; 1 or 2 from 94 px, such as Momentum and Kombucha) breaks as it did before.

The narrow copy is a second whole name, not a span around the word with `hyphens: none` switched on by the container
query. The span was tried first. It kept every line where it was, but the shots still differed by up to 956 pixels
(Headbutt, Crescent, Priority, Backflip, Ducktape): text split into separate runs at a span edge is drawn a fraction
of a pixel apart. The hidden copy is `display: none`, so screen readers and the accessible name read the name once.

Nine-letter-and-up words carry their soft hyphen on every face on main, so balance can misuse those breaks too on a
face where the word fits. Nine-letter words now drop their break on faces 101 to 139 px wide:
[card-name-nine-letter-breaks.md](card-name-nine-letter-breaks.md). Words of ten letters and up, or dropping
`text-wrap: balance` from card names, are a separate decision.

## Accessible name

A screen reader hears each name once, as the plain card name:
- The copy that is not shown is `display: none`, never visually hidden (clipped, 1 px). That takes it out of the
  accessibility tree, so browse mode does not read the name twice.
- The heading carries `aria-label` with the plain name (`CardNameHeading`). Chromium keeps soft hyphens in a name
  computed from text: on main, the Library already read "Redun\u00addancy Axe Kick" with a U+00AD inside. The label
  covers every name, nine-letter words included, and changes no pixel.
- A face that is decorative inside a named control (a fighter pick on #play) stays `aria-hidden`, and the control's own
  label names it.

`npm run cards:name-check` (scripts/check/card-name-a11y-check.mjs) checks this in Chromium's accessibility tree on the
built site, for the standard and two-faces faces in the Library and the character card on #play, each at its own width
and at 82 px. `npm run a11y:check` runs it after axe, in the same browser on the same built site, so the CI
accessibility job runs it with no workflow change. It fails if the hidden copy is visually hidden instead (the heading then
holds the name twice), or if the label is dropped (the name then reads with U+00AD).

## Why not CSS `hyphens: auto`

Blink never auto-hyphenates a capitalised word, and every word in a card name is capitalised, so `hyphens: auto`
did nothing in Chrome and Android (PR #438 removed it). A soft hyphen works in every engine, needs no language
dictionary, and puts the break in the same place in every browser.

## Every eight-letter word in a card name

From content/cards.json and content/editions/second-printing/cards.json (675 names, 124 words). Most read well. The
weakest are words with no syllable break three letters from either end: Empl-oyee, Espr-esso, Exch-ange, Stra-ight,
Bagu-ette, Upwar-dly. Thro-wing, Clea-ning, Trai-ning and Figh-ting are also weak, but they follow the same
syllable rule the longer words already use on main ("Liste-ning"). Each is still better than breaking mid-letter
with no hyphen, which is what it replaces.

| Word | Breaks as | In |
|---|---|---|
| Appendix | Appen-dix | Weapon Familiarization: Appendix B |
| Approval | Appro-val | Pending-Approval Palm |
| Approved | Appro-ved | Warranty-Approved Ice Pop; Manager-Approved Trail Mix |
| Argument | Argu-ment | Closing Argument |
| Assembly | Assem-bly | The Warranty Void: Combat Robot Sold Some Assembly Required; Assembly-Chair Storage Room (+1 more) |
| Backfist | Back-fist | Blind-Copy Backfist; Budget-Cut Backfist (+1 more) |
| Backflip | Back-flip | Baron von Backflip |
| Baguette | Bagu-ette | Tactical Baguette |
| Bandages | Banda-ges | Bandages |
| Basement | Base-ment | Basement Lost-Property Office; Archive Basement |
| Beginner | Begin-ner | Beginner's Zoning Permit |
| Birthday | Birth-day | Staff Birthday Party Room |
| Callback | Call-back | Callback Hook |
| Chairman | Chair-man | Chairman Foldwell, Supreme Director of Seating |
| Charging | Char-ging | Charging-Cable Rope Dart |
| Circular | Circu-lar | Circular Memo Kick; Emergency Oxygen Circular |
| Cleaning | Clea-ning | Desktop Spring Cleaning |
| Clearing | Clea-ring | Desk-Clearing Elbow |
| Clipwell | Clip-well | Director Clipwell and the Three Staplers of Doom |
| Collapse | Col-lapse | Raised-Floor Collapse |
| Concrete | Con-crete | Concrete Stairwell Between Departments |
| Confetti | Con-fetti | Toner Confetti Cannon |
| Conveyor | Con-veyor | Canteen Tray-Return Conveyor |
| Corridor | Corri-dor | Rain-Slick Service Corridor |
| Crescent | Cres-cent | Revolving-Door Crescent; In-Tray Crescent (+2 more) |
| Customer | Custo-mer | Last Customer Meditation |
| Delivery | Deli-very | Overnight Delivery Kick; Delivery-Window Body Check |
| Director | Direc-tor | Chairman Foldwell, Supreme Director of Seating; Director Clipwell and the Three Staplers of Doom |
| Discount | Dis-count | Discount Dim Mak |
| Doorstop | Door-stop | Doorstop Front Kick; Kick-Jam Doorstop |
| Dropkick | Drop-kick | Upward Mobility Dropkick |
| Ducktape | Duck-tape | Sensei Ducktape |
| Dumpling | Dum-pling | Stapled Fortune Dumpling |
| Elevator | Eleva-tor | Elevator-Door Elbow; Elevator of Poor Decisions |
| Employee | Empl-oyee | Employee Recreation Cabinet Room |
| Envelope | Enve-lope | Self-Addressed Torso Envelope; Envelope Edge |
| Espresso | Espr-esso | Overtime Espresso |
| Eviction | Evic-tion | Belt-Loop Eviction |
| Exchange | Exch-ange | Lost-Property Exchange Stance; Under-Desk Night Exchange |
| Exploded | Explo-ded | Read the Exploded Diagram |
| Fastener | Faste-ner | Fastener Supply Counter |
| Fighting | Figh-ting | Archive of Practical Fighting Wisdom, Now Upright |
| Flexible | Fle-xible | Flexible Schedule |
| Foldwell | Fold-well | Chairman Foldwell, Supreme Director of Seating |
| Footnote | Foot-note | Footnote Feint |
| Footwork | Foot-work | Footwork Drill; Ledger-Line Footwork |
| Fortress | For-tress | Personnel File Fortress; Fortress Evacuation Drill |
| Fountain | Foun-tain | Leaky Fountain Pen |
| Geometry | Geo-metry | Questionable Geometry |
| Handrail | Hand-rail | Two-Handrail Tuck |
| Haymaker | Hayma-ker | Some-Assembly Haymaker; Quarterly Haymaker |
| Headband | Head-band | Noise-Cancelling Headband |
| Headbutt | Head-butt | Emotional Support Headbutt |
| Headgear | Head-gear | Inspection-Grade Headgear; Sparring Headgear |
| Heritage | Heri-tage | Heritage Training Office |
| Incident | Inci-dent | Ceiling-Fan Incident |
| Interior | Inte-rior | Interior Zen Atrium |
| Internal | Inter-nal | Internal-Mail Block |
| Keychain | Key-chain | Keychain Kubotan |
| Knocking | Knock-ing | Persistent Knocking Stance |
| Knuckles | Knuck-les | Binder-Ring Knuckles |
| Kombucha | Kom-bucha | Kombucha |
| Laminate | Lami-nate | Laminate Ripper |
| Landlord | Land-lord | Lord Leasehold, Parking-Lot Dragon and Commercial Landlord |
| Lunchbox | Lunch-box | Lunchbox Breathing |
| Mobility | Mobi-lity | Upward Mobility Dropkick |
| Momentum | Momen-tum | Tiny Lockbox of Momentum |
| Nunchaku | Nun-chaku | Extension-Cord Nunchaku; Telephone-Cord Nunchaku |
| Official | Offi-cial | Official Time-Out Card |
| Ointment | Oint-ment | Solvent Muscle Ointment |
| Optimism | Opti-mism | Guarded Optimism |
| Outgoing | Out-going | Outgoing-Mail Block |
| Overdojo | Over-dojo | Maximum Overdojo |
| Overhead | Over-head | Overhead Allocation |
| Override | Over-ride | Emergency Coupon Override |
| Overtime | Over-time | Overtime Open-Palm; Overtime Espresso |
| Parallel | Paral-lel | Parallel-Track Roundhouse |
| Patience | Pati-ence | Parking-Lot Patience Stick |
| Peaceful | Peace-ful | Peaceful Retirement of the Fist |
| Pendulum | Pendu-lum | Suspended Desk Pendulum |
| Personal | Perso-nal | Personal Space Violation |
| Popsicle | Pop-sicle | Electrolyte Popsicle |
| Portable | Por-table | Portable Belt-Exam Bell; Portable Suggestion Box |
| Priority | Prio-rity | Priority Stamp |
| Problems | Pro-blems | Empty Hands, Full Problems |
| Property | Pro-perty | Lost-Property Exchange Stance; Basement Lost-Property Office |
| Purchase | Pur-chase | Purchase Order of Pain |
| Rebooter | Reboo-ter | The Rebooter |
| Recovery | Reco-very | Recovery Stance: Desk Duty |
| Regional | Regio-nal | The Regional Manager |
| Register | Regi-ster | Asset-Register Brace |
| Rejected | Rejec-ted | Appeal Rejected |
| Relaxant | Rela-xant | Muscle Relaxant |
| Required | Requi-red | The Warranty Void: Combat Robot Sold Some Assembly Required |
| Reserved | Reser-ved | Reserved-Seat Shove |
| Revision | Revi-sion | Step-Back Revision |
| Rollaway | Rolla-way | Office-Chair Rollaway |
| Rulebook | Rule-book | Rolled-Up Rulebook |
| Schedule | Sche-dule | Flexible Schedule |
| Scissors | Scis-sors | Folding Desk Scissors; Ribbon-Cutting Scissors |
| Serenity | Sere-nity | Weaponized Serenity |
| Shoelace | Shoe-lace | Emergency Shoelace |
| Shopping | Shop-ping | Two-Item Shopping Pilgrimage |
| Shoulder | Shoul-der | Lunch-Bell Shoulder; Liability Shoulder Roll |
| Shredder | Shred-der | Shredder-Vortex Crescent; Paper Shredder |
| Sidestep | Side-step | Last-Bus Sidestep; Water-Cooler Sidestep |
| Sizzling | Sizz-ling | Sizzling Spinach |
| Skylight | Sky-light | Skylight Filing Method; Skylight Pitch Terrace |
| Sparring | Spar-ring | Sparring Headgear; Sparring Dummy |
| Staplers | Sta-plers | Director Clipwell and the Three Staplers of Doom |
| Straight | Stra-ight | Carbon-Back Straight; Second Opinion Straight |
| Syllabus | Sylla-bus | Seipai: Browse the Syllabus |
| Tactical | Tacti-cal | Tactical Baguette |
| Throwing | Thro-wing | Pushpin Throwing Kit; Bulldog-Clip Throwing Star |
| Training | Trai-ning | Mandatory Training Video; Projection Training Suite (+3 more) |
| Transfer | Trans-fer | Pneumatic Records Transfer Room |
| Uppercut | Upper-cut | Gramma Uppercut; Punch-Clock Uppercut (+3 more) |
| Upwardly | Upwar-dly | Upwardly Mobile Swallow |
| Violence | Vio-lence | Breathe In, Violence Out |
| Vitamins | Vita-mins | Vitamins |
| Warranty | War-ranty | The Warranty Void: Combat Robot Sold Some Assembly Required; Warranty-Approved Ice Pop |
| Weighted | Weigh-ted | Weighted Vest |
| Wellness | Well-ness | Indoor Sandbox Wellness Room; Wellness Produce Counter (+1 more) |
| Yourself | Your-self | Cardboard Cutout of Yourself |
