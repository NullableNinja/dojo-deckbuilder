// What the Card Forge keeps, and what it lets go: a waiting draft survives a reload, waiting Forge Five cards survive a
// star tap and an Undo, the postcard follows the stored picture, a removed card's picture and record go even when the
// Undo window is cut short, a broken link opens nothing, and a clipped name never splits a character.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blankDesign, cleanDesign, decodeDesign } from "../../app/forge/card-forge.ts";
import { decodeShared, shortCode } from "../../app/forge/forge-code.ts";
import { activeFive, emptyBinder, pictureRef, postcardKey, removeDesign, restoreDesign, saveDesign, swapFive, toggleFive } from "../../app/forge/forge-binder.ts";
import { draftRecord, draftToOffer, draftWorthKeeping, openingDesk, readDraftFrom, writeDraftTo, writeVisitDesk } from "../../app/forge/forge-draft.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";

const NOW = "2026-12-12T10:00:00.000Z";
const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const memory = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }; };
const binderWith = (names, random = seeded()) => names.reduce((binder, name) => saveDesign(binder, cleanDesign({ ...blankDesign(), name }), { now: NOW, random }).binder, emptyBinder());
const b64 = (text) => Buffer.from(text).toString("base64url");

test("a draft waiting on the Forge home is still offered after a reload, and never cleared by the untouched blank desk", () => {
  const local = memory(), session = memory(), binder = emptyBinder();
  const edited = cleanDesign({ ...blankDesign(), name: "My Half-Made Card", power: 4 });
  writeDraftTo(local, draftRecord({ design: edited, original: blankDesign(), openUid: null, fromShare: false }, NOW));
  /** One mount of the Forge page, then its draft write (the 500 ms timer or pagehide), as the page does it. */
  const visit = () => {
    const opening = openingDesk(undefined, session, decodeShared);
    const pending = draftToOffer(opening.fromVisit, local, binder);
    const record = draftRecord(opening.desk, NOW);
    writeVisitDesk(session, record, Boolean(pending), binder);
    if (!pending && !draftWorthKeeping(record, binder)) local.removeItem(saveKey("paper-fu-forge-draft-v2"));
    return pending;
  };
  assert.equal(visit()?.desk.design.name, "My Half-Made Card", "first visit offers the draft");
  assert.equal(visit()?.desk.design.name, "My Half-Made Card", "after a reload it is still offered");
  assert.ok(readDraftFrom(local), "and still kept on this device");
});

test("a Forge Five card waiting beyond the open slots is unstarred to a tap: it asks to swap in, and the swap works", () => {
  let binder = binderWith(["A", "B", "C"]);
  const [a, b, c] = binder.designs.map((entry) => entry.uid);
  for (const uid of [a, b, c]) binder = toggleFive(binder, uid, 3).binder;
  const waiting = binder.five[2];
  assert.equal(activeFive(binder, 1).includes(waiting), false, "it shows unstarred with one slot open");
  const tap = toggleFive(binder, waiting, 1);
  assert.equal(tap.result, "full", "tapping its star offers the swap sheet, not a removal");
  assert.deepEqual(tap.binder.five, binder.five, "and changes nothing yet");
  const swapped = swapFive(binder, binder.five[0], waiting);
  assert.deepEqual(activeFive(swapped, 1), [waiting], "the swap puts it in play");
  assert.equal(swapped.five.length, 3, "and keeps the card it replaced waiting");
  assert.ok(c);
});

test("undoing a removal keeps every Forge Five card waiting beyond the open slots", () => {
  let binder = binderWith(["A", "B", "C", "D"]);
  for (const entry of binder.designs.slice(0, 3)) binder = toggleFive(binder, entry.uid, 3).binder;
  const unstarred = binder.designs[3].uid;
  const { binder: removed, removal } = removeDesign(binder, unstarred);
  assert.deepEqual(restoreDesign(removed, removal, 1).five, binder.five);
});

