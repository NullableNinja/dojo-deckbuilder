// Errors shown to players (app/ui/player-message.ts): the app's own sentences pass, the browser's technical text never does.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { playerMessage } from "../../app/ui/player-message.ts";

test("the app's own sentence is shown", () => {
  assert.equal(playerMessage(new Error("That code is too long to be a Dojo Deckbuilder transfer code."), "Try again."), "That code is too long to be a Dojo Deckbuilder transfer code.");
  class CloudError extends Error {}
  assert.equal(playerMessage(new CloudError("You are signed out."), "Try again."), "You are signed out.");
});

test("technical errors and non-errors show the fallback", () => {
  let parseError; try { JSON.parse("{"); } catch (error) { parseError = error; }
  for (const error of [parseError, new TypeError("Failed to fetch"), new RangeError("Invalid array length"), new DOMException("QuotaExceededError"), "text", null, new Error("  ")]) {
    assert.equal(playerMessage(error, "Try again."), "Try again.");
  }
});

test("the screens that show a caught error go through playerMessage", async () => {
  for (const file of ["app/platform/cloud-runtime.ts", "app/platform/profile-save.tsx", "app/platform/picture-settings.tsx", "app/forge/forge-binder-actions.ts", "app/career/career-record.tsx", "app/career/badge-office-view.tsx"]) {
    const source = await readFile(new URL(`../../${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /instanceof Error \? \w+\.message/, file);
  }
});
