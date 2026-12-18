// The installable app's generated images (scripts/build/make-splash.mjs, scripts/build/make-store-screenshots.mjs): every
// iOS launch screen index.html names exists at the pixel size its media query asks for, in light and dark, and every
// screenshot the web manifest lists exists. A rerun that drops or renames a file fails here, not on a phone.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url));
/** A PNG's width and height, from its IHDR chunk. */
const pngSize = (bytes) => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

test("every iOS launch screen in index.html exists at its device's pixel size, in both themes", () => {
  const html = read("index.html").toString();
  const links = [...html.matchAll(/<link rel="apple-touch-startup-image" href="%BASE_URL%([^"]+)" media="\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: portrait\) and \(prefers-color-scheme: (light|dark)\)" \/>/g)];
  assert.ok(links.length >= 2, "launch screens are listed");
  for (const [, file, width, height, ratio, theme] of links) {
    assert.ok(existsSync(new URL(`../../public/${file}`, import.meta.url)), `public/${file} exists`);
    assert.deepEqual(pngSize(read(`public/${file}`)), [Number(width) * Number(ratio), Number(height) * Number(ratio)], file);
    assert.ok(file.endsWith(`-${theme}.png`), `${file} is the ${theme} screen`);
  }
  const themes = (wanted) => links.filter((link) => link[5] === wanted).length;
  assert.equal(themes("light"), themes("dark"), "every device has a light and a dark screen");
});

test("every screenshot the web manifest lists exists, as a narrow (phone) shot in light and dark", () => {
  const manifest = JSON.parse(read("public/manifest.webmanifest").toString());
  assert.ok(manifest.screenshots?.length >= 2);
  for (const shot of manifest.screenshots) {
    assert.ok(existsSync(new URL(`../../public/${shot.src}`, import.meta.url)), `public/${shot.src} exists`);
    assert.match(shot.sizes, /^\d+x\d+$/);
    assert.equal(shot.form_factor, "narrow");
    assert.ok(shot.label.length > 0);
  }
  assert.ok(manifest.screenshots.some((shot) => /light/.test(shot.src)) && manifest.screenshots.some((shot) => /dark/.test(shot.src)));
});
