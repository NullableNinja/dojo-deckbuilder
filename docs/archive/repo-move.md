# Moving the game to `NullableNinja/dojo-deckbuilder`

The owner's decision (Dec 12, `docs/cleanup/README.md`): the game moves to a brand-new repository named
`dojo-deckbuilder` with one fresh commit of the cleaned tree. The original repository becomes
`dojo-deckbuilder-classic`; `dojo-deckbuilder-v2` is deleted later. The site moves from
`https://nullableninja.github.io/dojo-deckbuilder-v2/` to `https://nullableninja.github.io/dojo-deckbuilder/`.

## What the code already does

- **Build path from the repository name.** `scripts/lib/pages-base.mjs` turns `GITHUB_REPOSITORY` (set by GitHub
  Actions) into Vite's `base`, so the new repository builds for `/dojo-deckbuilder/` with no edit. Locally the
  default is `/dojo-deckbuilder/` too. Everything else follows the base: the service worker's scope (registered at
  `BASE_URL`), the manifest's `start_url` and `scope` (relative, `./`), the route preloads, the canonical and `og:url`
  links, and the sign-in redirect (the page's own address, unless `VITE_SUPABASE_REDIRECT_URL` says otherwise).
- **One save prefix, `paper-fu:`.** Every record is named through `saveKey()` in `app/platform/save-manifest.ts`. On the first
  start of this release, `moveSavePrefix` (`app/platform/save-store.ts`) copies every `dojo-deckbuilder-v2:*` record to
  `paper-fu:*` when the new name is still empty, then writes `paper-fu:save-prefix-moved`. Later starts change nothing.
  The old records are **never removed** in this release, and until the copy has finished, reads fall back to them.
  Cloud records are named without any prefix, so the cloud save is the same before and after the move
  (`tests/platform/save-prefix-move.test.mjs`).
- **No clash with the classic game.** The classic game at `/dojo-deckbuilder-classic/` shares the origin
  `nullableninja.github.io`, so it shares `localStorage` too. It keeps bare records (`paper-fu-career-v1`,
  `ddb-engine-duel`, …, read from the original repository on Dec 12, last commit Dec 2) and never a `paper-fu:` one.
  Its service worker deletes caches named `dojo-deckbuilder-companion-*`, so this game's caches are named
  `paper-fu-companion-*`. Never use a `dojo-deckbuilder:` save prefix or cache prefix here.

## Owner steps

1. **Rename the original repository.** GitHub → `NullableNinja/dojo-deckbuilder` → Settings → General → Repository
   name: `dojo-deckbuilder-classic` → Rename. Its Pages site moves to `/dojo-deckbuilder-classic/` (GitHub redirects
   the repository page, not the Pages site). Check that its Pages build still deploys.
2. **Create the new repository.** github.com/new → owner `NullableNinja`, name `dojo-deckbuilder`, **Public**, and
   **no** README, .gitignore or license (the first push brings them).
3. **Install the Claude GitHub App on it.** https://github.com/apps/claude/installations/select_target →
   NullableNinja → add `dojo-deckbuilder` to the selected repositories. (Cloud sessions can then push to it.)
4. **First push.** A cloud session pushes the cleaned tree as one commit to `main`.
5. **Pages.** Settings → Pages → Build and deployment → Source: **GitHub Actions**. The workflow
   `.github/workflows/deploy-pages.yml` deploys on every push to `main`; re-run it once after this step.
6. **Repository variables** (Settings → Secrets and variables → Actions → **Variables** tab; variables, not secrets:
   the values are public by design). Copy them from `dojo-deckbuilder-v2` by name:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_SUPABASE_REDIRECT_URL`: leave it **unset** for the website (the redirect is then the page's own
     address). If it is set, it must be `https://nullableninja.github.io/dojo-deckbuilder/`, never the `-v2` address.
   - `VITE_AUTH_PROVIDERS`

   The workflow uses no repository secrets.
7. **Supabase.** Dashboard → Authentication → URL Configuration:
   - Site URL: `https://nullableninja.github.io/dojo-deckbuilder/`
   - Redirect URLs: add `https://nullableninja.github.io/dojo-deckbuilder/`. Keep the `-v2` address until that site is
     deleted, then remove it.
   - If Google or Discord sign-in is switched on, their consoles list the Supabase callback, not the site, so nothing
     changes there.
8. **Check the new site.** Open `https://nullableninja.github.io/dojo-deckbuilder/`, sign in with an e-mail link, and
   confirm the ID card shows your level.
9. **Later:** delete `dojo-deckbuilder-v2` (Settings → Danger Zone) once the new site has run for a while. Its Pages
   site stops then.

## What players see

- **Local saves carry over.** The origin (`nullableninja.github.io`) is the same, so the new site reads the same
  browser storage. The first visit copies every record under the new prefix; nothing is removed, so going back to the
  old address still works while it exists.
- **Signed-in players** keep their cloud save: it is tied to the account, not the address. They may need to sign in
  again on the new address (the session is copied with the rest, but the redirect address changed).
- **The installed app** (home screen / PWA) belongs to the old address. It keeps opening the old site until that is
  deleted. Players reinstall from the new address (browser menu → Install / Add to Home Screen) and can remove the old
  icon. Their saves are already there.
- **Bookmarks and shared links** (`#save/…`, friend invites, replay codes) to the `-v2` address stop working when the
  old site is deleted; the codes themselves paste into the new site.

## Not in this release

- Removing the `dojo-deckbuilder-v2:*` records. A later release may, once every active device has run the move.
- Renaming feature modules (`story-v2`, `ladder-v2`, …): a separate scripted rename lane.
