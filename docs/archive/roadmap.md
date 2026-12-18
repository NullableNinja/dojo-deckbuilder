# Roadmap (owner's game plan, Dec 7)

> Archived Dec 18 during the push; superseded by PUSH_PLAN.md / the push brief.

Owner: "After this, our next priority is getting done the backlog of work, followed (and including) getting all of the
cards up and working for second printing, then we're going to cut over to it and fix the pieces that are broken in
second printing. After that, we're going to make story mode v2… but first we have to knock out the above features."
And: "We do need to get rid of the 'campaign' as it's going to be fully replaced with storymode which will be fully
compatible with second printing as well."

Work runs in this order. A later phase does not start while an earlier one has open items, except where an item is
marked as able to run alongside.

## Phase 1: finish what is in flight, and clear the backlog

In flight (Dec 7):
- Card Forge v4: level-gated Forge slots (1 at the start, then Clearance Levels 5/10/15/20), unlimited binder, the
  Forge Five in the Market, paying matches; then M2 leftovers, M3 (stats, gallery, sharing) and the re-score.
- Care Package assist house rule (decision 222).
- The Fundamentals as a sideways evidence file (decision 224 follow-up).
- Card unlocks round 2: choice cards and Learned Combos.

Backlog:
- ~~**Retire the Campaigns.**~~ Done (Dec 7, branch retire-campaigns). The Campaigns list, fighter sheets and
  "Continue your campaign" are gone; `#campaigns` and `#campaigns/<fighterId>` lead to Story Mode (the fighter's act
  when it is open); Home and Play offer Story Mode; the Personnel File's Story tab shows the fighter's chapters and
  opens their act; the Night Book replays every testimony scene seen, old-flow chapters included. Saves keep every
  chapter won and every record it opened. The chapter runner stays as Story Mode's machinery.
- Story Mode v1 loose ends: the board clipped at the right edge; unwritten draft items (Corkboard, Dummy lines,
  finale lines); Office Incidents for Act I and more for Acts V and VI; Torn Pages for Acts III and IV; confirm key
  object placements against the rewritten scripts; Parry's bridge overlap (owner may reword story-mode.md row 1).
- Left/right paging rollout (decision 200): desktop trackpad swipe and the ‹ › counter at every width; Case Files,
  the card inspector and the remaining long pages.
- Tablet portrait mat; mobile cramped pages; the site consistency audit.
- The Department Bulletin's featured Kata problem draws from both printings.
- Durability follow-ups: name ("Durability" or "Wear and Tear"), price cap (strict 7/8 today), Gear rider pricing.

- **Your avatar and token on the roguelike boards (owner, Dec 7):** "the player should be able to choose an avatar and a
  token that can be used for the roguelike." The profile avatar already exists (Settings → You); add a chosen board
  token (the piece that hops along Story Mode's board and the Corporate Ladder's path map), a few to start and more as
  cosmetics on the Clearance Level track, with the avatar shown on the run panel. Presentation only.
- **Fighter progression, design proposal first (owner, Dec 7):** "there's no progression for them. They start fresh
  every round. Shouldn't there be something for completing the campaign? Maybe the characters get a new permanent
  ability after completing the campaign, or maybe they increase their stats a little bit." Proposal to write for the
  owner: finishing a fighter's three Story Mode chapters earns that fighter a Field Commendation, a permanent, small,
  priced upgrade chosen from two or three options (a signature card added to their starting deck, +1 max HP, or a
  second registered ability), shown on the Personnel File and the fighter's card. It applies in the player's own
  matches (like the Forge Five), never in shared tables, so the Daily Bout, Kata Problems and duels with friends stay
  even. It shares its rules and pricing with the Forge's card enhancement idea (parked below), so fighters and cards
  level up the same way. Build after the owner picks the shape.

## Phase 2: every Second Printing card works, in every mode

- Card unlocks: Locations round 2 (the 49 waiting on other location events), choice cards and Learned Combos (the
  16 unprogrammed ones written from their printed text), boss cards, the Junk card. Status wash-off choices offer only
  statuses the fighter has (decided Dec 7).
- Boss fights on the Second Printing engine (stage 1: a data-driven boss contract; bosses are redesigned later).
- The other formats on the Second Printing engine: Tag Team, Free-for-All, Boss Blitz, Case Files.
- docs/second-printing-backlog.md items 3-12: Daily Bout and Incident tables, Corporate Ladder, Quarterly Review,
  Job Board, the Forge test bench, Orientation Day and the Quick Start, starter lessons and rules copy, Collection and
  packs, other places wired to First Printing IDs.
