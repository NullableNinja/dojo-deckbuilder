#!/usr/bin/env node
// The installable app's screenshots (the web manifest's `screenshots`, shown in the browser's richer install sheet), taken
// with the shared shot rig (scripts/probes/shots.mjs: seeded, clock frozen, motion stopped, a Level 30 save) at a real
// phone's size, 390 x 844 at 3x (1170 x 2532), in light and in dark. It converts them to WebP in public/screenshots/
// (Python's PIL, as scripts/build/art-intake.mjs does) and rewrites the manifest's list. Run after the screens change:
//   npm run build && node scripts/build/make-store-screenshots.mjs
// Store listings (Google Play, the App Store) are the owner's call and take their own sizes; this is only the manifest.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
/** Each screenshot: the shot rig's route, the file it becomes and the label an install sheet reads out. */
const SHOTS = [
  { route: "home", file: "home", label: "Home: your next fight, the day's work and your standing" },
  { route: "cards", file: "cards", label: "The Card Library: every card, its art and its rules" },
  { route: "#ladder", file: "ladder", label: "The Corporate Ladder: seven floors, one fighter" },
];
const THEMES = ["light", "dark"];
const SIZE = { name: "phone-390", width: 390, height: 844, scale: 3 };
const raw = `${root}shots/store-screenshots`;

rmSync(raw, { recursive: true, force: true });
execFileSync("node", ["scripts/probes/shots.mjs", "--routes", SHOTS.map((shot) => shot.route).join(","), "--sizes", SIZE.name, "--scale", String(SIZE.scale), "--save", "veteran", "--out", raw], { cwd: root, stdio: "inherit" });

/** The shot rig names a file route-save-size-theme; its route part drops the hash ("#ladder" is "ladder"). */
const shotFile = (shot, theme) => `${raw}/${shot.route.replace(/^#/, "").replace(/\//g, "-")}-veteran-${SIZE.name}-${theme}.png`;
const entries = SHOTS.flatMap((shot) => THEMES.map((theme) => ({ shot, theme, from: shotFile(shot, theme), to: `screenshots/${shot.file}-${theme}.webp` })));
rmSync(`${root}public/screenshots`, { recursive: true, force: true });
mkdirSync(`${root}public/screenshots`, { recursive: true });
const jobs = JSON.stringify(entries.map((entry) => [entry.from, `${root}public/${entry.to}`]));
execFileSync("python3", ["-c", "import json,sys\nfrom PIL import Image\nfor src, dst in json.loads(sys.argv[1]): Image.open(src).convert('RGB').save(dst, 'WEBP', quality=82, method=6)", jobs], { stdio: "inherit" });

const manifestPath = `${root}public/manifest.webmanifest`;
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.screenshots = entries.map(({ shot, theme, to }) => ({
  src: to, sizes: `${SIZE.width * SIZE.scale}x${SIZE.height * SIZE.scale}`, type: "image/webp", form_factor: "narrow", label: `${shot.label} (${theme} theme)`,
}));
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${entries.length} screenshots in public/screenshots/, listed in public/manifest.webmanifest`);
