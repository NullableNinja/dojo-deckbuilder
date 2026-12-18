// Every fighter's sprites live in the folder named by its card (presentationSlug of the card name), beside its
// portrait: the loader (app/mat/fighter-sprites.ts) and the art counts read the folder name and need no alias.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const FIGHTERS = new URL("../../app/assets/fighters/", import.meta.url).pathname;

test("a folder with sprites also holds its fighter's portrait (no sprites-only folder under another name)", () => {
  const folders = readdirSync(FIGHTERS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const spritesOnly = folders.filter((folder) => existsSync(join(FIGHTERS, folder, "sprites")) && !existsSync(join(FIGHTERS, folder, "portrait.webp")));
  assert.deepEqual(spritesOnly, []);
});
