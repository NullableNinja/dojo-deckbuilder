# Dojo Deckbuilder

The official interactive companion and Quick Duel field test for **Dojo Deckbuilder**.

## Live site

<https://nullableninja.github.io/dojo-deckbuilder/>

## Source of truth

Game content is authored under `content/`.

- `content/dojo-game.json` — executable game definition and global configuration
- `content/rules.json` — rules and rulings content
- `content/cards.json` — canonical printed card catalog
- `content/effects.json` — reusable structured-effect vocabulary
- `content/card-effects/*.json` — executable card behavior by family
- `content/card-effects.json` — generated aggregate; do not hand-edit

`app/data/` is generated application data. It is a consumer of canonical content, not an authoring surface. Run `npm run game:generate` after canonical edits and commit the generated result.

## Local development

Requires Node.js 22.12 or newer.

```bash
npm ci
npm run dev
```

Useful commands:

```bash
npm run verify          # canonical generation/check + runtime tests + production build
npm run game:generate   # regenerate application data from content/
npm run engine:local    # two-player terminal engine
npm run engine:ai       # human vs. bot terminal engine
npm run simulate -- 10000
```

Simulation output is local/generated analysis under `reports/` and is intentionally not committed.

## Architecture

The maintenance rule is simple:

> **Canonical JSON defines the game. Runtime code executes it. React orchestrates it. CSS presents it.**

Do not add a mechanic to React or CSS when it belongs in canonical content or a reusable resolver. Compatibility fallbacks may still exist while older printed effects finish migrating; new mechanics should not extend those fallbacks.

See `docs/ENGINE-ARCHITECTURE.md` for the executable-data boundary.

## Project structure

- `content/` — canonical rules, cards, effects, schemas, and structured card behavior
- `engine/` — deterministic terminal/simulation engine
- `app/` — React companion, Quick Duel orchestration, shared runtime hosts, and generated `app/data/`
- `src/` — Vite entry point and Playtest event/VFX infrastructure
- `tests/` — small permanent architecture/runtime behavior gate
- `scripts/` — canonical generation/validation and production-card tooling
- `public/` — static web/PWA/download assets

Quick Duel presentation is intentionally consolidated into `app/ui/globals.css`, `app/cards/card-inspector.css`, and `app/mat/mat.css`; do not reintroduce one-off patch stylesheets.

## Adding fighters and artwork

See [Fighter assets](app/assets/fighters/README.md). Put portraits and sprite sets together in `app/assets/fighters/<fighter-slug>/`, edit canonical card JSON in `content/`, and regenerate application data. The Training Mat (`playground/`) and the standalone Test Arena have been retired. Profile avatar art and printed card images are separate assets with different uses.

## Deployment

`.github/workflows/ci.yml` runs the checks (`npm run verify:fast`, the slow tier, the shell check, accessibility) on every pull request and on `main`. `.github/workflows/deploy-pages.yml` deploys `main` to GitHub Pages once its own `verify` passes, without waiting for the slower checks, which report beside it.

## License and forking

Dojo Deckbuilder is free to download, change and share.

- **Code** (engine, site, scripts, tests): MIT, see [`LICENSE`](LICENSE).
- **Game content** (rules, card text, artwork, design docs): CC BY 4.0, see [`LICENSE-CONTENT.md`](LICENSE-CONTENT.md). Credit "Dojo Deckbuilder by NullableNinja and contributors" and link back.
- **Fonts**: SIL Open Font License (files in `app/assets/fonts/`).

To make your own variant, edit the JSON under `content/`, run `npm run game:generate`, and every part of the game (the browser mat, the simulator and the terminal engine) picks up the change. `docs/one-engine-plan.md` explains how the rules engine is organised.
