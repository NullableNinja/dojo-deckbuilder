// Matches between friends: invites and postcards survive the trip, standing orders only answer an absent
// friend's defense windows, and a whole postcard duel can be played by two devices trading links.
import test from "node:test";
import assert from "node:assert/strict";
import definition from "../../app/data/game-definition.json" with { type: "json" };
import { EngineSession } from "../../app/mat/engine-session.ts";
import { decodeInvite, decodePostcard, encodeInvite, encodePostcard, friendSetup, seatToMove, standingAnswer } from "../../app/play/friend-duel.ts";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

const best = difficultyPolicy("certified");

test("an invite round-trips", async () => {
  const invite = { id: "abc", seed: 42, host: "DDB-CHR-CORE-001", hostName: "Agent", hostOrders: "auto", rulesVersion: definition.rulesRevision, edition: "second-printing" };
  assert.deepEqual(await decodeInvite(await encodeInvite(invite)), invite);
  assert.equal(await decodeInvite("PFP1.z.AAAA"), null);
});

test("previously issued Second Printing invites still open", async () => {
  const invite = { id: "old", seed: 42, host: "DDB-CHR-CORE-001", hostName: "Agent", hostOrders: "auto", rulesVersion: "v2.3 — Official Rules", edition: "second-printing" };
  assert.deepEqual(await decodeInvite(await encodeInvite(invite)), invite);
  assert.equal(await decodeInvite(await encodeInvite({ ...invite, rulesVersion: "unrecognized display text" })), null);
});

test("standing orders answer only the absent seat's defense windows, and only when set to auto", () => {
  const defense = { kind: "defense", playerId: 1, options: [{ id: "pass" }] };
  assert.equal(standingAnswer(defense, 1, ["ask", "auto"], () => "pass"), "pass");
  assert.equal(standingAnswer(defense, 1, ["auto", "ask"], () => "pass"), null);
  assert.equal(standingAnswer({ ...defense, kind: "discard" }, 1, ["auto", "auto"], () => "pass"), null);
  assert.equal(standingAnswer({ ...defense, playerId: 0 }, 1, ["auto", "auto"], () => "pass"), null);
});

test("two devices can play a whole postcard duel by trading links", async () => {
  const meta = { kind: "postcard", id: "duel1", names: ["Host", "Guest"], orders: ["auto", "auto"] };
  let saved = { format: 1, setup: friendSetup({ seed: 7, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], rulesVersion: "v", id: "duel1", kind: "postcard", edition: "second-printing" }), decisions: [] };
  let postcards = 0;
  for (let leg = 0; leg < 400; leg += 1) {
    const session = EngineSession.restore(saved);
    const device = seatToMove(session.game) ?? 0;
    // This device plays its seat until the other seat must decide something standing orders cannot answer.
    for (let guard = 0; guard < 400 && !session.over; guard += 1) {
      session.game.advanceAutomaticEvents();
      const seat = seatToMove(session.game);
      if (seat === null) { session.game.advanceAutomaticEvents(); continue; }
      const pending = session.game.pendingChoice;
      if (seat !== device) {
        const auto = pending ? standingAnswer(pending, seat, meta.orders, (open) => best.chooseChoice(session.game, open).optionId) : null;
        if (!auto) break;
        session.choose(auto);
        continue;
      }
      if (pending) session.choose(session.game.defaultChoice().optionId);
      else session.act(session.game.defaultAction(session.legalFor(device)));
    }
    const code = await encodePostcard({ saved: session.save(), meta, to: 1 - device });
    postcards += 1;
    const card = await decodePostcard(code);
    assert.deepEqual(card.meta, meta);
    saved = card.saved;
    if (session.over) {
      assert.equal(EngineSession.restore(saved).game.winner, session.game.winner);
      break;
    }
  }
  assert.ok(EngineSession.restore(saved).over, "the duel finished");
  assert.ok(postcards >= 2 && postcards < 120, `took ${postcards} postcards`);
});
