# Card redesign: plan (prepared, not started)

The owner has a new card format: a local page, `redesign/index.html?category=all`, showing Attack and Defense
cards. It runs on the owner's PC (`127.0.0.1:50678`), so it could not be seen from the cloud session that wrote
this plan. Step 0 below is getting it into the repo.

## Where cards stand today

- **597 cards** in `content/cards.json`: 71 Attacks, 50 Defenses, 65 Weapons, 62 Katas, 62 Consumables,
  55 Combos, 53 Locations, 46 Defense Equipment, 41 Fighters, 24 Gear, 12 Reaction Items, 11 Starters,
  and 42 Boss cards.
- **Card faces are pictures.** Each card is one 550×750 WebP in `app/assets/cards/<type>/`. The frame, stats and
  rules text are all baked into the image. `artistUrl(card)` in `app/card-art.ts` finds it.
- **About 14 screens show cards.** These include the hand and Market on both tables, the inspector, the Card
  Library, Collection, packs, the Loadout panel, replays, Case Files, Personnel Files, the Daily Bout, the
  Face-off, the K.O. comic and the unlock reveal.
- **Problem with baked text:** when a card's text changes (a retune, or an experimental update) the picture
  still shows the old wording. Only a card drawn from data can show the rules actually in play.
- **Frameless art (the illustration on its own):**
  - The layered sources in `public/downloads/*_Editable_ORA.zip` each have an `Artwork / graphic` layer.
    These cover Weapons, Reactions, Consumables, Defense Equipment, Gear and Combos.
  - **Attacks and Defenses have no layered sources here.**
  - Fallback for any card: the art window sits at the same place on every baked card, so it can be cropped out
    as a stand-in until clean art exists.

## The plan

**0. Get the design into the repo.**
- Zip the `redesign` folder (HTML, CSS, fonts, images) and attach it here, as with the sprites. It goes into
  `design/card-redesign/` so it is kept, versioned and visible to every future session.

**1. Read the design into a spec.**
- List every part of the new card face: title, type tab, cost and stat chips, zone, rules, flavor, art window,
  footer, and the differences between card types.
- Match each part to a canonical field. The result is a short spec and a list of gaps (anything the design
  shows that the data does not hold yet).
- No card text is rewritten, in line with the rule against bulk copy changes.

**2. Build one `<CardFace>` component, drawn from data.**
- Uses Paper-Fu tokens and is designed for light and dark.
- Sizes: full (inspector and Library), tile, hand and mini. Small sizes stay readable or deliberately show less.
- Starts with **Attacks and Defenses**, the two types the redesign covers.
- Shows the rules in play: retunes and test updates appear on the card itself.

**3. Add it as a "New card faces" switch.**
- Goes under Test updates → Look and feel, like Fighter sprites.
- Off by default, so the current pictures stay until the owner approves.
- Any card type not redesigned yet keeps its current picture, so nothing breaks partway.

**4. Set up the art.**
- A script pulls the `Artwork / graphic` layer from each layered source into `app/assets/card-art/<id>.webp`.
- Cards without a source get the cropped art window as a stand-in.
- New frameless art from the owner replaces any stand-in by dropping in a file with the right name, like the
  sprite and Index art folders.

**5. Roll it out screen by screen.**
- Covers all ~14 screens: hand, Market, inspector, Library, Collection, packs and so on.
- Each one is checked at desktop, tablet and phone sizes, in both themes.
- Keyboard focus and inspect behaviour stay as they are.

**6. Add the other card types as they are designed.**
- Each type becomes a variant of the same component: Weapons, Katas, Consumables, Equipment, Gear, Reactions,
  Combos, Locations, Fighters, Bosses and Starters.

**7. Printing, then retiring the baked pictures.**
- Every card can be rendered to PNG for print and the downloads, so print and screen always match.
- Once every type is covered and approved, the baked pictures move to an archive and the switch becomes the
  default.

## Guardrails

- Presentation only. Card IDs, effects, rules data and engine behaviour are unchanged.
- A test renders every card and checks that the name, cost and stats, zone and rules all come from
  canonical data. A missing field fails the build rather than showing a blank on the card.

## Questions for the owner

1. **Source of truth:** is the HTML page the final look, or a mockup to interpret?
2. **Live text:** should cards show the rules in play, including retunes and test updates? (Recommended: yes.)
3. **Small sizes:** does the design have a compact version for the hand and the Market?
4. **Art for Attacks and Defenses:** are there layered sources or frameless illustrations somewhere? If not,
   the cropped stand-ins carry them for now.
