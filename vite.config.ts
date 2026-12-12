import react from "@vitejs/plugin-react";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { fillServiceWorker, shellAssets, supabaseHost, withContentSecurityPolicy } from "./scripts/lib/app-shell.mjs";
import { pagesBase } from "./scripts/lib/pages-base.mjs";
import { routePreloads, withRoutePreload } from "./scripts/lib/route-preload.mjs";
import { loadSecondPrintingData } from "./scripts/lib/story-package-fs.mjs";
import { storyCardIndex } from "./engine/story/catalog.mjs";
import { layerOrderPlugin } from "./scripts/lib/layer-order.mjs";

/**
 * `virtual:saga-cards`: the card faces and run catalog Story's board reads (engine/story/catalog.mjs storyCardIndex),
 * computed here from the same Second Printing game data the bouts play, so the board's chunk carries a small JSON instead
 * of the rules runtime (scripts/check/check-bundle-budget.mjs STORY_ROUTES).
 */
function sagaCards(): Plugin {
  const id = "virtual:saga-cards";
  let root = ".";
  return {
    name: "paper-fu-saga-cards",
    configResolved(config) { root = config.root; },
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (resolved) => (resolved === `\0${id}` ? `export default ${JSON.stringify(storyCardIndex(loadSecondPrintingData(root)))};` : null),
  };
}

/**
 * The installable app's build steps (scripts/lib/app-shell.mjs): a Content-Security-Policy in every page, and the service
 * worker's build id and offline file list. Web builds only: the offline package and Electron load from file:// and
 * register no worker.
 */
function appShell(connectHost: string | null): Plugin {
  let outDir = "dist";
  return {
    name: "paper-fu-app-shell",
    apply: "build",
    configResolved(config) { outDir = config.build.outDir; },
    transformIndexHtml: { order: "post", handler: (html) => withContentSecurityPolicy(html, { connectHost }) },
    async writeBundle(_options, bundle) {
      const worker = join(outDir, "sw.js");
      await writeFile(worker, fillServiceWorker(await readFile(worker, "utf8"), shellAssets(bundle)));
    },
  };
}

/**
 * Route preloading (scripts/lib/route-preload.mjs): a cold visit to #cards, #ladder, … asks for that page's files at once,
 * in parallel with the shell, instead of after it. Runs before the app shell's policy so its inline script is hashed.
 */
function routePreload(): Plugin {
  let root = process.cwd();
  let base = "/";
  return {
    name: "paper-fu-route-preload",
    apply: "build",
    configResolved(config) { root = config.root; base = config.base; },
    transformIndexHtml: {
      order: "post",
      handler: (html, context) => (context.bundle && context.filename.endsWith("index.html") ? withRoutePreload(html, routePreloads(context.bundle, root), base) : html),
    },
  };
}

export default defineConfig(({ mode }) => {
  // Public by design (docs/supabase-setup.md); absent by default, which leaves sign-in off.
  const env = loadEnv(mode, process.cwd(), "VITE_");

  return {
    // The Pages path follows the repository name (scripts/lib/pages-base.mjs); the service worker's scope, the manifest's
    // start_url and scope (relative), the route preloads and the sign-in redirect all follow the base.
    base: mode === "offline" ? "./" : pagesBase(),
    plugins: [react(), sagaCards(), layerOrderPlugin(), ...(mode === "offline" ? [] : [routePreload(), appShell(supabaseHost(env.VITE_SUPABASE_URL))])],
    build: {
      outDir: "dist",
      emptyOutDir: true,
      rolldownOptions: {
        input: mode === "offline" ? undefined : { main: "index.html" },
        output: {
          codeSplitting: {
            // Do not force app/play/play-setup.tsx into a named group: a group pulls every module it shares
            // with the entry (card catalog, art map, rules JSON) into that chunk, so the Home page then
            // downloads the whole game runtime. The lazy import("./playtest") already names its chunk.
            groups: [
              {
                name: "structured-effects",
                test: /app[\\/]data[\\/]card-effects\.json$/,
                priority: 20,
              },
              // The save store (and its manifest) is tiny and read by every page: its own chunk, so a small lazy
              // chunk that reads a save (Story's docket on Home) never pulls in the match runtime it would otherwise share.
              {
                name: "save-store",
                test: /app[\\/]platform[\\/]save-(store|manifest)\.ts$/,
                priority: 30,
              },
              // The edition helpers and the retired-match rule: tiny, and read by Home (its kept match is not offered when
              // it is retired) as well as by every match page, so they stand alone in one small chunk.
              {
                name: "editions",
                test: /(app[\\/]play[\\/](editions|retired-match)\.ts|engine[\\/]table-modes\.mjs)$/,
                priority: 30,
              },
              // The engine's seeded RNG: shared by the match runtime and the story engine, so it stands alone too.
              {
                name: "rng",
                test: /engine[\\/]rng\.mjs$/,
                priority: 30,
              },
            ],
          },
        },
      },
    },
  };
});
