# Art requests for ChatGPT: the new card frame (shape language) and card backs

The owner picked the **shape language** direction of the card readability study (Dec 11): each card type is told apart by the silhouette of its badge first, then its spine edge, its labelled number, its type word and, last, its colour. These are the art pieces that system needs. The prototype already works with plain CSS and inline SVG placeholders, so none of this blocks the build. Each piece replaces a placeholder with a hand-made Paper-Fu version.

**Not in scope:** card art, card names, card text and character art. Those stay exactly as they are.

**Updated Dec 12 (round 2).** The frame is now built in code (`app/cards/card-frame.ts`) for **13 card families**: attack, defense, kata, weapon, armor, gear, consumable, reaction, junk, combo, location, fighter and boss. This list now covers the pieces the new families need (Reaction, Junk, Location, Fighter), names the code's badge for each file, and asks for all **twelve** existing card backs to be repainted (four were added since Dec 11).

> **Where to drop it:** No drop-in folder: send the files under the names below (zipped as `card-frame/`); Claude converts and places them in `app/assets/card-frame/`. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## Rules for every file

- **Style.** Paper-Fu means printed paper and office supplies: rubber stamps, hang tags, ticket stubs, tape, ink rules. Use flat shapes with crisp edges and no gradients. No 3D, no glow and no drop shadows; the game draws the shadows itself.
- **Colour.**
  - **SVG:** one colour only, `fill="currentColor"`, no `stroke`. The game recolours it per type and per theme (light and dark), so a fixed colour would break dark mode.
  - **PNG/WebP textures:** greyscale on a transparent background. The game tints them.
  - Never use green. In this game green only means "guard / safety".
- **SVG format.** Use the exact `viewBox` given below, with no `width`/`height` attributes. Leave out `<style>`, `<text>`, embedded images, transforms on the root, and comments with metadata. Prefer one `<path>` per shape where possible, combining holes with `fill-rule="evenodd"`.
- **Legibility.** Every icon must still read at **16 px**. That is its smallest size in the game (inside a 30 px badge on a 92 px card).
- **Delivery.** Put every file in one folder, `card-frame/`, using the exact file names below, and zip it. The game will import them from `app/assets/card-frame/`.
- **SVG markup is art here, not code.** Hand-written SVG paths are welcome for this request.
- **No paper halo on these files.** The brief's 2 px paper-halo rule is for raster sprites, icons and stickers. It does not apply to the single-colour `currentColor` SVGs, the tinted greyscale textures or the opaque card backs: the game recolours or frames those itself.

## 1. Type icons (12 files, SVG)

These sit inside the badge when a card has no key number (Kata, Consumable, Combo), and next to the type in the inspector and the Library filters.

| File | viewBox | What it shows | Notes |
|---|---|---|---|
| `icon-attack.svg` | `0 0 24 24` | Strike burst: a 4- or 8-point impact star | Must not look like the badge burst; keep it sharper and smaller |
| `icon-defense.svg` | `0 0 24 24` | Heater shield, plain | No cross or crest; a single solid shape |
| `icon-kata.svg` | `0 0 24 24` | Ensō: a brush-drawn open circle with a visible gap | It must not read as a loading spinner or a "refresh" arrow. A thick, uneven brush ring with a small gap at the top right |
| `icon-weapon.svg` | `0 0 24 24` | Office weapon: a crossed letter opener and ruler | Readable as "blade" at 16 px |
| `icon-armor.svg` | `0 0 24 24` | Cuirass / chest plate made of stacked file folders | Silhouette first; folder tabs optional |
| `icon-gear.svg` | `0 0 24 24` | Clip-on ID badge with lanyard | For the Gear item subtype |
| `icon-consumable.svg` | `0 0 24 24` | Paper coffee cup with steam | Steam as two solid wisps, not strokes |
| `icon-combo.svg` | `0 0 24 24` | Black-belt knot seen from the front | For Learned Combo |
| `icon-reaction.svg` | `0 0 24 24` | Lightning bolt, short and thick | For Reaction cards; must not look like the Attack burst |
| `icon-junk.svg` | `0 0 24 24` | A crumpled paper ball | For Junk cards |
| `icon-location.svg` | `0 0 24 24` | A map pin with a round hole | For Location cards |
| `icon-fighter.svg` | `0 0 24 24` | A person on an ID badge (head and shoulders inside a card) | For Fighter cards |

The code uses a plain sheet icon as a placeholder for Attack and Defense today; `icon-attack.svg` and `icon-defense.svg` replace it.

## 2. Badge silhouettes (8 files, SVG)

The badge is the card's type shape. It holds the key number (for example "2") or the type icon. The game fills it with paper colour and prints the number in the type colour, so the inside needs a clear, open area.

Every badge uses `viewBox="0 0 40 42"` and must keep a **clear central area of at least 24 × 22 units** for a number. They are drawn at 30 to 52 px wide.

