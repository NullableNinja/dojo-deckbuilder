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

Use transparent PNG or WebP, consistent canvas size and baseline, facing right. Named pose files are preferred. Existing numbered pose names remain compatible with the current runtime. The authoritative pose IDs and their order are in `app/mat/fighter-sprites.ts` (currently 25 named poses, plus the 32-pose numbered order that drawn packs use, listed in `docs/story-mode-asset-requests.md` §8.4); do not assign new numeric slots until the expanded pose contract is implemented. Missing poses fall back to another pose, then the portrait. WebP wins over PNG for the same pose. Rebuild after adding files.
