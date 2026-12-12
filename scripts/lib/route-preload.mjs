// Route preloading (docs/performance-audit.md). The shell loads each page's code lazily, so a cold visit to #cards
// would otherwise wait for the shell to download and run before it even asks for the Card Library: a waterfall that
// costs whole round trips on a phone. At build time this maps each hash to the files its page needs; a tiny inline
// script in index.html reads the address and asks for those files at once, in parallel with the shell.
//
// Presentation-only: the files are only fetched early (modulepreload for scripts, preload for stylesheets, so the
// cascade order is untouched). The page still loads them through its own lazy import.

/**
 * The first part of a hash (#cards/..., #ladder) and the module the shell's route switch loads lazily for it
 * (app/shell/companion-app.tsx). Home is the shell itself; a hash missing here simply preloads nothing.
 */
export const ROUTE_MODULES = {
  play: "app/play/play-setup.tsx",
  playtest: "app/play/play-setup.tsx",
  campaigns: "app/story/story-home.tsx",
  cards: "app/cards/card-pages.tsx",
  card: "app/cards/card-pages.tsx",
  printing: "app/cards/card-pages.tsx",
  collection: "app/cards/card-pages.tsx",
  forge: "app/forge/card-forge-page.tsx",
  ladder: "app/ladder/ladder-page.tsx",
  fieldtest: "app/ladder/ladder-page.tsx",
  settings: "app/shell/settings-page.tsx",
  save: "app/shell/settings-page.tsx",
  rules: "app/learn/rules-reader.tsx",
  manual: "app/learn/field-manual-page.tsx",
  // The Glossary and Rulings addresses (and #house-rules) open the Field Manual (decision 281).
  glossary: "app/learn/field-manual-page.tsx",
  rulings: "app/learn/field-manual-page.tsx",
  "house-rules": "app/learn/field-manual-page.tsx",
  quickstart: "app/learn/reference-pages.tsx",
  story: "app/learn/reference-pages.tsx",
  search: "app/shell/search-page.tsx",
  daily: "app/today/daily-bout-ui.tsx",
  replay: "app/replay/replay-page.tsx",
  duel: "app/play/friends-page.tsx",
  kata: "app/learn/kata-page.tsx",
  personnel: "app/career/personnel-page.tsx",
  cases: "app/play/cases-page.tsx",
  jobs: "app/today/job-board-page.tsx",
  fundamentals: "app/learn/fundamentals-page.tsx",
  review: "app/today/quarterly-review-page.tsx",
};

/**
 * For each hash key, the files its page loads: the chunk holding the module and everything that chunk imports
 * statically, with their stylesheets, minus what the shell (`shell`, the entry's own closure) already loads.
 * `bundle` is Rollup's output bundle; module ids are matched by their path relative to `root`.
 */
export function routePreloads(bundle, root, entryName = "main") {
  const chunks = Object.values(bundle).filter((output) => output.type === "chunk");
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const closure = (start) => {
    const files = new Set(), queue = [start];
    while (queue.length) {
      const chunk = queue.pop();
      if (!chunk || files.has(chunk.fileName)) continue;
      files.add(chunk.fileName);
      for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
      for (const next of chunk.imports) queue.push(byFile.get(next));
    }
    return files;
  };
  const entry = chunks.find((chunk) => chunk.isEntry && chunk.name === entryName);
  const shell = entry ? closure(entry) : new Set();
  const relative = (id) => id.replaceAll("\\", "/").replace(`${root.replaceAll("\\", "/").replace(/\/$/, "")}/`, "");
  const chunkOf = (module) => chunks.find((chunk) => chunk.facadeModuleId && relative(chunk.facadeModuleId) === module)
    ?? chunks.find((chunk) => (chunk.moduleIds ?? Object.keys(chunk.modules ?? {})).some((id) => relative(id) === module));
  const map = {};
  for (const [key, module] of Object.entries(ROUTE_MODULES)) {
    const chunk = chunkOf(module);
    if (!chunk) continue;
    map[key] = [...closure(chunk)].filter((file) => !shell.has(file)).sort();
  }
  return map;
}

/** The map in a compact form for the page: one list of files, and each route as indexes into it. */
export function compactMap(map) {
  const files = [...new Set(Object.values(map).flat())].sort();
  const index = new Map(files.map((file, position) => [file, position]));
  return { f: files, r: Object.fromEntries(Object.entries(map).map(([key, list]) => [key, list.map((file) => index.get(file))])) };
}

/** The route key of an address's hash, as the inline script reads it ("#cards/x" -> "cards"). */
export const routeKey = (hash) => decodeURIComponent((hash.replace(/^#\/*/, "").split(/[/?]/)[0] || "")).toLowerCase();

/** The inline script: reads the hash's first part and adds a preload for each of its files. ES5, no dependencies. */
export function preloadScript(map, base) {
  return `(function(){try{var m=${JSON.stringify(compactMap(map))},b=${JSON.stringify(base)};var k=decodeURIComponent((location.hash.replace(/^#\\/*/,"").split(/[/?]/)[0]||"")).toLowerCase();var f=Object.prototype.hasOwnProperty.call(m.r,k)?m.r[k]:null;if(!f)return;for(var i=0;i<f.length;i++){var n=m.f[f[i]],l=document.createElement("link"),c=/\\.css$/.test(n);l.rel=c?"preload":"modulepreload";if(c)l.as="style";l.crossOrigin="";l.href=b+n;document.head.appendChild(l);}}catch(e){}})();`;
}

/** index.html with the preload script just before the first module script, so it starts before the shell runs. */
export function withRoutePreload(html, map, base) {
  const tag = `<script>${preloadScript(map, base)}</script>\n    `;
  const at = html.indexOf('<script type="module"');
  return at < 0 ? html.replace("</head>", `${tag}</head>`) : `${html.slice(0, at)}${tag}${html.slice(at)}`;
}
