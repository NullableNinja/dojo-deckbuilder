// Equivalence digests: a save round-trip. A veteran device's records (tests/fixtures/veteran-device.mjs) collected into
// a profile bundle at a fixed time (after the save migrations the site runs at boot, which rename the old
// `auto-style:<profile>` records a bundle would refuse), sent as a transfer code, decoded and loaded onto a fresh device; the digest is
// what the bundle holds and what the new device ends up with.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { bundleFromFile, bundleToFile, collectBundle, decodeTransfer, encodeTransfer, loadBundle } from "../../app/platform/profile-bundle.ts";
import { isSynced, movesWithPlayer, saveKey } from "../../app/platform/save-manifest.ts";
import { SAVE_PREFIX, resetSaveBackends, runSaveMigrations, setSaveBackend, setSaveClock } from "../../app/platform/save-store.ts";
import { friendSetup } from "../../app/play/friend-duel.ts";
import { hotseatRecord } from "../../app/play/hotseat-save.ts";
import { veteranStorageEntries } from "../fixtures/veteran-device.mjs";
import { AT, canonicalJson, digestRunner, memoryStorage, stableHash } from "./harness.mjs";

const CAREER_KEY = `${SAVE_PREFIX}paper-fu-career-v1`;
// Records derived from the career record (its backup, its write fingerprints and this device's random ledger source).
const SOURCE_KEY = `${SAVE_PREFIX}paper-fu-career-v1-source`;
const CAREER_SHADOWS = new Set([`${SAVE_PREFIX}paper-fu-career-v1-backup`, `${SAVE_PREFIX}save-prints`, SOURCE_KEY]);
const THIS_DEVICE = "device:this";

/**
 * A fresh device's career store starts its own profile (a random id, the wall clock) before the loaded career merges
 * into it (app/career/career.ts careerStore.importState), and books its wallet ledger to a random device source (the
 * `ledgerSource` and its `ledger` entry); so the landed career is digested without that identity, this device under
 * one fixed name. Only this device's own source is renamed (the record's `ledgerSource` from builds that stored it, else
 * the -source record the store keeps; the store caches it per process, so a later case may find neither, and then it is
 * the one ledger source the loaded save did not bring), so a ledger entry from another device keeps its key and is
 * digested on its own.
 */
function careerContent(record, deviceRecord, broughtSources) {
  const { profileId, createdAt, rngSeed, ...content } = JSON.parse(record).data;
  const own = content.ledgerSource ?? deviceRecord ?? Object.keys(content.ledger ?? {}).find((source) => !broughtSources.has(source));
  const thisDevice = (source) => (source === own ? THIS_DEVICE : source);
  if (content.ledgerSource) content.ledgerSource = thisDevice(content.ledgerSource);
  if (content.ledger) content.ledger = Object.fromEntries(Object.entries(content.ledger).map(([source, entry]) => [thisDevice(source), entry]));
  return content;
}

/** The wallet ledger sources the loaded save's career carries (every device that booked to it before). */
const broughtSources = (bundle) => new Set(Object.keys(JSON.parse(bundle.keys["paper-fu-career-v1"] ?? "null")?.data?.ledger ?? {}));

async function roundTrip({ light }) {
  const source = memoryStorage(veteranStorageEntries());
  const target = memoryStorage();
  setSaveBackend("local", () => target);
  setSaveClock(() => new Date(AT));
  try {
    runSaveMigrations(source);
    const bundle = collectBundle(source, { light }, new Date(AT));
    const decoded = await decodeTransfer(await encodeTransfer(bundle));
    await loadBundle(decoded, target);
    const landed = Object.fromEntries([...target.data.entries()].filter(([key]) => !CAREER_SHADOWS.has(key)).map(([key, value]) => [key, key === CAREER_KEY ? careerContent(value, target.getItem(SOURCE_KEY), broughtSources(decoded)) : value]).sort(([a], [b]) => a.localeCompare(b)));
    return {
      records: Object.keys(bundle.keys).length,
      bundleHash: stableHash(bundle),
      transferIsLossless: canonicalJson(decoded) === canonicalJson(bundle),
      landedKeys: Object.keys(landed),
      landedHash: stableHash(landed),
    };
  } finally {
    resetSaveBackends();
    setSaveClock(() => new Date());
  }
}

digestRunner("save-round-trip", "a veteran device's save collected, sent as a transfer code and loaded on a fresh device", {
  full: () => roundTrip({ light: false }),
  light: () => roundTrip({ light: true }),
});

test("a full save file carries the pass-and-play match while light imports preserve the local slot", async () => {
  const hotseat = "paper-fu-hotseat-v1";
  const marker = "paper-fu-hotseat-on-mat-v1";
  const ordinary = "ddb-engine-duel";
  const meta = { id: "friendly-save", kind: "hotseat", names: ["Morgan", "Jules"], orders: ["ask", "ask"] };
  const session = new EngineSession(friendSetup({
    seed: 7, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"], rulesVersion: "v2.3-r5",
    id: meta.id, kind: meta.kind, edition: "second-printing",
  }));
  const seat = session.waitingOn();
  if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
  else session.act(session.game.defaultAction(session.legalFor(seat)));
  const match = { meta, saved: session.save(), viewSeat: seat };
  assert.ok(match.saved.decisions.length);

  const source = memoryStorage({ [saveKey(ordinary)]: "ordinary match", [saveKey(marker)]: meta.id });
  assert.ok(hotseatRecord.write(match, source));
  assert.equal(isSynced(hotseat), false);
  assert.equal(movesWithPlayer(hotseat), true);
  const full = collectBundle(source, {}, new Date(AT));
  const light = collectBundle(source, { light: true }, new Date(AT));
  assert.deepEqual(full.keys, { [ordinary]: "ordinary match", [hotseat]: hotseatRecord.raw(source) });
  assert.deepEqual(light.keys, {});

  const target = memoryStorage();
  await loadBundle(bundleFromFile(bundleToFile(full)), target);
  const restored = hotseatRecord.read(target);
  assert.deepEqual(restored, match);
  assert.deepEqual(EngineSession.restore(restored.saved)?.save(), match.saved);
  assert.equal(target.getItem(saveKey(ordinary)), "ordinary match");
  assert.equal(target.getItem(saveKey(marker)), null);
  await loadBundle(light, target);
  assert.deepEqual(hotseatRecord.read(target), match);
});
