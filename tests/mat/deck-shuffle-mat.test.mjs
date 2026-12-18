// The deck shuffle on the mat (docs/deck-shuffle.md): what the riffle shows, what the live region, the fight log and
// Ringside say, and what Paper Foley plays. The engine side is tests/engine/deck-shuffle.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { freshShuffles, latestShuffle, shuffleAnnouncement } from "../../app/mat/deck-shuffle-events.ts";
import { foleyCuesFor } from "../../app/mat/foley-cues.ts";
import { commentaryFor } from "../../app/mat/commentary.ts";
import { fightLogEntries, shuffleLine } from "../../app/mat/fight-log.ts";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";

const refill = (player, cards = 18) => ({ type: "shuffle", player, reason: "refill", cards, round: 3 });
const setup = (player) => ({ type: "shuffle", player, reason: "setup", cards: 15, round: 1 });

test("the riffle and the live region pick the newest mid-match shuffle, never the opening deal", () => {
  const events = [setup(0), setup(1), { type: "attack" }, refill(1, 12), refill(0, 18)];
  assert.equal(latestShuffle(events, 0, null).seat, 0);
  assert.deepEqual(latestShuffle(events, 0, 1), { at: 3, seat: 1, cards: 12, reason: "refill" });
  assert.equal(latestShuffle(events.slice(0, 3), 0), null, "setup shuffles are never shown");
  assert.equal(latestShuffle(events, 5), null, "only events from `from` on");
  assert.equal(latestShuffle([{ type: "shuffle", player: 0, reason: "effect", cards: 1 }], 0).reason, "effect");
  const name = (seat) => ["Parry", "Riposte"][seat];
  assert.equal(shuffleAnnouncement(latestShuffle(events, 0, 0), 0, name), "Your deck was shuffled: 18 cards.");
  assert.equal(shuffleAnnouncement(latestShuffle(events, 0, 1), 0, name), "Riposte's deck was shuffled: 12 cards.");
  assert.equal(shuffleAnnouncement({ at: 0, seat: 1, cards: 1, reason: "effect" }, 0, name), "Riposte's deck was shuffled: 1 card.");
  assert.equal(shuffleAnnouncement(freshShuffles(events, 0), 0, name), "Riposte's deck was shuffled: 12 cards. Your deck was shuffled: 18 cards.", "a batch is read in order");
});

test("Paper Foley riffles for a refill or an effect (softer for someone else's deck) and stays quiet for the deal", () => {
  assert.deepEqual(foleyCuesFor([setup(0), setup(1)], 0), []);
  const [mine] = foleyCuesFor([refill(0)], 0);
  const [theirs] = foleyCuesFor([refill(1)], 0);
  assert.equal(mine.sound, "riffle"); assert.equal(theirs.sound, "riffle");
  assert.ok(theirs.intensity < mine.intensity);
  assert.match(readFileSync(new URL("../../app/ui/paper-foley.ts", import.meta.url), "utf8"), /riffle: \(ctx, at, intensity\) =>/, "synthesized like every other Foley sound");
});

test("Ringside calls a refill by the fighter's name, never with a guessed pronoun, and skips the deal", () => {
  const names = { fighter: (seat) => ["Parry", "Riposte"][seat], card: () => "a card", hp: () => 20 };
  assert.deepEqual(commentaryFor([setup(0), setup(1)], 0, names), []);
  const lines = commentaryFor([refill(1, 12)], 40, names);
  assert.ok(lines.length >= 1);
  assert.equal(lines[0].key, "shuffle");
  assert.match(lines[0].text, /Riposte/);
  const script = JSON.parse(readFileSync(new URL("../../content/commentary.json", import.meta.url), "utf8"));
  for (const line of [...script.lines.shuffle.pbp, ...script.lines.shuffle.color]) assert.doesNotMatch(line, /\b(he|she|his|her|him)\b/i);
});

test("the fight log says who shuffled and how many cards, in the player's words", () => {
  assert.equal(shuffleLine(refill(0), "You", "your", true), "You shuffle your discard pile back into your deck (18 cards).");
  assert.equal(shuffleLine(refill(1, 1), "Parry", "Parry's", false), "Parry shuffles the discard pile back into the deck (1 card).");
  assert.equal(shuffleLine({ type: "shuffle", player: 1, reason: "effect", cards: 9 }, "Parry", "Parry's", false), "Parry's deck is shuffled (9 cards).");
  assert.equal(shuffleLine(setup(0), "You", "your", true), null);
});

test("a real match's fight log carries its refills, and they are never marked as an Auto play", async () => {
  const data = await loadSecondPrintingGameData();
  const fighters = data.cards.filter((card) => card.cardType === "Character");
  const game = createSecondPrintingModeGame(data, { seed: 5, characters: [fighters[2], fighters[3]] });
  const player = game.players[1];
  player.discard.push(...player.deck.splice(0));
  game.draw(player, 1);
  const [entry] = fightLogEntries(game, 0, 5);
  assert.match(entry.line, /shuffles the discard pile back into the deck \(\d+ cards\)\./);
  assert.deepEqual(entry.seats, []);
});
