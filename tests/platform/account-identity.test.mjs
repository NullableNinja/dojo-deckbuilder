// What the sign-in service says about the player beyond the id (app/platform/account-identity.ts): the sign-in photo (only
// https on Google's or Discord's image hosts) and entitlements (only from app_metadata, which only SQL can write; only
// names this build knows). The Founder's frame and title are paid by an entitlement, never by a name or id in code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ENTITLEMENT_FIELD, entitlements, entitlementsFromUser, hasEntitlement, photoFromUser, safePhotoUrl } from "../../app/platform/account-identity.ts";
import { COSMETICS, isUnlocked, listedFor, worn } from "../../app/collection/cosmetics.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("a sign-in photo is kept only when it is https on a known image host", () => {
  assert.equal(safePhotoUrl("https://lh3.googleusercontent.com/a/abc=s96-c"), "https://lh3.googleusercontent.com/a/abc=s96-c");
  assert.equal(safePhotoUrl("https://cdn.discordapp.com/avatars/1/2.png"), "https://cdn.discordapp.com/avatars/1/2.png");
  for (const bad of ["http://lh3.googleusercontent.com/a/x", "https://evil.example/x.png", "javascript:alert(1)", "data:image/png;base64,AA", "https://user:pw@cdn.discordapp.com/x", "https://cdn.discordapp.com:8443/x", "https://googleusercontent.com.evil.example/x", `https://cdn.discordapp.com/${"a".repeat(600)}`, 42, null]) {
    assert.equal(safePhotoUrl(bad), null, String(bad).slice(0, 60));
  }
  assert.equal(photoFromUser({ user_metadata: { picture: "https://lh3.googleusercontent.com/a/p" } }), "https://lh3.googleusercontent.com/a/p", "Google: picture");
  assert.equal(photoFromUser({ user_metadata: { avatar_url: "https://cdn.discordapp.com/avatars/1/a.png" } }), "https://cdn.discordapp.com/avatars/1/a.png", "Discord: avatar_url");
  assert.equal(photoFromUser({ user_metadata: { avatar_url: "https://evil.example/x.png" } }), null);
  assert.equal(photoFromUser(undefined), null);
});

test("entitlements come only from app_metadata, and only names this build knows", () => {
  assert.deepEqual(entitlementsFromUser({ app_metadata: { [ENTITLEMENT_FIELD]: ["founder", "god-mode"] } }), ["founder"]);
  assert.deepEqual(entitlementsFromUser({ app_metadata: { [ENTITLEMENT_FIELD]: "founder" } }), [], "a string is not a list");
  assert.deepEqual(entitlementsFromUser({ app_metadata: {}, user_metadata: { [ENTITLEMENT_FIELD]: ["founder"] } }), [], "user_metadata is the player's own: never read for this");
  assert.deepEqual(entitlementsFromUser(undefined), []);
});

test("the Founder's frame and title: listed and worn only by an account that holds the entitlement", () => {
  const frame = COSMETICS.matFrame.find((item) => item.id === "mat-frame:founder");
  const title = COSMETICS.title.find((item) => item.id === "title:founder");
  assert.equal(frame.entitlement, "founder");
  assert.equal(title.entitlement, "founder");
  assert.equal(frame.level, undefined, "no level pays it");
  const choice = { cardBack: "card-back:department-issue", matFrame: "mat-frame:founder", boardToken: "board-token:paper-crane", title: "title:founder" };
  entitlements.set([]);
  assert.equal(hasEntitlement("founder"), false);
  assert.equal(isUnlocked(frame, 999), false, "no Clearance Level opens it");
  assert.equal(listedFor(frame, 999), false, "nobody else even sees it listed");
  assert.deepEqual(worn(choice, 999, { solved: 0, clean: 0 }).matFrame, "mat-frame:none", "a copied save falls back");
  entitlements.set(["founder"]);
  assert.equal(isUnlocked(frame, 1), true);
  assert.equal(listedFor(title, 1), true);
  assert.deepEqual([worn(choice, 1, { solved: 0, clean: 0 }).matFrame, worn(choice, 1, { solved: 0, clean: 0 }).title], ["mat-frame:founder", "title:founder"]);
  entitlements.set([]);
  assert.equal(listedFor(COSMETICS.title[0], 1), true, "ordinary items are always listed");
});

