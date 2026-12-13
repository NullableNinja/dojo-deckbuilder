// Codes from links and pastes (#replay, #duel invites and postcards, Dojo Record codes) are untrusted: a code past the
// length limit or one that inflates past the size limit is refused before it is read, every invite and postcard field
// must fit, and a postcard never silently replaces the match kept on the mat.
import assert from "node:assert/strict";
import test from "node:test";
import { LIMITS, parseCode, pipeBytes, toBase64Url } from "../../app/career/career.ts";
import { decodeBlob } from "../../app/replay/replay-code.ts";
import { decodeInvite, decodePostcard, encodeInvite, encodePostcard, friendSetup, validInvite } from "../../app/play/friend-duel.ts";
import { keptMatchOtherThan } from "../../app/mat/saved-match.ts";
import gameDefinition from "../../app/data/game-definition.json" with { type: "json" };

const deflate = async (text) => pipeBytes(new TextEncoder().encode(text), new CompressionStream("deflate-raw"), Infinity);
const invite = { id: "k3x9a2bq", seed: 41, host: "DDB-CHR-CORE-001", hostName: "Ada", hostOrders: "ask", rulesVersion: "v2", edition: "second-printing" };
const postcardSaved = () => ({ format: 1, setup: friendSetup({ seed: 7, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], rulesVersion: "v", id: "duel1", kind: "postcard", edition: "second-printing" }), decisions: [] });
const meta = { kind: "postcard", id: "duel1", names: ["Ada", "Bo"], orders: ["ask", "auto"] };

test("a body that inflates past the limit is refused, never read whole", async () => {
  const bomb = await deflate(JSON.stringify({ pad: "0".repeat(LIMITS.inflatedBytes + 10) }));
  assert.ok(bomb.length < 100_000, "a small code");
  await assert.rejects(pipeBytes(bomb, new DecompressionStream("deflate-raw")), /limit/);
  assert.equal(await decodeBlob("PFI1", `PFI1.z.${toBase64Url(bomb)}`), null);
  const small = await deflate(JSON.stringify({ ok: true }));
  assert.deepEqual(await decodeBlob("PFI1", `PFI1.z.${toBase64Url(small)}`), { ok: true });
});

test("a code past the length limit is refused before it is decoded", async () => {
  const long = `PFI1.j.${"A".repeat(LIMITS.codeChars)}`;
  assert.equal(await decodeBlob("PFI1", long), null);
  await assert.rejects(parseCode(`PFC1.j.${"A".repeat(LIMITS.codeChars)}.00000000`), /too long/);
});

test("an invite opens only when every field fits", async () => {
  assert.equal((await decodeInvite(await encodeInvite(invite)))?.id, invite.id);
  assert.equal(validInvite({ ...invite, hostName: "A‮B" }).hostName, "AB", "names are cleaned");
  for (const broken of [{ id: "NOT-BASE36" }, { id: "x".repeat(40) }, { seed: "7" }, { seed: 1.5 }, { hostOrders: "always" }, { host: "<b>" }, { edition: "third" }, { escalate: "yes" }, { rulesVersion: 3 }]) {
    assert.equal(validInvite({ ...invite, ...broken }), null, JSON.stringify(broken));
    assert.equal(await decodeInvite(await encodeInvite({ ...invite, ...broken })), null);
  }
  assert.equal(validInvite(null), null);
});

test("a postcard opens only when its seat, kind, id, orders and event fit", async () => {
  const good = await decodePostcard(await encodePostcard({ saved: postcardSaved(), meta, to: 1 }));
  assert.equal(good?.to, 1);
  assert.deepEqual(good?.meta.orders, ["ask", "auto"]);
  const broken = [
    { meta, to: 2 }, { meta, to: "1" }, { meta: { ...meta, kind: "ranked" }, to: 1 }, { meta: { ...meta, id: "../x" }, to: 1 },
    { meta: { ...meta, orders: ["ask"] }, to: 1 }, { meta: { ...meta, orders: ["ask", "steal"] }, to: 1 }, { meta: { ...meta, kind: "hotseat" }, to: 1 },
    { meta: { ...meta, id: "duel2" }, to: 1 },
  ];
  for (const card of broken) assert.equal(await decodePostcard(await encodePostcard({ saved: postcardSaved(), ...card })), null, JSON.stringify(card));
});

test("a postcard asks before it replaces another match kept on the mat", () => {
  const kept = (event) => JSON.stringify({ format: 1, setup: { fighters: ["F1", "F2"], mode: "quick-duel", seed: 1, humanSeats: [0], rulesVersion: gameDefinition.rulesRevision, edition: "second-printing", table: { printing: "combat-v3" }, event }, decisions: [{}, {}] });
  assert.equal(keptMatchOtherThan("duel1", null), null, "nothing kept: open at once");
  assert.equal(keptMatchOtherThan("duel1", kept({ kind: "postcard", id: "duel1" })), null, "the same duel moves on");
  assert.equal(keptMatchOtherThan("duel1", kept({ kind: "daily", day: 3 }))?.label, "Daily Bout", "another match: ask first");
});