| File | Shape | Detail |
|---|---|---|
| `badge-burst.svg` | Impact starburst, 10 to 14 points | Slightly irregular points, like a comic "POW" sticker, not a perfect star |
| `badge-shield.svg` | Heater shield | Flat top, pointed bottom |
| `badge-ribbon.svg` | Hanging ribbon with a swallowtail cut at the bottom | Top edge straight, as if pinned |
| `badge-tag.svg` | Price / hang tag, top corners clipped | A **punched hole** near the top (an evenodd cut-out about 5 units wide) and a short string loop above it; the string may go up to y = 0 |
| `badge-ticket.svg` | Ticket stub (the code calls this badge `stub`) | Half-circle notches on the left and right edges at mid-height; optionally a row of tiny perforation holes near the bottom |
| `badge-seal.svg` | Serrated notary seal | 30 to 40 small teeth, plus an inner dashed ring drawn as cut-out dashes (no stroke) |
| `badge-pin.svg` | Map pin (Location) | A round head over a point; the number sits in the round head, so keep the head large |
| `badge-crest.svg` | Octagonal crest (Fighter) | An eight-sided badge with a thin inner border cut out |

The Boss badge stays a plain CSS shape; no file is needed.

## 3. Spine edges (6 files, SVG, tileable)

These are the cut edges between the coloured spine and the card body. Each one repeats vertically, so the top and bottom of the tile must line up seamlessly.

The code names these patterns differently (`SpinePattern` in `app/cards/card-frame.ts`); Claude maps them on import: `edge-teeth` = `slashes`, `edge-double-rule` = `double-rule`, `edge-scallop` = `dots`, `edge-perforation` = `stitches`, `edge-rope` = `belt-stripes`, `edge-tatami` = `tatami`. Keep the file names below.

| File | viewBox | Tile | Shape |
|---|---|---|---|
| `edge-teeth.svg` | `0 0 8 14` | 8 wide, 14 tall | One sharp sawtooth pointing right (Attack) |
| `edge-double-rule.svg` | `0 0 8 14` | 8 × 14 | Two vertical bars: 3 units and 2 units wide, with a 3-unit gap (Defense) |
| `edge-scallop.svg` | `0 0 8 16` | 8 × 16 | One rounded scallop bulging right (Kata) |
| `edge-perforation.svg` | `0 0 8 12` | 8 × 12 | One round punched hole, like a tear-off stub (Items, Consumable) |
| `edge-rope.svg` | `0 0 8 12` | 8 × 12 | One twist of a braided cord (Learned Combo) |
| `edge-tatami.svg` | `0 0 8 16` | 8 × 16 | One tatami-mat border block: a solid bar with a small woven notch (Fighter) |

## 4. Spine textures (6 files, PNG, tileable)

These are faint background textures inside the spine. The game draws them at about 10% strength, so they must stay subtle and never compete with the number or the word.

- **Format:** PNG, greyscale with alpha, **96 × 96 px** (drawn at 48 × 48 CSS px, so it is 2×), seamless on all four sides, under 12 KB each.

| File | Texture |
|---|---|
| `texture-speedlines.png` | Diagonal speed lines at about 60°, uneven spacing (Attack) |
| `texture-ledger.png` | Horizontal ledger rules, like accounting paper (Defense) |
| `texture-dots.png` | A soft halftone dot grid (Kata) |
| `texture-kraft.png` | Kraft paper fibres, mostly vertical (Items, Consumable) |
| `texture-guilloche.png` | A fine guilloche / banknote pattern (Learned Combo) |
| `texture-tatami.png` | Woven rush-straw weave, like a tatami mat (Fighter) |

## 5. Paper-Fu props (4 files)

| File | Format and size | What it is |
|---|---|---|
| `tape-strip.png` | PNG with alpha, **172 × 40 px** (drawn at 86 × 20) | A piece of translucent masking tape with torn ends. Neutral cream, about 60% opacity, used on the inspected card |
| `stamp-frame.svg` | SVG, `viewBox="0 0 120 32"`, `currentColor` | The outline of a rubber stamp: a rounded rectangle with a worn, uneven ink edge. The game writes the type word inside it |
| `stamp-grunge.png` | PNG, greyscale alpha mask, **240 × 64 px**, seamless left to right | An ink-wear mask that makes the stamp look printed by hand |
| `paper-grain.webp` | WebP, greyscale, **256 × 256 px**, seamless, under 20 KB | A very faint paper grain for the card body. It is drawn at about 4% strength and must still work in dark mode |

## 6. One preview sheet

