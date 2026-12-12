// The avatar picker (Settings › You › Avatar; app/platform/avatar-catalog.ts). Dec 12: on a phone every tile drew an empty
// square, because a phone rule capped the picture at 54px while the shared rule pads it 52px for the label band.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const catalog = read("app/platform/avatar-catalog.ts");
const imports = new Map([...catalog.matchAll(/^import (\w+) from "\.\.\/(assets\/[^"]+)";$/gm)].map((match) => [match[1], match[2]]));
const images = new Map([...catalog.slice(catalog.indexOf("AVATAR_IMAGES")).matchAll(/^\s+"?([\w-]+)"?: (\w+Url),$/gm)].map((match) => [match[1], match[2]]));
const options = [...catalog.slice(catalog.indexOf("AVATAR_OPTIONS")).matchAll(/^\s+\["([\w-]+)", "([^"]+)"/gm)].map((match) => ({ id: match[1], label: match[2] }));

test("every avatar option resolves to a real, non-empty image file", () => {
  assert.ok(options.length >= 20, `${options.length} options read`);
  for (const option of options) {
    const binding = images.get(option.id);
    assert.ok(binding, `${option.label} has a picture`);
    const path = imports.get(binding);
    assert.ok(path, `${option.label}'s picture is imported`);
    const file = new URL(`../../app/${path}`, import.meta.url);
    assert.ok(existsSync(file), `${option.label}: app/${path} exists`);
    assert.ok(statSync(file).size > 1024, `${option.label}: app/${path} is a real image`);
    assert.equal(readFileSync(file).subarray(8, 12).toString("latin1"), "WEBP", `${option.label}: app/${path} is a WebP`);
  }
});

test("every key the save accepts is an option, and every option is a key", () => {
  const keys = read("app/platform/user-preferences.ts").match(/export type AvatarKey = ([^;]+);/)[1].match(/"([\w-]+)"/g).map((key) => key.slice(1, -1)).sort();
  assert.deepEqual(options.map((option) => option.id).sort(), keys);
  assert.deepEqual([...images.keys()].sort(), keys);
});

test("no rule caps the picker's picture below room for the fighter", () => {
  for (const file of ["app/ui/globals.css", "app/shell/mobile-pages.css"]) {
    assert.doesNotMatch(read(file), /\.settings-avatar-choice img \{[^}]*max-(width|height): \d+px/, `${file}: no max size on the picture`);
  }
  const phone = read("app/shell/mobile-pages.css").match(/\.settings-avatar-choice \{ min-height: (\d+)px; \}/);
  assert.ok(phone && Number(phone[1]) >= 52 + 80, "a phone tile leaves at least 80px for the fighter above the 52px label band");
});
