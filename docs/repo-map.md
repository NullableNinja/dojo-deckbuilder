# Repo map

What each top-level folder is for now (Dec 12 cleanup, decision row in `docs/owner-decisions.md`). Old folders that
were removed (`redesign/`, `review/`, `qr/`, the Training Mat in `playground/`) are still in git history.

| Folder | What it is for |
|---|---|
| `app/` | The game's browser code (React pages, mat, Forge, Story, Ladder) plus its runtime art in `app/assets/` and generated data in `app/data/`. |
| `art-sources/` | Full-size art masters that scripts turn into web copies: `second-printing/` card art, `cast/` illustration cast, `forge-actors/` pose names. |
| `content/` | Canonical game data in JSON: cards, rules, packs, modes, Story campaigns and packages, editions (with their authoring sources under `content/editions/second-printing/source/`) and the Living Dojo roster (`content/living-dojo/source/`). |
| `desktop/` | Electron entry points for the offline desktop package (`npm run package:offline`). |
| `docs/` | Plans and specs still in force, the decision log (`owner-decisions.md`), the backlog, and requests for ChatGPT (`docs/for-chatgpt/`). |
| `engine/` | The one rules engine (framework-free, seeded), shared by the browser, the simulator and online play. |
| `public/` | Files served as-is: favicon, PWA manifest, icons and the service worker. |
| `scripts/` | Build, generate and check scripts (`npm run ...`), including the card-authoring helpers in `scripts/card-authoring/`. |
| `src/` | The Vite entry (`src/main.tsx`) and the mat's VFX runtime that `index.html` loads. |
| `tests/` | The `npm test` suite and its fixtures (`tests/fixtures/`). |
| `.github/` | CI: the Pages deploy and the Learned Combos build workflows. |

## Where new material goes

- **New Second Printing card art:** a 1536 x 1152 PNG in `art-sources/second-printing/` listed in its `manifest.json`, then `python3 scripts/build-second-printing-art.py`.
- **New card designs (edition source):** `content/editions/second-printing/source/`, then `npm run editions:build`.
- **New Forge poses or props:** PNG masters in `app/assets/forge/actors/<actor>/` or `app/assets/forge/props/`, then `python3 scripts/build-forge-props.py`.
- **Fighter sprites and portraits:** `app/assets/fighters/<fighter>/` (see its `README.md`).
- **Location backdrops:** `app/assets/locations/backdrops/` (see its `README.md`).
- **Story packages:** `content/story/packages/<package>/` in the format of `docs/story/story-package-guide.md`.
