# Fighter assets

Every fighter and boss has one folder, named using the lowercase, dash-separated canonical card name (the same slug used by `presentationSlug`).

```text
app/assets/fighters/
  sensei-ducktape/
    portrait.webp
    sprites/
      01-ready-stance.webp
      02-strike-high.webp
      ...
```

## Add a fighter

1. Add its canonical card to `content/cards.json`, with a unique catalog ID. Add any executable behavior to the character effect family in `content/card-effects/characters.json` using the existing schema and rules.
2. Create its folder here. Use a transparent WebP for `portrait.webp` and put pose images under `sprites/`. The printed character card, if supplied, belongs in `app/assets/cards/characters/` and its image path in the canonical card entry.
3. Run `npm run game:generate` and `npm run verify`. Commit canonical and generated data together. Vite discovers portraits and sprites automatically at build time; no image import list needs updating. Enable Fighter sprites in Experimental updates when testing a match.

Profile avatars are separately curated under `app/assets/characters/`; they are not required for a playable fighter. Bosses also use this folder convention.

## Sprite contract

Use transparent PNG or WebP, a 1147x1372 canvas with the feet on the same baseline (about 99% of the height) in every pose, facing right. Name each file `NN-<pose>` in the 32-pose order every drawn pack follows (`01-ready-stance` … `32-defeat`; the list is `PACK_ORDER` in `app/mat/pose-ids.ts` and `docs/story-mode-asset-requests.md` §8.4). Steve's pack adds 12 dialogue poses (`33-talk` … `44-shrug`). The pose is read from the name; a bare number (`07.webp`) is its place in the 32-pose order.

Drop PNG masters straight into `sprites/`: `npm run art:intake` (CI runs it on every push to main) converts each to WebP, moves the master to `art-sources/`, and makes a half-size twin (574x686) in `sprites/half/`, remade whenever its sprite changes (`half/sources.json` records each sprite's hash) and removed when its sprite is deleted. Phones load the twin (`app/mat/sprite-size.ts`); the build serves it beside the full file as `<file>.half.webp` (`scripts/build/fighter-sprite-sizes.mjs`). Do not edit `sprites/half/` by hand.

Missing poses fall back to their closest substitute, then Ready Stance, then the portrait (`content/fighter-poses/fallbacks.json`). How the game uses each pose (mat moments, idle, the bout reel) is data in `content/fighter-poses/acting.json`; never key it by fighter. The audit of every pack, and what is still to be drawn, is `docs/art/sprite-audit-2026-12.md`.
