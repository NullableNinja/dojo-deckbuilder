// "Your cards were reprinted" (app/cards/reprinted-cards.tsx, app/cards/reprinted-cards-data.ts): a one-time note listing the
// renamed cards a player owned before the collection moved to the current cards. The names come only from the frozen
// reprints file; the note is owed once, only to a career this device migrated; it waits for the unlock reveal; the
// sheet is a labelled modal dialog; and no player-facing words name the printings.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import {
  CURRENT_KEY_PREFIX, RENAMES, REPRINTS_SEEN_RECORD, SEEN, listOffered, migratedHere, noteMayStart, noteOwed, parseReprintRecord,
  reprintedAmong, reprintedOwned,
} from "../../app/cards/reprinted-cards-data.ts";
import { SAVE_RECORDS } from "../../app/platform/save-manifest.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const json = (path) => JSON.parse(read(path));
const reprints = json("content/editions/second-printing/reprints.json");
const collectible = json("content/editions/second-printing/collectible.json");
/** Source with its comments removed, so only code and the words players see are checked. */
const code = (path) => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

test("the reprints file is well-formed: current collectible catalog IDs, each with an old and a different new name", () => {
  const keys = new Set(collectible.cards.map((card) => card.catalogId));
  assert.equal(collectible.keyPrefix, CURRENT_KEY_PREFIX);
  const entries = Object.entries(reprints.cards);
  assert.ok(entries.length > 0);
  for (const [id, entry] of entries) {
    assert.ok(!id.startsWith(CURRENT_KEY_PREFIX), `${id} is a catalog ID, without the key prefix`);
    assert.ok(keys.has(`${CURRENT_KEY_PREFIX}${id}`), `${id} is a current collectible card`);
    assert.deepEqual(Object.keys(entry).sort(), ["from", "to"], id);
    assert.ok(typeof entry.from === "string" && entry.from.trim() && typeof entry.to === "string" && entry.to.trim(), id);
    assert.notEqual(entry.from, entry.to, `${id} was renamed`);
  }
  assert.deepEqual(RENAMES, reprints.cards, "the note reads the file as it is");
});

test("reprintedAmong lists only owned renamed cards, by new name", () => {
  const renamed = Object.keys(reprints.cards);
  const unrenamed = collectible.cards.map((card) => card.catalogId.slice(CURRENT_KEY_PREFIX.length)).find((id) => !reprints.cards[id]);
  assert.ok(unrenamed, "some cards kept their names");
  const picked = renamed.slice(0, 5);
  const owned = new Set([...picked.map((id) => `${CURRENT_KEY_PREFIX}${id}`), `${CURRENT_KEY_PREFIX}${unrenamed}`, renamed[6]]);
  const list = reprintedAmong(owned);
  assert.deepEqual(list.map((entry) => entry.catalogId).sort(), [...picked].sort(), "owned current keys only: not the unrenamed card, not a bare old ID");
  for (const entry of list) assert.deepEqual({ from: entry.from, to: entry.to }, reprints.cards[entry.catalogId]);
  const names = list.map((entry) => entry.to);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })), "sorted by new name");
  assert.deepEqual(reprintedAmong(new Set()), []);
});

test("reprintedOwned reads a migrated career's collection", () => {
  const before = economy.newCareer({ profileId: "reprint", createdAt: "2026-12-01T09:00:00Z", rngSeed: 5 });
  const fresh = economy.migrateToOneCollection(before).state;
  const target = Object.keys(reprints.cards).find((id) => economy.isCollectible(`${CURRENT_KEY_PREFIX}${id}`) && !economy.ownedCards(fresh).has(`${CURRENT_KEY_PREFIX}${id}`));
  assert.ok(target, "a renamed card a new career does not own");
  const veteran = economy.migrateToOneCollection({ ...before, opened: [...before.opened, target] }).state;
  const ids = (state) => reprintedOwned(state).map((entry) => entry.catalogId);
  assert.ok(ids(veteran).includes(target), "a card owned before the move is listed under its new name");
  assert.ok(!ids(fresh).includes(target));
  for (const id of ids(veteran)) assert.ok(economy.ownedCards(veteran).has(`${CURRENT_KEY_PREFIX}${id}`));
});

