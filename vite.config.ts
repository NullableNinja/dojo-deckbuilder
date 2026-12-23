import react from "@vitejs/plugin-react";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { gzipSync } from "node:zlib";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { fillServiceWorker, shellAssets, supabaseHost, withContentSecurityPolicy } from "./scripts/lib/app-shell.mjs";
import { pagesBase } from "./scripts/lib/pages-base.mjs";
import { routePreloads, withRoutePreload } from "./scripts/lib/route-preload.mjs";
import { classicActHeadings, loadSecondPrintingData } from "./scripts/lib/story-package-fs.mjs";
import { storyCardIndex, storyCardText } from "./engine/story/catalog.mjs";
import { layerOrderPlugin } from "./scripts/lib/layer-order.mjs";
import { isContentJson, stripJsonComments } from "./scripts/lib/json-comments.mjs";
import { fighterSpriteSizes } from "./scripts/build/fighter-sprite-sizes.mjs";
import { newestKey } from "./app/platform/whats-new-key.ts";

/**
 * The board's card faces and run catalog come from the same Second Printing game data the bouts play. The cards'
 * printed words are their own module, which the board imports lazily once it has painted (app/story/story-assets.ts).
 * The Classic shelf only needs act headings. Build both projections so neither route imports unused game data.
 */
function storyData(): Plugin {
  const cards = "virtual:saga-cards";
  const text = "virtual:saga-card-text";
  const acts = "virtual:classic-act-headings";
  let root = ".";
  return {
    name: "paper-fu-story-data",
    configResolved(config) { root = config.root; },
    resolveId: (source) => [cards, text, acts].includes(source) ? `\0${source}` : null,
    load(resolved) {
      if (resolved === `\0${cards}`) return `export default ${JSON.stringify(storyCardIndex(loadSecondPrintingData(root)))};`;
      if (resolved === `\0${text}`) return `export default ${JSON.stringify(storyCardText(loadSecondPrintingData(root)))};`;
      if (resolved === `\0${acts}`) return `export default ${JSON.stringify(classicActHeadings(root))};`;
      return null;
    },
  };
}

/**
 * The newest What's new entry's key (virtual:whats-new-newest): the Field Agent badge's dot needs only this, so the shell
 * never carries content/whats-new.json; the entries load with the sheet.
 */
function whatsNewNewest(): Plugin {
  const id = "virtual:whats-new-newest";
  let root = ".";
  return {
    name: "paper-fu-whats-new-newest",
    configResolved(config) { root = config.root; },
    resolveId: (source) => (source === id ? `\0${id}` : null),
    async load(resolved) {
      if (resolved !== `\0${id}`) return null;
      const file = join(root, "content", "whats-new.json");
      this.addWatchFile(file);
      const { entries } = JSON.parse(await readFile(file, "utf8"));
      return `export default ${JSON.stringify(newestKey(entries))};`;
    },
  };
}

/** Drops the "$comment" notes from every bundled content file (scripts/lib/json-comments.mjs): no screen reads them. */
function jsonComments(): Plugin {
  return {
    name: "paper-fu-json-comments",
    enforce: "pre",
    transform: (code, id) => (isContentJson(id) ? stripJsonComments(code) : null),
  };
}

/**
 * The installable app's build steps (scripts/lib/app-shell.mjs): a Content-Security-Policy in every page, and the service
 * worker's build id and offline file list. Web builds only: the offline package and Electron load from file:// and
 * register no worker.
 */
function appShell(connectHost: string | null): Plugin {
  let root = process.cwd();
  let outDir = "dist";
  return {
    name: "paper-fu-app-shell",
    apply: "build",
    configResolved(config) { root = config.root; outDir = config.build.outDir; },
    transformIndexHtml: { order: "post", handler: (html) => withContentSecurityPolicy(html, { connectHost }) },
    async writeBundle(_options, bundle) {
      const worker = join(outDir, "sw.js");
      const assets = shellAssets(bundle);
      const essential = shellAssets(bundle, "main", false);
      const fileBytes = Object.fromEntries(assets.map((file: string) => {
        const output = bundle[file];
        const source = output.type === "chunk" ? output.code : output.source;
        return [file, gzipSync(source, { level: 9 }).length];
      }));
      const routes = routePreloads(bundle, root, "main", { includeDeferred: true }) as Record<string, string[]>;
      const group = (...hashes: string[]) => [...new Set(hashes.flatMap((hash) => routes[hash] ?? []))].sort();
      const packs = {
        matches: group("play", "duel", "replay", "today", "daily", "jobs", "review"),
        story: group("campaigns"),
        ladder: group("ladder"),
        training: group("learn", "fundamentals", "kata", "quickstart"),
        library: group("cards", "collection", "forge", "manual", "rules", "search"),
        all: assets.filter((file: string) => !essential.includes(file)),
      };
      await writeFile(worker, fillServiceWorker(await readFile(worker, "utf8"), assets, { essential, packs, fileBytes }));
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

/** The commit a build is made from: the version the Story odds a device keeps are measured under (app/story/story-odds.ts). */
function buildCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim();
  } catch (error) {
    // No commit to name the build: name it by its time, so stored Story odds never outlive it.
    console.warn("vite: no git commit for VITE_APP_BUILD; using the build time", error);
    return `built-${Date.now()}`;
  }
}

export default defineConfig(({ mode }) => {
  // Public by design (docs/supabase-setup.md); absent by default, which leaves sign-in off.
  const env = loadEnv(mode, process.cwd(), "VITE_");
  process.env.VITE_APP_BUILD ??= buildCommit();

  return {
    // The Pages path follows the repository name (scripts/lib/pages-base.mjs); the service worker's scope, the manifest's
    // start_url and scope (relative), the route preloads and the sign-in redirect all follow the base.
    base: mode === "offline" ? "./" : pagesBase(),
    plugins: [react(), jsonComments(), storyData(), whatsNewNewest(), layerOrderPlugin(), fighterSpriteSizes(), ...(mode === "offline" ? [] : [routePreload(), appShell(supabaseHost(env.VITE_SUPABASE_URL))])],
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
