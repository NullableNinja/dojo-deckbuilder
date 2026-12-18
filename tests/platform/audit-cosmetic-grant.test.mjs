// Internal Audit cosmetic grants (the lead's decision on SR-22, docs/decisions/security-internal-audit.md): when a
// guard catches an edit and its notice fires, the title or stamp that notice names is granted, once ever. Looks only:
// no gameplay value, never on honest play, and driven by the notice data (content/audit-notices.json), never by a rule
// or item id in code. The catalog (content/cosmetics.json) is the one place an item's name lives.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import notices from "../../content/audit-notices.json" with { type: "json" };
import catalog from "../../content/cosmetics.json" with { type: "json" };
import { AUDIT_RULES } from "../../app/platform/internal-audit.ts";
import { auditCosmetic, fileAuditNotice } from "../../app/platform/audit-notice.ts";
import { grantedCosmetics } from "../../app/collection/granted-cosmetics.ts";
import { isUnlocked, listedFor } from "../../app/collection/cosmetics.ts";

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
function memoryStore() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const CATALOG_ITEMS = [...catalog.titles, ...(catalog.stamps ?? [])];
const NO_KATA = { solved: 0, clean: 0 };
const NO_JOBS = { ledger: 0 };
const NO_SERIES = { complete: new Set(), printings: new Set() };

test("every cosmetic a notice names is a catalog item granted by the Internal Audit, the same for every variant of its rule", () => {
  for (const rule of AUDIT_RULES) {
    const named = new Set(notices.notices.filter((notice) => notice.id === rule).map((notice) => notice.cosmetic?.id ?? null));
    assert.equal(named.size, 1, `${rule}: one cosmetic (or none) across its variants`);
  }
  for (const notice of notices.notices.filter((entry) => entry.cosmetic)) {
    const item = CATALOG_ITEMS.find((entry) => entry.id === notice.cosmetic.id);
    assert.ok(item, `${notice.cosmetic.id} is in content/cosmetics.json`);
    assert.equal(item.grant, "internal-audit", `${item.id} is granted only by the Internal Audit`);
    assert.equal(notice.cosmetic.label, undefined, "the name lives once, in the catalog");
  }
});

test("a caught edit grants the cosmetic its notice names, once ever, whichever variant shows", () => {
  const store = memoryStore();
  const rule = AUDIT_RULES.find((entry) => auditCosmetic(entry));
  const id = auditCosmetic(rule);
  assert.ok(id, "at least one wired rule names a cosmetic");
  const first = fileAuditNotice(rule, 0, store);
  assert.deepEqual([...grantedCosmetics(store)], [id]);
  assert.match(first.message, /Wardrobe|ID card/, "the first notice says where the new item is");
  const again = fileAuditNotice(rule, 1, store);
  assert.deepEqual([...grantedCosmetics(store)], [id], "granted once");
  assert.doesNotMatch(again.message, /Wardrobe|ID card/, "and announced once");
});

test("a rule whose notice names nothing grants nothing", () => {
  const store = memoryStore();
  const plain = AUDIT_RULES.find((entry) => !auditCosmetic(entry));
  assert.ok(plain);
  fileAuditNotice(plain, 0, store);
  assert.deepEqual([...grantedCosmetics(store)], []);
});

test("an audit title is held only once granted, and listed only for a player who holds it", () => {
  const store = memoryStore();
  const titles = catalog.titles.filter((item) => item.grant === "internal-audit");
  assert.ok(titles.length > 0);
  for (const item of titles) {
    assert.equal(isUnlocked(item, 30, NO_KATA, NO_JOBS, NO_SERIES, grantedCosmetics(store)), false, `${item.id} is not earned by level, Kata or series`);
    assert.equal(listedFor(item, 30, grantedCosmetics(store)), false, `${item.id} is not offered as a locked item`);
  }
  const rule = AUDIT_RULES.find((entry) => titles.some((item) => item.id === auditCosmetic(entry)));
  fileAuditNotice(rule, 0, store);
  const granted = titles.find((item) => item.id === auditCosmetic(rule));
  assert.equal(isUnlocked(granted, 1, NO_KATA, NO_JOBS, NO_SERIES, grantedCosmetics(store)), true);
  assert.equal(listedFor(granted, 1, grantedCosmetics(store)), true);
});

