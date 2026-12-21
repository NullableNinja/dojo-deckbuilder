// Static server for one built dist on a fixed port (4291-4294), under the base it was built for.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json" };
export function serve(dist, port) {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const base = (/(?:src|href)="(\/[^"]*?\/)assets\//.exec(html) ?? [, "/"])[1];
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (!url.pathname.startsWith(base)) { response.writeHead(404).end(); return; }
    let path = normalize(join(dist, decodeURIComponent(url.pathname.slice(base.length))));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
    if (!existsSync(path)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(readFileSync(path));
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ server, origin: `http://127.0.0.1:${port}${base}` })));
}
