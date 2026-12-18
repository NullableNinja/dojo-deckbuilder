# Sprites: commit the AVIF sprite twins (December 2026)

**Decision (lead, 2026-12-18):** the AVIF sprite twins are committed beside the WebP twins. They are not generated at build time.

## Numbers

| | Main | With the twins |
|---|---:|---:|
| Built site (`dist`) | 341 MB | 379 MB |
| AVIF twins (1068 files) | — | 37 MB |
| WebP twins, for comparison | 50 MB | 50 MB |

- **Repository:** about 3.3 GB, so the twins add roughly 1%.
- **GitHub Pages:** a published site is capped at 1 GB, which leaves plenty of room.

## Why commit them

Generating the twins at build time would mean either:
- running the per-image adaptive quality search (40.5 dB against the WebP twin, on both papers) on every CI run, or
- keeping a cache keyed on the masters' hashes, which would also have to stay correct.

Neither helps players. Committed twins are made once by `npm run art:intake` from the masters, like the WebP twins, and `sources.json` records which master each one came from.

## Guard

`scripts/check/check-bundle-budget.mjs`, which runs in `npm run build`, fails when the published site passes **600 MB**. That trips well before the 1 GB Pages cap, so the next big jump is seen. Raise the guard only as a decision of its own, recorded here.
