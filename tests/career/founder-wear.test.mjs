// The Founder's frame and title show on the next load with no trip to the Wardrobe (decision 328): an entitlement's
// items are put on once, the moment it first arrives with the sign-in session, and taking them off sticks. The
// frame draws on the phone mat as well as the desktop mat. Presentation only: nothing here grants an entitlement.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setSaveBackend, resetSaveBackends } from "../../app/platform/save-store.ts";
import { entitlements } from "../../app/platform/account-identity.ts";
import { equip, equipped, wearNewEntitlements, worn } from "../../app/collection/cosmetics.ts";

const KEY = "paper-fu:paper-fu-cosmetics-v1";
const NO_KATA = { solved: 0, clean: 0 };
const data = new Map();
setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); } }));
// A player who once chose a card back: every slot is in the record, the frame and title at "none".
data.set(KEY, JSON.stringify({ cardBack: "card-back:carbon-copy", matFrame: "mat-frame:none", boardToken: "board-token:paper-crane", title: "title:none" }));

test("a Founder wears the frame and title as soon as the entitlement arrives, once, and taking them off sticks", () => {
  try {
    assert.deepEqual([equipped().matFrame, equipped().title], ["mat-frame:none", "title:none"], "before the session arrives");
    entitlements.set(["founder"]);
    const now = worn(equipped(), 12, NO_KATA);
    assert.deepEqual([now.matFrame, now.title], ["mat-frame:founder", "title:founder"], "worn with no extra click");
    assert.equal(now.cardBack, "card-back:carbon-copy", "the other slots stay as chosen");
    const record = JSON.parse(data.get(KEY));
    assert.deepEqual([record.matFrame, record.title, record.wornGrants], ["mat-frame:founder", "title:founder", ["founder"]], "kept for the next load");

    assert.equal(equip("matFrame", "mat-frame:none", 12), true);
    entitlements.set([]);
    entitlements.set(["founder"]);
    assert.equal(wearNewEntitlements(["founder"]), false, "already worn once");
    assert.equal(equipped().matFrame, "mat-frame:none", "the player's own choice stays");
    assert.equal(equipped().title, "title:founder");
    assert.deepEqual(JSON.parse(data.get(KEY)).wornGrants, ["founder"], "equipping keeps the record of gifts worn");
    assert.equal("wornGrants" in equipped(), false, "the record's bookkeeping is not a slot");
  } finally { entitlements.set([]); }
});

test("without the entitlement nothing is worn, and the frame falls back if it is taken away", () => {
  assert.equal(wearNewEntitlements([]), false);
  assert.equal(worn({ ...equipped(), matFrame: "mat-frame:founder", title: "title:founder" }, 12, NO_KATA).title, "title:none");
  resetSaveBackends();
});

test("every mat frame, the Founder's included, draws on the phone mat in theme tokens", () => {
  const css = readFileSync(new URL("../../app/collection/cosmetics.css", import.meta.url), "utf8");
  assert.match(css, /:root\[data-mat-frame\]:not\(\[data-mat-frame="none"\]\) \.phone-mat \.pm-arena::after \{[^}]*border: 5px double var\(--frame-ink/);
  assert.match(css, /:root\[data-mat-frame="founder"\] \{ --frame-ink: var\(--pf-brass\); \}/);
  assert.match(css, /:root\[data-mat-frame="founder"\] \.phone-mat \.pm-arena::after \{ box-shadow: inset 0 0 0 4px var\(--pf-stage-deep\), inset 0 0 0 5px var\(--pf-brass\); \}/);
  const frames = JSON.parse(readFileSync(new URL("../../content/cosmetics.json", import.meta.url), "utf8")).matFrames.map((item) => item.id.split(":")[1]).filter((id) => id !== "none");
  for (const frame of frames) assert.match(css, new RegExp(`:root\\[data-mat-frame="${frame}"\\][^{]*\\{ --frame-ink:`), `${frame} names its ink for the phone mat`);
});

test("the setup says the items go on by themselves, and its account check reads one account by id and changes nothing", () => {
  const doc = readFileSync(new URL("../../docs/supabase-setup.md", import.meta.url), "utf8");
  const section = doc.slice(doc.indexOf("### 10. Founder"), doc.indexOf("## Security checklist"));
  assert.match(section, /puts the frame and the title on by itself/);
  assert.doesNotMatch(section, /Equip them in the Wardrobe/);
  const check = [...section.matchAll(/```sql\n([^`]+)```/g)].map((match) => match[1].trim()).find((sql) => sql.startsWith("select"));
  assert.ok(check, "a check query");
  assert.equal(check.split("\n").length, 1);
  assert.match(check, / from auth\.users where id = '00000000-0000-0000-0000-000000000000';$/, "one account, by id");
  assert.doesNotMatch(check, /update|insert|delete|grant|raw_user_meta_data/i);
});