- **File:** `preview-sheet.png`, about 1600 × 1000 px.
- **What it shows:** every icon, badge, edge and texture from this list on a light background (#fffaf0) and a dark background (#202328). Show each one at its real size and at 4×.
- **Why:** so the owner can approve the whole set at once.

## 7. Card backs (new)

The owner asked for "some rad card backs". Card backs are a cosmetic the player earns and shows off: opponents see your card back in every match, so they are one of the few cosmetics people actually care about. Twelve exist today as flat CSS placeholders (`content/cosmetics.json`); please paint all twelve properly, plus twelve new ones for the new level-up milestone rewards, for twenty-four in all.

**Format for every back:**

- PNG or WebP, **1500 × 2100 px** (5:7, the card's shape), portrait, with no transparency.
- Keep a **60 px safe margin**; the game rounds and clips the corners itself.
- The design must still read at **60 × 84 px** in a fanned hand: one bold central motif, a clear border, and strong contrast between light and dark.
- It must look right on the game's light (cream paper) and dark (graphite) tables.
- Use **no text** except the Paper-Fu origami mark where it fits. The game adds names in the interface.
- **No green as a main colour.** Green means "guard" in this game.
- Paper-Fu style: printed paper, office supplies, stamps, tape, ink and brass, plus martial-arts flavour. Make it flat and crisp, like printed card stock.

**Repaint the existing twelve.** Keep their names and ideas. (Red Tape, Brass Seal and Classified have the ids `card-back:level-15`, `card-back:level-20` and `card-back:level-25` in the data; the descriptive file names below are fine.)

| File | Name | Idea |
|---|---|---|
| `back-department-issue.webp` | Department Issue | Ink-blue, brass lettering, regulation everything |
| `back-carbon-copy.webp` | Carbon Copy | A smudged blue duplicate of a duplicate |
| `back-red-tape.webp` | Red Tape | Bound in crossed red tape on kraft paper |
| `back-brass-seal.webp` | Brass Seal | An embossed Department seal on deep ink |
| `back-classified.webp` | Classified | Manila, redacted bars, stamped twice |
| `back-practice-scroll.webp` | Practice Scroll | Rice paper, a brush-drawn circle, forms in the margin |
| `back-enso.webp` | Ensō | One brushstroke circle, never quite closed |
| `back-the-fixer.webp` | The Fixer | Corkboard, a pinned job slip, red string |
| `back-interoffice.webp` | Interoffice Envelope | String-tied, re-used, every old recipient crossed out but yours (`card-back:interoffice`) |
| `back-graph-paper.webp` | Graph Paper | Blue grid on cream; every strike planned to the square (`card-back:graph-paper`) |
| `back-legal-pad.webp` | Legal Pad | Yellow ruled sheets with a red margin: notes for the hearing (`card-back:legal-pad`) |
| `back-gilt-ledger.webp` | Gilt Ledger | Black cloth and gold leaf: the book the Department keeps on its best (`card-back:gilt-ledger`) |

**Twelve new backs to make. Go wild, but keep each one readable:**

| File | Name | Idea |
|---|---|---|
| `back-gold-star.webp` | Gold Star | A huge foil gold star sticker on navy, slightly askew, like a teacher's reward (top prestige). "Gold Star" is also a Story and refinement currency now; suggest another name if you like |
| `back-origami-crane.webp` | Paper Crane | A folded crane in mid-flight made of a printed memo, with fold lines visible |
| `back-night-shift.webp` | Night Shift | The office at 2 a.m.: one desk lamp, long shadows, a sleeping copier |
| `back-coffee-ring.webp` | Coffee Ring | Three overlapping coffee rings on a timesheet, one shaped like a fist |
| `back-fax-storm.webp` | Fax Storm | Curling fax paper whipped into a tornado, with a kick silhouette inside |
| `back-sticky-note-dragon.webp` | Sticky-Note Dragon | A dragon made of overlapping sticky notes, coiled around the card |
| `back-staple-gun.webp` | Staple Kata | Staples arranged like a calligraphy stroke |
| `back-blueprint.webp` | Dojo Blueprint | A cyanotype floor plan of a dojo with a filing-cabinet wing |
| `back-washi-patchwork.webp` | Washi Patchwork | Torn washi-tape strips in ember, brass and ink, woven like a belt |
| `back-black-belt.webp` | Black Belt | A tied black belt knot on rice paper, with gold-stitched stripes |
| `back-paper-cut.webp` | Paper Cut | A single clean diagonal slash through stacked paper, with an ember edge |
| `back-rubber-stamp.webp` | APPROVED | A rubber stamp mid-impact with ink spray; the stamp face is the origami mark |

Also send a contact sheet, `card-backs-sheet.png` (about 2000 × 1400), showing all twenty-four backs side by side at small size on both a cream background (#fffaf0) and a graphite one (#202328). That lets the owner pick favourites.

## Prompt you can paste

> I'm making the card frame for a paper-and-office-supplies martial-arts card game ("Paper-Fu": rubber stamps, hang tags, ticket stubs, masking tape, ink rules). Please draw the files in the attached list exactly as specified: SVGs with the given viewBox, a single colour (`fill="currentColor"`), no strokes, no text, no gradients; PNG textures in greyscale with transparency and seamless tiling at the given pixel sizes. Every icon must stay readable at 16 px. Don't use green anywhere. Use exactly the file names in the list and put everything in one folder called `card-frame/`. Then make `preview-sheet.png` showing every piece on light (#fffaf0) and dark (#202328) backgrounds. Then paint the twenty-four card backs in section 7 (repaint twelve, twelve new) as 1500 × 2100 px images (no text, one bold readable motif each, no green as a main colour, crisp printed-paper style), and make `card-backs-sheet.png` showing all twenty-four side by side on cream and graphite backgrounds.
