const { app, BrowserWindow, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ALLOWED_PERMISSIONS = new Set(["clipboard-sanitized-write", "notifications", "fullscreen"]);
const PAGE = path.join(__dirname, "dist", "index.html");
const PAGE_URL = pathToFileURL(PAGE).href;

/** Only the packaged page itself (any #route of it); every other address is refused. */
const isOwnPage = (address) => {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  url.hash = "";
  return url.href === PAGE_URL;
};
/** A web link the player chose opens in their browser, never inside the game window. */
const openOutside = (address) => {
  if (URL.canParse(address) && new URL(address).protocol === "https:") shell.openExternal(address);
};

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: "#0b0e15",
    title: "Dojo Deckbuilder",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false },
  });
  window.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  window.webContents.on("will-navigate", (event, url) => { if (!isOwnPage(url)) { event.preventDefault(); openOutside(url); } });
  window.webContents.on("will-redirect", (event, url) => { if (!isOwnPage(url)) event.preventDefault(); });
  window.loadFile(PAGE);
}

app.whenReady().then(() => {
  // Only what the game uses (copy buttons, practice reminders, full screen); camera, microphone, location and the rest
  // are refused.
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback) => callback(ALLOWED_PERMISSIONS.has(permission)));
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("web-contents-created", (_event, contents) => contents.on("will-attach-webview", (event) => event.preventDefault()));
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
