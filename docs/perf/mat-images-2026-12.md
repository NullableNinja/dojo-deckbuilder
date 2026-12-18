# Mat image weight on a phone, December 2026

What the Quick Duel mat downloads, as images, from tapping **Start duel** to the first playable frame and through the
first exchange. Measured with `node scripts/measure/mat-images.mjs` (re-runnable; writes `reports/mat-images.json`) on a
mid phone: 390x844 at DPR 3, touch, CPU 4x slower, Lighthouse "slow 4G" (150 ms RTT, 1.6 Mbit/s down), HTTP/2 + gzip as
GitHub Pages serves the build, cold cache, seed 20261218, the Level 14 veteran save. The Speed lane measures the JS and
CSS side of the same window with the same seed (scripts/measure/battle-perf.mjs).

## When

| From Start duel | ms |
|---|---|
| Face-off showing | 3,343–3,517 |
| Mat painted, hand visible | 3,676–3,945 |
| Last on-screen mat image done (the location backdrop) | about 9,200 |

The mat is interactive at about 3.7 s, but its on-screen art arrives between 5.6 and 9.2 s: on this network, images decide
when the first frame looks complete.

## What

Before the mat: about 32 images, 1.33–1.42 MB, all at Low priority, sharing about 200 KB/s.

| Image | Bytes | On screen at the first frame | File pixels vs drawn |
|---|---|---|---|
| Location backdrop (CSS background) | 231 KB | yes; done last, at about 9.2 s | 1672 wide, drawn 1170 (1.4x) |
| Six starter card arts in the hand | 280 KB | yes; done about 7 s | 640x480, drawn about 250 wide (2.4-2.6x) |
| Two Entrance poses (half twins) | 125 KB | yes; done 6-7 s | 574x686, drawn about 556 (right size) |
| Two Ready Stance poses (half twins) | 94 KB | no, but they scale the standee (`useSpriteBounds`) | right size |
| HUD portraits | 47 KB each | yes | 720x1080, drawn 120x120 (6x) |
| The Scene reveal's location card | 28 KB | yes, in the reveal | 640x480 |

After the mat: `FIGHT_POSES` in `app/mat/fighter-sprite.tsx` fetches and decodes 12 poses for each fighter, one after
another (about 1.1 MB). It starts about 2.8 s after the mat, so it does not compete with the first frame, and the first
exchange's poses are ready when it comes (12-14 images, about 550-640 KB, during the exchange).

Not a cost: image decoding is about 6 ms before the mat and 130-150 ms during the first exchange, all on raster worker
threads, none on the main thread. No image is requested twice.

The standee waits for its Ready Stance to place itself (unframed until about 1.5-3 s after Fight!), but the Scene reveal
covers the mat for that whole window, so the jump is not seen in this flow.

## Wins, and what each costs

Pixel-identical (only when things load):

- `fetchpriority="high"` on the first frame's hand art and Entrance poses, low on the warm-up. Not measurable here: the
  local HTTP/2 server ignores request priorities, and whether GitHub Pages' CDN honours them is unverified.
- Hold off-screen images until the on-screen set is in. Nothing qualifies: every early image is on screen or shapes the
  first frame.

Fewer bytes (the pictures look the same; the pixels are not identical, so they need the owner's or the lead's call):

| Change | Saves on this path | Quality |
|---|---|---|
| HUD portrait thumbnail (about 240 px) | about 85 KB | browser downscale vs a pre-scaled file |
| A half-size card art for the fan (`srcset`, full size when the card stands) | about 190 KB | the same |
| AVIF beside WebP (`<picture>` / `image-set()`), every image on this path | 30-60% per image | 37-46 dB PSNR against today's WebP |

The two together would bring "looks complete" from about 9 s toward 5-6 s on this profile; the Speed lane's deferred
JS and CSS (about 315 KB JS + 82 KB CSS after Start) frees the same bandwidth and stacks with it.
