# Gold Star refinements on the Second Printing

Owner, Dec 12: "Port the gold stars please". Gold Star refinements (improve one card you own, for good) worked on the
First Printing and were paused when every mode switched to the Second Printing (decisions 321-325). This brings them back
on the cards the game deals now. Field Commendations (the fighter upgrades) never paused and are unchanged.

## What a refinement does to a Second Printing card

- **One Gold Star improves one card you own, for good:** +1 Attack Power on an Attack, or +1 Guard on a Defense. The
  options are data in `content/fighter-upgrades.json` (`cardRefinement`), which now names the printing it applies to
  (`printing: "second-printing"`).
- **The card's program is not touched.** A Second Printing card's Attack Power or Guard is a printed number the engine
  reads from the copy in play (`card.stats`); its program only adds on top ("this strike gets +2 Power"). A refined
  copy prints one more, so every bonus from its program, Tempo, Weapons and statuses stacks on the improved number.
- **Which cards:** Market Attacks and Defenses (the Technique and Item decks) whose whole program runs, so a match can
  deal them: 136 cards today (83 Attacks, 53 Defenses). Starter cards, Locations, Combos, Boss pieces and forged cards
  never qualify. The list is generated (`app/data/refinable-cards.json` by `scripts/build/build-refinable-cards.mjs`) and a
  test checks it is exactly the engine's own dealt Market cards with that stat. No code names a card.
- **Fairness is unchanged:** only your copies, only in your own matches against the computer (Quick Duel, Tag Team,
  Free-for-All, the Corporate Ladder), never in the Daily Bout, Story Mode bouts, Kata, friend duels or online, never for
  the computer. One improved card a match, placed once in your opening Market row and sharing the five Forge slots with
  your Forge Five. If your opponent buys that copy they get the printed card. The "My upgrades" switch on the Play
  setup turns it off. The size was measured on the Second Printing already: +2.0 points (Attack) and +1.0 (Defense)
  over 6,000 seeded duels, under the 3.5-point limit.

## How it is earned and stored

- **Earned** exactly as before: Clearance Levels 7, 12, 17, 22, 27 and 30, quarter milestones, a finished series and
  Story Mode chapters. The wallet is a ledger, never a bare counter.
- **Stored** in the same Workshop record (`paper-fu-forge-workshop-v1`, through the storage adapter, so the save file
  and the cloud carry it). The record gains a version: `v: 2` means its refinements name Second Printing cards.
  Ownership is checked by the card's collection key (`SP:` + catalog ID).
- **Engine:** no new rule. The table option `seatUpgrades[].refinements` was already printing-free
  (`engine/seat-upgrades.mjs`): the opening row places the card, the copy a refining seat buys gets the raised stat and
  a `refined` mark, and the setup records the option so saves and replays rebuild the same match. The app now sends
  refinements to Second Printing tables only (`app/forge/workshop-table.ts`), and the engine refuses any card it does not
  deal in its Market.

## Where you see it

- **Card face:** a refined copy shows the raised number on its badge and rail and a small brass "★ +1" on the lower
  left of its art (the corner a fanned hand leaves showing). Screen readers hear "Improved with a Gold Star: +1 Guard".
- **On the mat** the face does the same for your copies, and the card inspector adds "Improved with a Gold Star:
  Attack Power 2 → 3 on this copy".
- **Card Library:** your copies show improved; the dossier says "Improved with a Gold Star" or, for a card you own that
  could be, "You can improve this card" with an "Improve in the Forge" button.
- **Collection:** binder pages show your improved cards with the mark and count how many more you could improve.
- **Card Forge → Improve a card:** open again. Pick a card you own, see its original and improved faces side by side,
  spend one Gold Star. A Gold Star spent in this visit can still be returned.

## Careers that improved cards on the First Printing

Run once per device when the Workshop record is first read (`reprintRefinements` in `app/forge/workshop.ts`), then written
back as version 2:

- Each old refinement is checked against the Second Printing card with the same catalog ID. If that card is a dealt
  Market card of the same kind printing the same stat, the refinement is **kept** and its Gold Star stays spent on it.
  This is true of all 121 First Printing cards that could be improved, so in practice every improvement carries over.
- Otherwise its Gold Star is **returned** to the wallet and the receipts say "Returned at the reprint".
- **No Gold Star is ever lost:** stars earned come from the level track and grants, which the move never touches.
- The Forge's Improve screen says once how many improved cards moved over.

## Tests

`tests/story/gold-stars.test.mjs` (the generated list, the engine's dealt cards, opening row and owner-only copies, a
24-seed simulation where every strike or block with the refined card reads the raised number for its owner and the
printed one for the opponent and replays exactly, the move with kept and returned refinements, the device write-back,
the card face) and `tests/career/fighter-upgrades.test.mjs` (moved to Second Printing cards).
