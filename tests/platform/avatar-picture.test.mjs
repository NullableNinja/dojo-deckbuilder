// The player's own picture (app/platform/avatar-picture.ts, app/platform/agent-avatar.tsx, app/platform/picture-settings.tsx; the owner, Dec 12):
// the sign-in photo, Gravatar (opt-in, hashed in the browser) or an upload (square, 256px, metadata dropped, capped,
// kept in the save). Pictures from other sites are https on named hosts only, drawn with no referrer, and fall back to
// the built-in avatar on error.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BUILT_IN, PICTURE_SIZE, UPLOAD_LIMIT, centreSquare, gravatarHash, gravatarUrl, isUploadedPicture, parsePicture, pictureUrl } from "../../app/platform/avatar-picture.ts";
import { PHOTO_HOSTS } from "../../app/platform/account-identity.ts";
import { CLOUD_SAVE_LIMIT } from "../../app/platform/cloud-sync.ts";
import { PICTURE_HOSTS, contentSecurityPolicy } from "../../scripts/lib/app-shell.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const HASH = "46b06dcd1ce7d8bdf29ce2677575bd21fd7b3879416d5b810dcc78b77e932b02";
const tinyWebp = `data:image/webp;base64,${"A".repeat(400)}`;

test("Gravatar: SHA-256 of the trimmed, lower-cased address, made here; a 404 for an unknown one", async () => {
  assert.equal(await gravatarHash("  Player@Example.com "), HASH);
  assert.equal(await gravatarHash("not an address"), null);
  assert.equal(await gravatarHash(""), null);
  assert.equal(gravatarUrl(HASH), `https://www.gravatar.com/avatar/${HASH}?s=${PICTURE_SIZE}&d=404&r=pg`);
});

test("the stored choice parses defensively; anything odd is the built-in avatar", () => {
  assert.deepEqual(parsePicture(undefined), BUILT_IN);
  assert.deepEqual(parsePicture({ source: "gravatar", gravatar: "nope" }), BUILT_IN);
  assert.deepEqual(parsePicture({ source: "gravatar", gravatar: HASH }), { source: "gravatar", gravatar: HASH });
  assert.deepEqual(parsePicture({ source: "sign-in", url: "https://evil.example/x" }), { source: "sign-in" }, "the sign-in photo is never stored: it comes from the session");
  assert.deepEqual(parsePicture({ source: "upload", upload: tinyWebp }), { source: "upload", upload: tinyWebp });
  for (const bad of ["data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,PGI+", "https://evil.example/x.webp", `data:image/webp;base64,${"A".repeat(UPLOAD_LIMIT)}`, "data:image/webp;base64,<script>"]) {
    assert.equal(isUploadedPicture(bad), false, bad.slice(0, 40));
    assert.deepEqual(parsePicture({ source: "upload", upload: bad }), BUILT_IN);
  }
  assert.equal(isUploadedPicture(`data:image/jpeg;base64,${"A".repeat(400)}`), true, "JPEG where a browser cannot write WebP");
});

test("what is drawn: the session's photo, Gravatar, the upload, or null for the built-in avatar", () => {
  const photo = "https://lh3.googleusercontent.com/a/me";
  assert.equal(pictureUrl({ source: "sign-in" }, photo), photo);
  assert.equal(pictureUrl({ source: "sign-in" }, null), null, "signed out: the built-in avatar");
  assert.equal(pictureUrl({ source: "gravatar", gravatar: HASH }, null), gravatarUrl(HASH));
  assert.equal(pictureUrl({ source: "upload", upload: tinyWebp }, null), tinyWebp);
  assert.equal(pictureUrl(BUILT_IN, photo), null);
});

test("an upload is cropped to the centred square (a portrait keeps more of the top) and stays well inside a save", () => {
  assert.deepEqual(centreSquare(400, 300), { x: 50, y: 0, side: 300 });
  assert.deepEqual(centreSquare(300, 500), { x: 0, y: 70, side: 300 });
  assert.deepEqual(centreSquare(256, 256), { x: 0, y: 0, side: 256 });
  assert.ok(UPLOAD_LIMIT * 10 < CLOUD_SAVE_LIMIT, "a picture is under a tenth of the cloud save's room");
  const settings = read("app/platform/picture-settings.tsx");
  assert.match(settings, /context\.drawImage\(bitmap, x, y, side, side, 0, 0, PICTURE_SIZE, PICTURE_SIZE\)/, "redrawn, so metadata never comes along");
  assert.match(settings, /\["image\/webp", "image\/jpeg"\]/);
  assert.match(settings, /if \(isUploadedPicture\(data\)\) return data;/, "the same cap the save reads with");
  assert.match(settings, /Only a one-way code \(a hash\) of the address goes to Gravatar, and only after you press the button\. The address itself is not kept, but the code is, in your cloud save: anyone who already knows your address could work out the same code and match it\. Choosing another picture deletes it\./);
  assert.match(settings, /\{signInPhoto && choice\("sign-in"/, "the sign-in photo is offered only when there is one");
});

test("pictures from other sites: https on named hosts only, allowed for images only, drawn with no referrer", () => {
  assert.deepEqual(PICTURE_HOSTS, [...PHOTO_HOSTS, "www.gravatar.com"], "the policy and the photo check name the same hosts");
  const policy = contentSecurityPolicy();
  const images = policy.split("; ").find((part) => part.startsWith("img-src"));
  assert.equal(images, `img-src 'self' data: blob: ${PICTURE_HOSTS.map((host) => `https://${host}`).join(" ")}`);
  for (const part of policy.split("; ").filter((part) => !part.startsWith("img-src"))) assert.ok(!PICTURE_HOSTS.some((host) => part.includes(host)), `${part.split(" ")[0]} names no picture host`);
  const avatar = read("app/platform/agent-avatar.tsx");
  assert.match(avatar, /referrerPolicy="no-referrer"/);
  assert.match(avatar, /onError=\{\(\) => \{ if \(src === picture\) setFailed\(picture\); \}\}/, "a failed picture falls back to the built-in avatar");
  for (const file of ["app/platform/agent-badge-button.tsx", "app/platform/agent-card.tsx", "app/shell/settings-page.tsx", "app/shell/companion-app.tsx"]) {
    assert.match(read(file), /<AgentAvatar fallback=/, `${file} draws faces through AgentAvatar`);
  }
});

test("no storage bucket is used, and the profile record no longer carries the picture", () => {
  assert.doesNotMatch(read("app/platform/user-preferences.ts"), /picture/i, "the picture has a record of its own (tests/platform/picture-security.test.mjs)");
  for (const file of ["app/platform/picture-settings.tsx", "app/platform/avatar-picture.ts", "app/platform/cloud-supabase.ts"]) assert.doesNotMatch(read(file), /storage\/v1|\.storage\.from\(/, `${file}: no Supabase Storage`);
});
