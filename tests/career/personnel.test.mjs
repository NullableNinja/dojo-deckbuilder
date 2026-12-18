// Personnel Files: matches are filed once per fighter, and seals follow the record.
import test from "node:test";
import assert from "node:assert/strict";
import { emptyPersonnel, favouriteCards, fileMatch, sealsFor, sealTitle } from "../../app/career/personnel.ts";

const match = (id, winner, rounds = 8) => ({ id, winner, rounds, seat: 0, at: "2026-11-29T00:00:00Z", events: [{ type: "attack", attacker: 0, defender: 1, damage: 4 }, { type: "attack", attacker: 0, defender: 1, damage: 6 }, { type: "attack", attacker: 1, defender: 0, damage: 9 }],
  saved: { format: 1, setup: { mode: "quick-duel", seed: 1, fighters: ["F1", "F2"], humanSeats: [0], rulesVersion: "t" }, decisions: [{ kind: "action", action: { type: "play-attack", playerId: 0, cardId: "DDB-ATK-CORE-023#4" } }, { kind: "action", action: { type: "play-attack", playerId: 0, cardId: "DDB-STA-CORE-003#9" } }, { kind: "action", action: { type: "play-attack", playerId: 1, cardId: "DDB-ATK-CORE-001#2" } }] } });

test("a match is filed once, for the seat's fighter", () => {
  let p = fileMatch(emptyPersonnel(), match("a", 0, 5));
  p = fileMatch(p, match("a", 0, 5));
  const record = p.fighters.F1;
  assert.equal(record.matches, 1);
  assert.equal(record.wins, 1);
  assert.equal(record.damage, 10);
  assert.equal(record.biggest, 6);
  assert.equal(record.fastestWin, 5);
  assert.deepEqual(favouriteCards(record), [["DDB-ATK-CORE-023", 1]], "starters and the opponent's cards are not favourites");
  assert.equal(p.fighters.F2, undefined);
});

test("seals: bronze at 3 matches, silver at 5 wins, gold at 12 wins with a fast one", () => {
  let p = emptyPersonnel();
  for (let i = 0; i < 3; i += 1) p = fileMatch(p, match(`l${i}`, 1));
  assert.deepEqual(sealsFor(p.fighters.F1).map((seal) => seal.earned), [true, false, false]);
  assert.equal(sealTitle("Auntie Parry", sealsFor(p.fighters.F1)), "Junior Specialist, Auntie Parry");
  for (let i = 0; i < 12; i += 1) p = fileMatch(p, match(`w${i}`, 0, i === 3 ? 6 : 9));
  assert.deepEqual(sealsFor(p.fighters.F1).map((seal) => seal.earned), [true, true, true]);
});

test("the files closest to their next seal lead the Seals list; unplayed and fully sealed files are left out", async () => {
  const { closestToSeal } = await import("../../app/career/personnel.ts");
  const record = (matches, wins) => ({ matches, wins, damage: 0, biggest: 0, fastestWin: null, cards: {}, lastPlayed: "", payGrade: 0 });
  const p = { version: 2, filed: [], fighters: { A: record(1, 0), B: record(4, 2), C: record(400, 300) } };
  const order = ["A", "B", "C", "D"];
  const closest = closestToSeal(p, order);
  assert.ok(closest.every(({ id }) => id !== "D"), "a file never played has nothing in progress");
  assert.ok(closest.length >= 1);
  for (let at = 1; at < closest.length; at++) assert.ok(closest[at - 1].next.progress >= closest[at].next.progress, "nearest first");
  for (const { id, next } of closest) assert.equal(next.earned, false, id);
  assert.equal(closestToSeal(p, order, 1).length, 1, "the limit is kept");
});
