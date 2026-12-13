# Story Mode v2: event and perk copy, and seasonal event sets

Status: ready (Dec 11). Updated Dec 12 (round 2). Owner: "approved for now, make them configurable and easily swappable
cause we'll probably want seasonal as well events and whatnot."

**Round 2 change:** part 1 below (the rewrite pass) has moved into
[story-round-2.md](story-round-2.md), which has today's counts, the batches and the exact delivery format. Do part 1
there. Part 2 (the four seasonal sets) stays here.

> **Where to drop it:** Each seasonal set is one file: `content/story/packages/act-one-invoices/events/sets/<set id>.json`. Then run `npm run content:check`. The full map is [docs/content/README.md](../content/README.md); the table in [PROMPT-round-2.md](PROMPT-round-2.md) §5 says what to send for each kind.

## What exists

Story Mode v2 (decision rows for Story Mode v2 in `docs/owner-decisions.md`) deals lots of events on its board. The
Story team wrote first drafts so the game could be played and measured. All of it is in the one package
`content/story/packages/act-one-invoices/` (arcs `arc-parry` and `arc-bento`, chapters `parry-1..4` and `bento-1..4`):

- 145 chapter events (parry-1 has 19; the other seven chapters have 18 each), plus the Act I pool (20 in
  `events/act-I.json`, 12 of them writer-owned) and the general pool (60 in `events/global.json`).
- 53 level-up perks (`perks.json`), each with a rarity; upgrades, two-perk synergies and Masteries.
- 16 Desk Items (`deskItems.json`) and 5 dice (`dice.json`).
- 8 Torn Pages (one per chapter), the small story reward a lost chapter still pays.
- The bento-2, bento-3 and bento-4 events and some chapter strings carry placeholder copy that starts with `Draft:`.

The owner approved them as placeholders. The numbers (costs, rewards, odds) are tuned and tested; the words are not
final.

## What we need from you

1. **The rewrite pass:** now in [story-round-2.md](story-round-2.md) (Batches 1 and 2).
2. **Four seasonal event sets**, delivered as set files inside the package that can be switched on for a date window:
   - `winter-party`: the office holiday party (window `12-01` to `01-06`)
   - `spring-clean`: the quarterly deep-clean and the fire drill (March to April)
   - `halloween-copier`: the haunted copier (October)
   - `summer-picnic`: the company picnic and the softball league (July to August)

   For each: 12-20 events (a mix of board, bout and multi-step events, at least half non-numeric), 3-6 seasonal perks,
   and a one-line tease. Reuse existing effects only (the guide lists them).

   Also write **1 Torn Page idea** per set (`title` and `text`, 140 characters or fewer). A set file has no Torn Page
   field yet, so send it in a short "Notes for Claude" list **below** the JSON file, not inside it. Put any idea that
   needs a new effect in the same list instead of inventing a field. The set file itself holds only the fields in the
   format below.

## Format

Follow `docs/story/story-package-guide.md`, section "Seasonal and special event sets". Deliver each set as
`content/story/packages/act-one-invoices/events/sets/<set id>.json` with `id`, `label`, `tease`, `enabled`,
`window` (`{ "from": "MM-DD", "to": "MM-DD" }`), `weight` (default 0.3), `mode` (`add` or `replace-global`), `events`
and `perks`, each event and perk in the usual shape. Event ids start with the set id (for example
`winter-party-e01-tinsel-extinguisher`). Every event keeps a free "Walk away" option; costs are negative and listed
first; event paragraphs are 140 characters or fewer; random events never set `world.` flags.

Words: follow the one canonical list in [PROMPT-round-2.md](PROMPT-round-2.md), §3 rule 7. Use Story words (Desk
Items, Receipts, perks, dice, Gold Stars, Lost Property); never the Ladder's words or a game-wide feature name as a
label. A summer softball "pool" or a holiday "office pool" must use another word.