test("the note is owed once, only to a career this device migrated, and the Collection keeps the list for that player", () => {
  assert.equal(parseReprintRecord(null), null);
  assert.equal(parseReprintRecord("not json"), null);
  assert.equal(parseReprintRecord('{"seen":"yes"}'), null);
  assert.deepEqual(parseReprintRecord(JSON.stringify(SEEN)), { seen: true });
  assert.equal(noteOwed(null, 12, true), true, "a migrated career with renamed cards");
  assert.equal(noteOwed(SEEN, 12, true), false, "already read");
  assert.equal(noteOwed(null, 0, true), false, "nothing renamed");
  assert.equal(noteOwed(null, 54, false), false, "a new recruit owns current cards but never knew the old names");
  assert.equal(listOffered(null, 12, true), true);
  assert.equal(listOffered(SEEN, 12, false), true, "read on another device");
  assert.equal(listOffered(null, 54, false), false, "never for a new recruit");
  assert.equal(listOffered(SEEN, 0, true), false, "only when there is something to list");
  const storage = (value) => ({ getItem: (key) => (key === "paper-fu:paper-fu-career-v1-before-one-collection" ? value : null) });
  assert.equal(migratedHere(storage('{"checksum":1,"data":{}}')), true);
  assert.equal(migratedHere(storage(null)), false);
  assert.equal(migratedHere({ getItem: () => { throw new Error("SecurityError"); } }), false);
  assert.equal(migratedHere(null), false);
});

test("the unlock reveal goes first: the note waits for a quiet, visible Home with no reveal owed", () => {
  const quiet = { onHome: true, visible: true, busy: null, revealsOwed: 0 };
  assert.equal(noteMayStart(quiet), true);
  assert.equal(noteMayStart({ ...quiet, revealsOwed: 1 }), false, "a reveal is owed");
  assert.equal(noteMayStart({ ...quiet, revealsOwed: null }), false, "the reveal record is still unread");
  assert.equal(noteMayStart({ ...quiet, busy: "reveal" }), false);
  assert.equal(noteMayStart({ ...quiet, busy: "modal" }), false);
  assert.equal(noteMayStart({ ...quiet, onHome: false }), false);
  assert.equal(noteMayStart({ ...quiet, visible: false }), false);
  const sheet = read("app/cards/reprinted-cards.tsx");
  assert.match(sheet, /useRevealsOwed\(\)/);
  assert.match(read("app/play/mode-reveal-stage.tsx"), /export function useRevealsOwed\(\): number \| null/);
  const shell = read("app/shell/companion-app.tsx");
  assert.ok(shell.indexOf("<ModeRevealMount ") < shell.indexOf("<ReprintedCardsMount "), "mounted in the shell beside the reveal");
});

test("the seen record is a listed progress record that has shipped", () => {
  const spec = SAVE_RECORDS.find((entry) => entry.name === REPRINTS_SEEN_RECORD);
  assert.ok(spec, "listed in app/platform/save-manifest.ts");
  assert.equal(spec.area, "local");
  assert.equal(spec.policy, "progress");
  assert.ok(json("tests/fixtures/shipped-save-records.json").local.includes(REPRINTS_SEEN_RECORD));
});

