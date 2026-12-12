# Illustration cast: standing images and poses

**The Card Forge now uses the actor packs** in `app/assets/forge/actors/<actor>/` (72 poses, delivered 2026-12-05),
shipped as web copies in `app/assets/forge/actors-runtime/` by `python3 scripts/build-forge-props.py`. Add new poses
there (a PNG on the shared 1536 × 1152 canvas, then rerun the script). The standing images below remain for Second
Printing cards still waiting for finished art, and as a fallback for any cast member without a pack.

The Card Forge (and Second Printing cards still waiting for finished art) draw these cast members. Each one has a
standing image here, and any number of poses in its own folder. **No code changes are needed to add poses**: the Forge
finds them from the files (`app/forge/forge-assets.ts`) and offers them in each character's Pose list.

```
app/assets/editions/cast/
  alice.webp                  standing pose (required)
  alice/
    01-ready-stance.webp      a pose: the name after the number is shown ("Ready Stance")
    02-strike-high.webp
    ...
  bob.webp
  bob/...
  dummy.webp, dummy/...
  form.webp, form/...
```

- **Facing:** draw every pose facing **right**. The Forge flips a character to face left on request.
- **Canvas:** transparent WebP, the same canvas size and baseline for every pose of one character (the standing images
  are 240 × 360), with the feet at the bottom edge. The Forge anchors each layer at its bottom centre.
- **Names:** lowercase, hyphens for spaces; a leading number only sorts the list. Pose names can match the fighter pose
  list in `app/mat/fighter-sprites.ts` (ready-stance, strike-high, guard-low, hit-reel, victory...) so the two can share
  vocabulary later.
- **Size:** keep each file small (WebP quality 80 to 85 is usually under 60 KB).

Props for the Forge live in `app/assets/forge/props/` (delivered masters) and are copied to web size in
`app/assets/forge/props-runtime/` by `python3 scripts/build-forge-props.py`.