test("no name, id or e-mail grants anything in code; the session parser and the runtime carry the entitlement", () => {
  for (const file of ["app/platform/account-identity.ts", "app/collection/cosmetics.ts", "app/platform/cloud-supabase.ts", "app/platform/cloud-runtime.ts", "app/platform/agent-card.tsx", "app/collection/wardrobe.tsx"]) {
    assert.doesNotMatch(read(file), /nullable ?ninja|@[a-z0-9-]+\.(com|net|org)/i, `${file} names nobody`);
  }
  assert.match(read("app/platform/cloud-supabase.ts"), /photo: photoFromUser\(body\.user\), entitlements: entitlementsFromUser\(body\.user\)/);
  assert.match(read("app/platform/cloud-runtime.ts"), /if \(freshRead\) entitlements\.set\(session\.verified \? KNOWN_ENTITLEMENTS\.filter\(\(name\) => \(session\.entitlements \?\? \[\]\)\.includes\(name\)\) : \[\]\)/, "set only from the service's fresh answer, checked again");
  assert.match(read("app/platform/cloud-runtime.ts"), /entitlements\.set\(\[\]\);\n\s+setStatus\(\{ state: "signed-out"/, "signing out takes it away");
});

test("the setup is one statement keyed on the user id that merges, returns the row, and has a one-line undo", () => {
  const doc = read("docs/supabase-setup.md");
  const section = doc.slice(doc.indexOf("### 10. Founder"), doc.indexOf("## Security checklist"));
  const [grant, undo] = [...section.matchAll(/```sql\n([^`]+)```/g)].map((match) => match[1].trim());
  for (const sql of [grant, undo]) {
    assert.equal(sql.split(";").filter((part) => part.trim()).length, 1, "one statement");
    assert.equal(sql.split("\n").length, 1, "one line to paste");
    assert.match(sql, /^update auth\.users set raw_app_meta_data = jsonb_set\(/, "app_metadata only");
    assert.match(sql, / where id = '00000000-0000-0000-0000-000000000000' returning id, /, "keyed on the user id, and it shows what it changed");
    assert.doesNotMatch(sql, /email\s*=|user_metadata|raw_user_meta_data/, "never keyed on an e-mail; never user_metadata");
  }
  assert.match(grant, /jsonb_array_elements_text\(coalesce\(raw_app_meta_data -> 'paper_fu_entitlements', '\[\]'::jsonb\) \|\| '\["founder"\]'::jsonb\)/, "merged into what is there");
  assert.match(grant, /jsonb_agg\(distinct name\)/, "running it twice changes nothing");
  assert.match(undo, /coalesce\(raw_app_meta_data -> 'paper_fu_entitlements', '\[\]'::jsonb\) - 'founder'/, "the undo removes only the Founder");
});

test("the Founder is drawn in tokens on the ID card, the mat and the Wardrobe", () => {
  const card = read("app/platform/agent-card.css");
  assert.match(card, /\.agent-card-title-plate\.is-founder \{ border: 3px double var\(--pf-brass-text\)/);
  assert.match(card, /\.agent-card\.is-founder \.agent-card-face \{/);
  const css = read("app/collection/cosmetics.css");
  assert.match(css, /:root\[data-mat-frame="founder"\] \.playtest-shell--engine \.playtest-arena \{ outline: 5px double var\(--pf-brass\)/);
  assert.match(css, /\.wardrobe-frame--founder i \{/);
  assert.match(read("app/shell/companion-app.tsx"), /founderFrame=\{wornNow\.matFrame === "mat-frame:founder"\}/);
});