test("the note reads names only from the reprints file and never says which printing", () => {
  for (const path of ["app/cards/reprinted-cards.tsx", "app/cards/reprinted-cards-data.ts"]) {
    const source = read(path);
    assert.doesNotMatch(source, /data\/cards\.json/, `${path} never imports the old card data`);
    assert.doesNotMatch(source, /from "\.\/card-index/, `${path} never reads the card index`);
    assert.doesNotMatch(code(path).replace(/second-printing\/reprints\.json/g, ""), /printing/i, `${path}: no printing words players could see`);
  }
  assert.match(read("app/cards/reprinted-cards-data.ts"), /from "\.\.\/\.\.\/content\/editions\/second-printing\/reprints\.json"/);
});

test("the sheet is a labelled modal dialog with one primary Got it, and each row reads as 'Old name, now New name'", () => {
  const sheet = read("app/cards/reprinted-cards.tsx");
  assert.match(sheet, /import \{ FileSheet \} from "\.\.\/ui\/file-sheet"/);
  assert.match(sheet, /<FileSheet open=\{open\} onClose=\{onClose\} className="reprint-sheet"[^>]*title="Your cards were reprinted" doneLabel="Got it" donePrimary>/);
  assert.match(sheet, /Some of your cards have new names\. Same catalog number, same copies, stamps and foils\./);
  assert.match(sheet, /<span className="reprint-arrow" aria-hidden="true">→<\/span>\s*<span className="sr-only">, now <\/span>/);
  assert.match(sheet, /Your renamed cards \(\{reprinted\.cards\.length\}\)/);
  const fileSheet = read("app/ui/file-sheet.tsx");
  assert.match(fileSheet, /role="dialog" aria-modal=\{open \? "true" : undefined\} aria-labelledby=\{titleId\}/, "a modal dialog only while open");
  assert.match(fileSheet, /<h2 id=\{titleId\}>\{title\}<\/h2>/, "labelled by its title");
  assert.match(fileSheet, /className=\{`button \$\{donePrimary \? "primary" : "ghost"\}`\} onClick=\{onClose\}>\{doneLabel\}/);
  assert.match(fileSheet, /addEventListener\("cancel", cancel\)/, "Escape closes it through onClose (and so marks it read)");
  const css = read("app/cards/reprinted-cards.css");
  assert.match(css, /prefers-reduced-motion: no-preference[\s\S]*reprint-sheet-fade/, "the fade plays only when motion is welcome");
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb/i, "tokens only");
  assert.match(read("app/collection/collection-page.tsx"), /<ReprintedCardsLink /);
});

test("Home's shell loads the note only on a device that may owe it (the gate reads two records, no card data)", async () => {
  const { reprintNoteMayBeOwed } = await import("../../app/cards/reprinted-cards-gate.ts");
  const { CAREER_BEFORE_ONE_COLLECTION_KEY } = await import("../../app/career/career.ts");
  const store = (entries) => ({ getItem: (key) => entries[key] ?? null });
  assert.equal(reprintNoteMayBeOwed(store({})), false, "a career this device never migrated");
  assert.equal(reprintNoteMayBeOwed(store({ [CAREER_BEFORE_ONE_COLLECTION_KEY]: "{}" })), true);
  assert.equal(reprintNoteMayBeOwed(store({ [CAREER_BEFORE_ONE_COLLECTION_KEY]: "{}", "paper-fu:paper-fu-reprints-seen-v1": '{"seen":true}' })), false, "already read");
  const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.doesNotMatch(source("app/shell/companion-app.tsx"), /from "\.\.\/cards\/reprinted-cards"/, "the note's module is lazy");
  assert.doesNotMatch(source("app/cards/reprinted-cards-gate.ts"), /reprints\.json|from "\.\/career/, "the gate loads no card data");
});

test("the note is delivered once: leaving Home or the page while it is open closes it and marks it read", () => {
  const sheet = read("app/cards/reprinted-cards.tsx");
  const mount = sheet.slice(sheet.indexOf("export function ReprintedCardsMount"), sheet.indexOf("export function ReprintedCardsLink"));
  assert.match(mount, /const close = \(\) => \{ setOpen\(false\); markSeen\(\); \};/);
  assert.match(mount, /useEffect\(\(\) => \{ if \(open && !onHome\) close\(\); \}, \[open, onHome\]\);/, "it belongs to Home: another page never opens under it");
  assert.match(mount, /addEventListener\("pagehide", markSeen\)/, "a reload while it is open never brings it back");
  assert.match(mount, /onClose=\{close\}/);
});