test("honest play never grants: only the audit bus files a notice, and the grant is a look with no gameplay hook", () => {
  const bus = read("app/platform/internal-audit.ts");
  assert.match(bus, /fileAuditNotice\(rule\)/, "the bus files the notice it shows");
  for (const file of ["engine/economy/payroll.mjs", "app/career/career.ts", "app/result/match-filing.ts"]) assert.doesNotMatch(read(file), /grantCosmetic|granted-cosmetics/, `${file} never grants`);
  const granter = read("app/collection/granted-cosmetics.ts");
  assert.doesNotMatch(granter, /^import .*(career|economy|wallet|payroll|engine)/m, "a grant imports nothing from the career or the economy");
  assert.doesNotMatch(read("app/platform/audit-notice.ts"), /"(title|stamp):audit-/, "no item id in code");
});

// ---- The lead's review of #166: a rule that grants must stay silent on honest play ------------------

test("clock rollback: only this device's own clock, at least two calendar days back, is reported", async () => {
  const { clockRolledBack } = await import("../../app/today/local-day.ts");
  const at = (text) => new Date(text);
  assert.equal(clockRolledBack(at("2026-12-18T09:00:00"), null), false, "a device with no day of its own yet");
  assert.equal(clockRolledBack(at("2026-12-18T01:00:00"), "2026-12-18"), false, "a few minutes or hours of drift");
  assert.equal(clockRolledBack(at("2026-12-17T22:00:00"), "2026-12-18"), false, "travel west across midnight: one day back");
  assert.equal(clockRolledBack(at("2026-12-16T12:00:00"), "2026-12-18"), true, "two whole days back");
  assert.equal(clockRolledBack(at("2026-11-01T12:00:00"), "2026-12-18"), true);
  const source = read("app/today/local-day.ts");
  assert.match(source, /clockRolledBack\(now, ownDay\(\)\)\) reportAudit\("audit-clock-rollback"\)/, "the report reads this device's own day, never the career's merged latest day");
  const { isExported, isSynced, movesWithPlayer } = await import("../../app/platform/save-manifest.ts");
  const own = "paper-fu-own-latest-day-v1";
  assert.deepEqual([isExported(own), isSynced(own), movesWithPlayer(own)], [false, false, false], "a loaded save or a sync never brings another device's day");
});

test("granted cosmetics merge by union across devices: one device's grant never overwrites another's", async () => {
  const { mergeSaves } = await import("../../app/platform/cloud-sync.ts");
  const name = "paper-fu-granted-cosmetics-v1"; // the cloud save names records without the storage prefix
  const save = (ids, at) => ({ format: "paper-fu-profile", version: 1, savedAt: at, keys: { [name]: JSON.stringify(ids) }, stamps: { [name]: at } });
  const phone = save(["title:a"], "2026-12-18T09:00:00Z");
  const laptop = save(["title:b"], "2026-12-18T10:00:00Z");
  assert.deepEqual(JSON.parse(mergeSaves(phone, laptop).keys[name]), ["title:a", "title:b"]);
  assert.deepEqual(JSON.parse(mergeSaves(laptop, phone).keys[name]), ["title:a", "title:b"]);
});

test("a grant whose write fails is not announced as granted", () => {
  const blocked = { getItem: () => null, setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined };
  const rule = AUDIT_RULES.find((entry) => auditCosmetic(entry));
  const toast = fileAuditNotice(rule, 0, blocked);
  assert.doesNotMatch(toast.message, /Wardrobe/, "storage that refuses the write gets the plain notice, every visit");
});

/**
 * The lead's rule: a rule may grant a cosmetic only if a test proves it stays silent on its known honest-play edge
 * cases. Each granting rule names that proof here (file and test); a rule without one keeps its notice and grants nothing.
 */
const HONEST_EDGES = {
  "audit-clock-rollback": ["tests/platform/audit-cosmetic-grant.test.mjs", "clock rollback: only this device's own clock"],
  "audit-contract-calendar": ["tests/platform/internal-audit.test.mjs", "the Job Board reports only a day it never dealt"],
  "audit-seed-rebind": ["tests/platform/internal-audit.test.mjs", "a refused launch reports its rule; another day's match does not"],
};

test("only a rule proven silent on honest play grants a cosmetic, and each proof exists", () => {
  const granting = AUDIT_RULES.filter((rule) => auditCosmetic(rule)).sort();
  assert.deepEqual(granting, Object.keys(HONEST_EDGES).sort(), "a granting rule without a proof (or a proof for a rule that no longer grants)");
  for (const [rule, [file, title]] of Object.entries(HONEST_EDGES)) assert.ok(read(file).includes(title), `${rule}: "${title}" is in ${file}`);
  assert.equal((catalog.stamps ?? []).length, 0, "no stamp is granted until its rule is wired and proven (SR-23)");
});