- Story Mode fully on the Second Printing (its act elites are Boss Blitz bouts, so this follows the boss work).

## Phase 3: cut over, then fix what breaks

- Flip `secondPrintingPlayable` in content/edition-policy.json (the preview flag goes away). The First Printing stays
  available as decided (Clearance Level 5).
- A focused pass on whatever plays wrong once everyone is on the Second Printing: seeded balance runs per mode,
  a per-card trial sweep, the owner's play reports first.

## Phase 4: Story Mode v2 (not started until Phases 1-3 are done)

Goal: "at least 100% better in every possible way", the penultimate way to play. The owner's list so far:
- An improved story that explains major events in the Paper-Fu universe.
- A real map.
- Deeper roguelike elements, and more of them.
- Inspect the cards you could draw or be offered (the full card, not just the name).
- Auto-battle, building on the Corporate Ladder's auto-battle code and going further.
- Stop any battle at any point and take over by hand.
- Fully Second Printing.
- **The paper map (owner, Dec 7):** "a paper map where it stamps the levels that you complete and you hop over the ones
  that you go past. It would have a pop-up window that shows you the battle that you can then drill into and go into
  the battle and take over. Other events would also be in that same pop-up style window, hopefully fully animated."
  So: one hand-drawn paper map per act; your piece hops space to space; finished spaces get an ink stamp, skipped ones
  stay unstamped; every space opens the same pop-up card (a battle preview with the fighters, the opponent's deck
  and what you could win, then "Watch" or "Take over"; events, shops and story beats in the same frame), animated,
  with a reduced-motion version.
A design phase (with measurable before/after targets, as with the Card Forge scorecard) comes first.

## Parked ideas (owner, not yet scheduled)

### The Forge as a workshop for enhancing cards (Dec 7)
Owner: "Maybe the forge should be used for more than just making cards… enhancing cards. Maybe we should add the ability
to level up or further refine other cards from the game permanently. This would of course have to be a rare resource,
maybe something that you only get a couple of from the campaign or from just leveling up in general. This could be
another monetization thing for when we turn it into a mobile game, but it's also a way that we could allow users to take
some of their favorite cards and make them even better."
Notes for the design pass (Claude):
- A rare material (working name "Refinement Stamp") earned from Story Mode milestones and Clearance Levels, like Forge
  slots; a refinement is a small, priced step on one card the player owns (for example +1 to a stat, a rider, a Quality
  step), using the same pricing rules as the card writing guidelines so a refined card stays honest about its cost.
- Refined cards follow the Forge Five's fairness rule: they count in the player's own matches, never in shared tables
  (Daily Bout, Weekly Incident, Quarterly Review, Case Files, Kata Problems, friend and online duels).
- Monetization: if it is ever sold, sell time or cosmetics (the look of a refined card), not power that reaches other
  players; power stays earned in play. Decide before any store exists.
- Fits after the Second Printing cut-over (Phase 3), alongside or after Story Mode v2, which can award the material.

### Job Board rethink (Dec 11)
Owner: "level 8 for job board (which will need some work... and some rethinking, please add this to our brainstorming
list)". The Job Board unlocks at Clearance Level 8 in the new mode-unlock table, so it needs a rethink before then:
what a contract is for once Story Mode v2, the Corporate Ladder and the Daily Bout cover short sessions; whether the
"send a crew instead" timer belongs at all (no energy-timer patterns); contract terms restated at the moment you
commit (outside UX review); and how its Merit fits the steeper level curve.

### The Fundamentals retune (Dec 11)
Owner: "I think it's too long and I didn't feel like I learned a lot from it. I'm fine if it's free from the start but I
wouldn't want to fold it into anything right now until it gets tuned too." Shorter exams that each teach one clear
lesson; open from the start and marked optional until then.

### Printing 2.5 (Dec 11)
Owner: "I am already brainstorming a third printing, but mostly for game rules as I'm not 100% sold on some of these
yet... maybe printing 2.5?" A rules-and-errata pass that leaves card faces and art alone. First errata candidates:
docs/for-chatgpt/printing-2.5-card-fixes.md (Blitzed Expectations, Policy Reference Library, Mail-Canal Sorting Dock).
