// The small line under each fighter's name on the phone mat (app/mat/seat-label.ts). Bug hunt, Dec 2026: Kata Problems
// seat the player as "You", and the strip read "Sensei Ducktape · You · You".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { phoneSeatLabel } from "../../app/mat/seat-label.ts";

test("the player's line is You, then the agent's name or worn title, never You twice", () => {
  assert.equal(phoneSeatLabel({ side: "player", name: "You", title: "Sensei Ducktape" }), "You", "Kata names the seat You");
  assert.equal(phoneSeatLabel({ side: "player", name: "you", title: "Sensei Ducktape" }), "You");
  assert.equal(phoneSeatLabel({ side: "player", name: "Serif Feint", title: "Auntie Parry" }), "You · Serif Feint");
  assert.equal(phoneSeatLabel({ side: "player", name: "Auntie Parry", title: "Auntie Parry", kicker: "Dapper Sheet" }), "You · Dapper Sheet");
  assert.equal(phoneSeatLabel({ side: "player", name: "Auntie Parry", title: "Auntie Parry" }), "You");
});

test("the rank title is not on the line (it is in the player's Stats sheet, M1); the worn title stays", () => {
  assert.equal(phoneSeatLabel({ side: "player", name: "Auntie Parry", title: "Auntie Parry", kicker: "Dapper Sheet", rank: "Associate" }), "You · Dapper Sheet");
  assert.equal(phoneSeatLabel({ side: "player", name: "Serif Feint", title: "Auntie Parry", rank: "Partner" }), "You · Serif Feint");
});

test("the opponent's line is CPU for the computer, the kicker when the name is the fighter's, else the name", () => {
  assert.equal(phoneSeatLabel({ side: "ai", name: "Computer", title: "Steve" }), "CPU");
  assert.equal(phoneSeatLabel({ side: "ai", name: "Steve", title: "Steve", kicker: "Opponent" }), "Opponent");
  assert.equal(phoneSeatLabel({ side: "ai", name: "Steve", title: "Steve" }), "Opponent");
  assert.equal(phoneSeatLabel({ side: "ai", name: "Player 2", title: "Janitor Joe" }), "Player 2");
});

test("Kata still seats the player as You, which is what made the line repeat", () => {
  const kata = readFileSync(new URL("../../app/learn/kata-mat.tsx", import.meta.url), "utf8");
  assert.match(kata, /agentName="You"/);
  const mat = readFileSync(new URL("../../app/mat/phone-mat.tsx", import.meta.url), "utf8");
  assert.match(mat, /phoneSeatLabel\(/, "the phone strip reads its line from the tested rule");
});
