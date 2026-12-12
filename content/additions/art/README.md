# Art (drop-in)

Art is dropped straight into the folders the game already finds by file name; there is no copy under `content/`.
`npm run content:check` reads every image in these folders (format and size from the file header) and checks the name
and what it points at. Upload the PNG to the folder; it converts itself on the next push to main (`npm run art:intake`, run by CI): the WebP
lands next to it at the size below and the full-size master moves to `art-sources/<same path>`. Numbered sprite PNGs
(`sprites/NN-<pose>.png`) are the V2 sprite packs and stay PNG. Until the push, `content:check` lists the PNG as
`WAIT: converted on the next push`.

| Art | Folder | File name | Format and size |
|---|---|---|---|
| Card art | `app/assets/editions/second-printing/` | the card's catalog ID in lowercase: `ddb-atk-core-001.webp` | WebP, exactly 640x480 (masters 1536x1152) |
| Fighter sprites | `app/assets/fighters/<fighter-slug>/sprites/` | `NN-<pose>.webp` (`01-ready-stance.webp`); the pose must be one `app/mat/fighter-sprites.ts` knows | WebP or PNG, 256 to 2048 px a side, transparent, 2 px paper halo |
| Fighter portrait | `app/assets/fighters/<fighter-slug>/` | `portrait.webp` | WebP, at least 256x256 |
| Location backdrop | `app/assets/locations/backdrops/` | the location's slug: `copy-room.webp`; a variant is `<location>--<variant>.webp` | WebP, about 16:9, at least 1280x720 |

Every file is at most 2.5 MB. Art must read on cream (#fffaf0) and graphite (#202328); no green except guard.

**What is checked:** the real format (a PNG renamed `.webp` is caught), the size rules above, the name pattern, that a
card art file names a card that exists, and that a sprite's pose is known.

[`known-exceptions.json`](known-exceptions.json) lists the few files that sit in these folders but are not game pictures
(a review sheet); each has a reason. Never add a file there to silence a real problem.

## Story art

Story pictures (docs/story-mode-asset-requests.md) are found by path under `app/assets/story/` (`app/story/story-assets.ts`:
`sagaChapterArt` for anything a chapter's `titleCard` names, `sagaStoryArt(kind, id)` for the rest). Story references
(a `titleCard`, a beat's `art`) are checked against every file there by `npm run story:check`.

| Art | Folder | File name | Size |
|---|---|---|---|
| Chapter illustration | `app/assets/story/campaigns/NNN/` | `NNN-chapter-K.webp` | about 16:9, at least 1280x720 |
| Arc cover | `app/assets/story/covers/` | the arc id | 2:3 upright, at least 720x1080 |
| Board sheet | `app/assets/story/boards/` | the board or chapter id | 9:16 upright, at least 1080x1920 |
| Story backdrop | `app/assets/story/backdrops/` | the location slug, variant `<slug>--<variant>` | 9:16 upright, at least 1080x1920 |
| Event art | `app/assets/story/events/` | the event id | 3:2, at least 1080x720 |
| Space vignette | `app/assets/story/vignettes/` | the space kind | 3:2, at least 1080x720 |
| Outcome stamp | `app/assets/story/stamps/` | the stamp name | square, at least 400x400 |
| Board peg | `app/assets/story/pegs/` | the fighter slug | upright, at least 320x440 |

Chapter title art shows as soon as a chapter's `titleCard` names it ("covers/arc-parry" works too). Covers, boards,
event art, vignettes, stamps, pegs and portrait backdrops are found and checked, but the screens that draw them are
design work still to come (both themes); until then each screen keeps its placeholder.

New fighters' portraits and sprites go next to their `fighter.json` (`content/additions/fighters/<slug>/`, see that
README); they get the fighter sprite rules above and are found by the same loaders.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
