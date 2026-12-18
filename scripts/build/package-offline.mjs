// Packs the offline build into Dojo-Deckbuilder-offline.zip: dist/, the local server and launchers for each platform
// (npm run package:offline).
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { packager } from "@electron/packager";
import { loadGameData } from "../../engine/rules-loader.mjs";
import { modeSummary } from "../../engine/modes.mjs";

const repo = resolve(process.cwd());
const packageRoot = resolve(repo, "offline-package");
const stage = resolve(packageRoot, "dojo-deckbuilder-offline");
const zip = resolve(packageRoot, "Dojo-Deckbuilder-offline.zip");
const data = await loadGameData();
const modes = modeSummary(data);
const require = createRequire(import.meta.url);

await rm(stage, { recursive: true, force: true });
await rm(zip, { force: true });
await mkdir(packageRoot, { recursive: true });
await mkdir(stage, { recursive: true });
const offlineIndex = await readFile(resolve(repo, "dist", "index.html"), "utf8");
if (!offlineIndex.includes('src="./assets/') || offlineIndex.includes('src="/dojo-deckbuilder/')) {
  throw new Error("Offline packaging requires a relative-asset build. Run npm run build:offline before packaging.");
}
await cp(resolve(repo, "dist"), join(stage, "dist"), { recursive: true });
await cp(resolve(repo, "engine"), join(stage, "engine"), { recursive: true });
await cp(resolve(repo, "app", "data"), join(stage, "app", "data"), { recursive: true });
await cp(resolve(repo, "content"), join(stage, "content"), { recursive: true });
await cp(resolve(repo, "scripts", "probes/offline-server.mjs"), join(stage, "tools", "probes/offline-server.mjs"));
if (process.platform === "win32") {
  await cp(process.execPath, join(stage, "runtime", "node.exe"));
}

let playAppName = null;
let playExeName = null;
if (process.platform === "win32") {
  const electronRoot = resolve(packageRoot, "electron-build");
  const playSource = resolve(electronRoot, "play-source");
  await rm(electronRoot, { recursive: true, force: true });
  await mkdir(playSource, { recursive: true });
  await cp(resolve(repo, "dist"), join(playSource, "dist"), { recursive: true });
  await cp(resolve(repo, "desktop", "play-main.cjs"), join(playSource, "play-main.cjs"));
  await writeFile(join(playSource, "package.json"), `${JSON.stringify({ name: "dojo-deckbuilder-desktop", productName: "Dojo Deckbuilder", version: "1.0.0", main: "play-main.cjs" }, null, 2)}\n`);

  const electronVersion = require("electron/package.json").version;
  const [playOutput] = await packager({ dir: playSource, out: electronRoot, name: "Dojo-Deckbuilder", platform: "win32", arch: "x64", electronVersion, overwrite: true, asar: true });
  playAppName = basename(playOutput);
  playExeName = "Dojo-Deckbuilder.exe";
  await cp(playOutput, join(stage, "apps", playAppName), { recursive: true });
}
await writeFile(join(stage, "package.json"), `${JSON.stringify({ type: "module", private: true }, null, 2)}\n`);
await writeFile(join(stage, "mode-manifest.json"), `${JSON.stringify({ rulesVersion: data.definition.rulesVersion, rulesRevision: data.definition.rulesRevision, ...modes }, null, 2)}\n`);
const launcher = process.platform === "win32" ? "%~dp0runtime\\node.exe" : "node";
const playCommand = process.platform === "win32"
  ? `@echo off\r\ncd /d "%~dp0"\r\n"%~dp0apps\\${playAppName}\\${playExeName}"\r\n`
  : `@echo off\r\ncd /d "%~dp0"\r\n"${launcher}" tools\\offline-server.mjs --root=dist %*\r\n`;
await writeFile(join(stage, "play.cmd"), playCommand);
const readme = [
  "# Dojo Deckbuilder Offline",
  "",
  `Rules snapshot: **${data.definition.rulesVersion}/${data.definition.rulesRevision}**`,
  "",
  "This package uses the generated canonical data in `app/data` and the authoritative headless engine in `engine`. It does not need a network connection.",
  "",
  "## Play locally",
  "",
  "Run `play.cmd` or double-click the Dojo Deckbuilder executable under `apps`. It opens a native desktop window and does not use a web browser or local server.",
  "",
  "## Canonical source",
  "",
  "The included `content` directory is the authored source snapshot. Generated projections under `app/data` are included for offline execution.",
  "",
].join("\\n");
await writeFile(join(stage, "README-OFFLINE.md"), `${readme}\n`);

const archive = process.platform === "win32"
  ? spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stage}', '${zip}', [System.IO.Compression.CompressionLevel]::Fastest, $false)`], { stdio: "inherit" })
  : spawnSync("tar", ["-a", "-c", "-f", zip, "-C", dirname(stage), stage.split(/[\\/]/).pop()], { stdio: "inherit" });
if (archive.status !== 0) throw new Error(`Could not create offline archive (status ${archive.status}). The unpacked package remains at ${stage}.`);
console.log(JSON.stringify({ package: zip, unpacked: stage, rulesVersion: data.definition.rulesVersion, rulesRevision: data.definition.rulesRevision, executableModes: modes.executable.map((mode) => mode.id), unavailableModes: modes.unavailable.map((mode) => mode.id) }, null, 2));