test("the postcard is drawn again once the stored picture loads, and again when it is replaced", () => {
  const entry = { serial: 3, design: { ...blankDesign(), picture: pictureRef("ABCD1234") } };
  const url = "https://example.test/#forge/c/xyz";
  const loading = postcardKey(entry, url, {});
  const loaded = postcardKey(entry, url, { ABCD1234: "data:image/jpeg;base64,AAAA" });
  const replaced = postcardKey(entry, url, { ABCD1234: "data:image/jpeg;base64,BBBB" });
  assert.notEqual(loading, loaded);
  assert.notEqual(loaded, replaced);
});

test("a removed card's stored picture and record go when its Undo window ends, even if another removal or leaving cuts it short", async () => {
  const actions = readFileSync(new URL("../../app/forge/forge-binder-actions.ts", import.meta.url), "utf8");
  assert.match(actions, /discardLater\(removed,/, "My cards' actions hand each removal to discardLater");
  const { discardLater } = await import("../../app/forge/forge-removals.ts");
  const timers = [];
  const discarded = [];
  let binder = binderWith(["A", "B", "C"]);
  const [a, b, c] = binder.designs.map((entry) => entry.uid);
  const removals = [a, b, c].map((uid) => { const result = removeDesign(binder, uid); binder = result.binder; return result.removal; });
  binder = restoreDesign(binder, removals[2], 1); // C is undone
  for (const removal of removals) discardLater(removal, { wait: 6000, binderNow: () => binder, discard: (entry) => discarded.push(entry.uid), setTimer: (run) => timers.push(run) });
  timers.forEach((run) => run());
  assert.deepEqual(discarded, [a, b], "each removal finishes on its own; the one undone keeps its picture");
});

test("a share code that is not a card opens nothing, and a bad link never reopens an earlier shared card", () => {
  for (const json of ["null", "5", "[]", "\"text\""]) {
    assert.equal(decodeDesign("f2." + b64(json)), null, json);
    assert.equal(decodeShared("f1." + b64(json)), null, json);
  }
  const session = memory();
  const earlier = cleanDesign({ ...blankDesign(), name: "Someone Else's Card" });
  writeDraftTo(session, draftRecord({ design: earlier, original: earlier, openUid: null, fromShare: true, origin: "share" }, NOW), "paper-fu-forge-desk-v2");
  const opening = openingDesk("f2.broken!!", session, decodeShared);
  assert.equal(opening.desk.design.name, "Someone Else's Card", "this visit's desk stays on the desk");
  assert.equal(opening.shared, null, "but it is not the link's card");
});

test("a clipped name never ends in half a character, so it survives a short link unchanged", () => {
  const clean = cleanDesign({ ...blankDesign(), name: "A".repeat(39) + "\u{1F600}" });
  assert.equal(clean.name, "A".repeat(39));
  assert.equal(cleanDesign({ ...blankDesign(), name: "A".repeat(38) + "\u{1F600}" }).name, "A".repeat(38) + "\u{1F600}", "a whole emoji that fits stays");
  const back = decodeShared(shortCode(clean, "https://example.test/#forge/").code);
  assert.equal(back.name, clean.name);
});

test("a card removed, put back and removed again keeps its picture until its newest Undo window ends", async () => {
  const { discardLater } = await import("../../app/forge/forge-removals.ts");
  const timers = [];
  const discarded = [];
  const binder = binderWith(["A"]);
  const first = removeDesign(binder, binder.designs[0].uid);
  const second = removeDesign(restoreDesign(first.binder, first.removal, 1), binder.designs[0].uid);
  const deps = { wait: 6000, binderNow: () => second.binder, discard: (entry) => discarded.push(entry.uid), setTimer: (run) => timers.push(run) };
  discardLater(first.removal, deps);
  discardLater(second.removal, deps);
  timers[0]();
  assert.deepEqual(discarded, [], "the first window's end leaves the second Undo whole");
  timers[1]();
  assert.deepEqual(discarded, [binder.designs[0].uid]);
});
