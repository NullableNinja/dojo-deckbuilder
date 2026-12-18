// The desktop shell (desktop/play-main.cjs) keeps the game window on the packaged page: new windows are refused, web
// links open in the player's browser, navigation elsewhere is stopped and only the permissions the game uses are given.
// Electron is replaced by a recording stand-in, so this runs under plain Node.
import test from "node:test";
import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const mainPath = require.resolve("../../desktop/play-main.cjs");

function loadWithFakeElectron() {
  const handlers = {}, opened = [];
  let permissionHandler, windowOpen;
  const contents = { setWindowOpenHandler: (fn) => { windowOpen = fn; }, on: (name, fn) => { handlers[name] = fn; } };
  class BrowserWindow { constructor(options) { this.options = options; this.webContents = contents; } loadFile() {} static getAllWindows() { return []; } }
  const app = { whenReady: () => ({ then: (fn) => fn() }), on: () => {} };
  const electron = { app, BrowserWindow, shell: { openExternal: (url) => opened.push(url) }, session: { defaultSession: { setPermissionRequestHandler: (fn) => { permissionHandler = fn; } } } };
  const original = Module._load;
  Module._load = function (request, ...rest) { return request === "electron" ? electron : original.call(this, request, ...rest); };
  try { delete require.cache[mainPath]; require(mainPath); } finally { Module._load = original; }
  return { handlers, opened, windowOpen: (url) => windowOpen({ url }), permission: (name) => new Promise((resolve) => permissionHandler(null, name, resolve)) };
}

test("new windows are refused; an https link opens in the browser, anything else is dropped", () => {
  const shell = loadWithFakeElectron();
  assert.deepEqual(shell.windowOpen("https://example.test/"), { action: "deny" });
  assert.deepEqual(shell.windowOpen("javascript:alert(1)"), { action: "deny" });
  assert.deepEqual(shell.opened, ["https://example.test/"]);
});

test("navigation stays on the packaged page", () => {
  const shell = loadWithFakeElectron();
  const page = pathToFileURL(join(mainPath, "..", "dist", "index.html")).href;
  const navigate = (url) => { let stopped = false; shell.handlers["will-navigate"]({ preventDefault: () => { stopped = true; } }, url); return stopped; };
  assert.equal(navigate(`${page}#play`), false, "a route of the game");
  assert.equal(navigate("file:///etc/passwd"), true, "another local file");
  assert.equal(navigate("https://example.test/"), true, "a web page");
});

test("only the permissions the game uses are given", async () => {
  const shell = loadWithFakeElectron();
  assert.equal(await shell.permission("clipboard-sanitized-write"), true);
  for (const name of ["media", "geolocation", "midi", "openExternal"]) assert.equal(await shell.permission(name), false, name);
});
