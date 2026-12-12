// LD-02: contextual dialogue is deterministic, picks whole authored conversations for exact pairs, keeps speakers on
// their own side, filters junior pairs to junior-safe records, uses only known facts, honours cooldowns, stays silent
// in campaign chapters, and files each match once.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { conditionsMet, emptyBanterMemory, fileResult, pairKey, parseBanterMemory, priorPairMatches, rememberPick, seededPick, selectInMatch, selectPostMatch, selectPreMatch } from "../../app/mat/banter.ts";

const dir = new URL("../../app/data/living-dojo/", import.meta.url);
const index = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
const voice = (id) => JSON.parse(readFileSync(new URL(`voices/${id}.json`, dir), "utf8"));
const ids = index.fighters.map((entry) => entry.id);
const context = (over = {}) => ({ matchId: "m1", mode: "match", voices: Object.fromEntries(ids.map((id) => [id, voice(id)])), triggers: index.triggers, juniorIds: index.juniorFighterIds, recent: {}, legacyRivalry: null, ...over });
const ctx = context();
// A pair with authored conversations, both variants.
const talk = ctx.voices["DDB-CHR-CORE-001"].conversations[0];
const [a, b] = talk.fighters;

test("an authored pair conversation is picked whole, and variant 2 waits for a previous meeting", () => {
  const first = selectPreMatch(ctx, { left: a, right: b, priorPairMatches: 0, facts: {} });
  assert.equal(first.kind, "conversation");
  const source = [...ctx.voices[a].conversations, ...ctx.voices[b].conversations].find((entry) => entry.id === first.id);
  assert.equal(source.conditions.minPriorPairMatches, 0, "a first meeting never uses a rematch variant");
  assert.deepEqual(first.turns.map((turn) => turn.text), source.turns.map((turn) => turn.text), "every turn, in order");
  const seen = new Set();
  for (let match = 0; match < 40; match += 1) seen.add(selectPreMatch(context({ matchId: `m${match}` }), { left: a, right: b, priorPairMatches: 2, facts: {} }).id);
  const rematchIds = new Set([...ctx.voices[a].conversations, ...ctx.voices[b].conversations].filter((entry) => pairKey(...entry.fighters) === pairKey(a, b) && entry.conditions.minPriorPairMatches === 1).map((entry) => entry.id));
  assert.ok(rematchIds.size > 0);
  assert.ok([...seen].some((id) => rematchIds.has(id)), "rematches can use the rematch variant");
  assert.ok([...seen].some((id) => !rematchIds.has(id)), "and the first-meeting variant");
});

test("speakers keep their identity when the seats swap, and the same match always says the same thing", () => {
  const ab = selectPreMatch(ctx, { left: a, right: b, priorPairMatches: 0, facts: {} });
  const ba = selectPreMatch(ctx, { left: b, right: a, priorPairMatches: 0, facts: {} });
  assert.equal(ab.id, ba.id);
  assert.deepEqual(ab.turns.map((turn) => turn.speakerId), ba.turns.map((turn) => turn.speakerId));
  assert.deepEqual(selectPreMatch(ctx, { left: a, right: b, priorPairMatches: 0, facts: {} }), ab);
});

test("a pair with the junior fighter only hears junior-safe records, or silence", () => {
  const junior = index.juniorFighterIds[0];
  const safe = (said) => !said || said.kind === "legacy" || [...ctx.voices[said.speakerId].lines, ...ctx.voices[said.speakerId].reactive, ...ctx.voices[said.speakerId].conversations].find((entry) => entry.id === said.id)?.audience === "junior_safe";
  for (const other of ids.filter((id) => id !== junior)) {
    for (const prior of [0, 1]) {
      const pick = selectPreMatch(context({ legacyRivalry: { name: "x", fighters: [junior, other], lines: ["a", "b"] } }), { left: junior, right: other, priorPairMatches: prior, facts: {} });
      assert.notEqual(pick.kind === "lines" && pick.rivalry, "x", "no adult rivalry fallback with a junior");
      const said = pick.kind === "conversation" ? pick.turns : pick.kind === "lines" ? pick.lines : [];
      assert.ok(said.every(safe), `${junior} vs ${other}`);
    }
  }
});

test("only known facts satisfy a condition, and pre-match reactive lines need them", () => {
  assert.equal(conditionsMet([{ field: "daysSinceLastPlay", op: "gte", value: 14 }], {}), false);
  assert.equal(conditionsMet([{ field: "daysSinceLastPlay", op: "gte", value: 14 }], { daysSinceLastPlay: 20 }), true);
  assert.equal(conditionsMet([{ field: "hasPlayedBefore", op: "eq", value: true }], { hasPlayedBefore: 1 }), false);
  // Two fighters with no authored conversation between them.
  const lonely = ids.find((id) => id !== a && !ctx.voices[id].conversations.some((entry) => entry.fighters.includes(a)) && !ctx.voices[a].conversations.some((entry) => entry.fighters.includes(id)));
  const returning = selectPreMatch(ctx, { left: a, right: lonely, priorPairMatches: 0, facts: { [a]: { daysSinceLastPlay: 30, hasPlayedBefore: true }, [lonely]: {} } });
  assert.equal(returning.kind, "lines");
  assert.equal(returning.lines[0].kind, "reactive");
  const plain = selectPreMatch(ctx, { left: a, right: lonely, priorPairMatches: 0, facts: { [a]: { hasPlayedBefore: true }, [lonely]: {} } });
  assert.notEqual(plain.lines[0]?.kind, "reactive");
});

test("cooldowns skip recent lines while others remain; campaign chapters stay silent", () => {
  const lonely = ids.find((id) => id !== a && !ctx.voices[a].conversations.some((entry) => entry.fighters.includes(id)) && !ctx.voices[id].conversations.some((entry) => entry.fighters.includes(a)));
  const first = selectPreMatch(ctx, { left: a, right: lonely, priorPairMatches: 0, facts: {} });
  const again = selectPreMatch(context({ recent: { [a]: [first.lines[0].id] } }), { left: a, right: lonely, priorPairMatches: 0, facts: {} });
  assert.notEqual(again.lines[0].id, first.lines[0].id);
  const campaign = context({ mode: "campaign" });
  assert.deepEqual(selectPreMatch(campaign, { left: a, right: b, priorPairMatches: 0, facts: {} }), { kind: "silence" });
  assert.equal(selectInMatch(campaign, { speakers: [{ id: a, opponent: b, facts: { elapsedActiveMatchSeconds: 999 } }] }), null);
  assert.deepEqual(selectPostMatch(campaign, { winner: a, loser: b, facts: {} }), { winner: null, loser: null });
});

test("in-match: a reactive cue when its facts hold, else a combat line only at a heavy hit", () => {
  assert.equal(selectInMatch(ctx, { speakers: [{ id: a, opponent: b, facts: { elapsedActiveMatchSeconds: 60 } }] }), null);
  assert.equal(selectInMatch(ctx, { speakers: [{ id: a, opponent: b, facts: { elapsedActiveMatchSeconds: 200 } }] })?.kind, "reactive");
  assert.equal(selectInMatch(ctx, { speakers: [{ id: a, opponent: b, facts: { opponentDefenseRatio: 0.8, opponentEligibleActions: 3 } }] }), null, "needs five eligible actions");
  assert.equal(selectInMatch(ctx, { speakers: [], heavyHit: { attacker: a, defender: b } })?.kind, "combat");
});

test("post-match: the highest-priority reactive line wins, then victory and defeat lines", () => {
  const pick = selectPostMatch(ctx, { winner: a, loser: b, facts: { [a]: { fighterWinsAfter: 1, speakerRemainingHP: 1 } } });
  assert.equal(pick.winner.kind, "reactive");
  assert.match(pick.winner.id, /one_hp_win/, "1 HP (priority 100) beats a first win (90)");
  const plain = selectPostMatch(ctx, { winner: a, loser: b, facts: {} });
  assert.equal(plain.winner.kind, "victory");
  assert.equal(plain.loser.kind, "defeat");
  assert.equal(selectPostMatch(ctx, { winner: a, loser: b, facts: {}, loserIsBoss: true }).loser, null);
});

test("the weighted pick is stable and depends only on the match, event, speaker and candidates", () => {
  const items = [{ id: "c" }, { id: "a" }, { id: "b" }];
  assert.equal(seededPick(items, "m", "e", "s").id, seededPick([...items].reverse(), "m", "e", "s").id);
  const spread = new Set(Array.from({ length: 30 }, (_, n) => seededPick(items, `m${n}`, "e", "s").id));
  assert.equal(spread.size, 3);
});

test("memory files each match once, keeps streaks, remembers picks, and survives bad data", () => {
  let memory = emptyBanterMemory();
  memory = fileResult(memory, { matchId: "x", human: a, opponent: b, humanWon: false, at: "t1", baselineWins: 4 });
  assert.equal(fileResult(memory, { matchId: "x", human: a, opponent: b, humanWon: false, at: "t2" }), memory);
  memory = fileResult(memory, { matchId: "y", human: a, opponent: b, humanWon: true, at: "t3" });
  assert.deepEqual(memory.fighters[a], { wins: 5, losses: 1, lossStreak: 0 });
  assert.equal(memory.pairs[`${a}>${b}`].winStreak, 1);
  assert.equal(memory.pairs[`${b}>${a}`].winStreak, 0);
  assert.equal(priorPairMatches(memory, a, b), 2);
  assert.equal(memory.lastPlayedAt, "t3");
  memory = rememberPick(memory, "y", "cue", { id: "line" }, [{ key: pairKey(a, b), id: "talk-1" }]);
  assert.deepEqual(memory.picks.y.cue, { id: "line" });
  assert.deepEqual(memory.recent[pairKey(a, b)], ["talk-1"]);
  assert.deepEqual(parseBanterMemory("{oops"), emptyBanterMemory());
  assert.deepEqual(parseBanterMemory(JSON.stringify({ version: 9 })), emptyBanterMemory());
});

// Draft 7 coherence (personnel-v7/Dialogue_Revision_Integration.md): only lines authored together read as a conversation.
const unconnected = (() => {
  for (const x of ids) for (const y of ids) {
    if (x >= y || index.juniorFighterIds.includes(x) || index.juniorFighterIds.includes(y)) continue;
    const linked = [...ctx.voices[x].conversations, ...ctx.voices[y].conversations].some((entry) => pairKey(...entry.fighters) === pairKey(x, y));
    if (!linked) return [x, y];
  }
  return null;
})();

test("fallback: unconnected fighters say one standalone line, never a synthetic exchange", () => {
  assert.ok(unconnected, "a pair with no authored exchange exists");
  const [x, y] = unconnected;
  for (let match = 0; match < 30; match += 1) {
    const pick = selectPreMatch(context({ matchId: `u${match}` }), { left: x, right: y, priorPairMatches: 1, facts: {} });
    assert.equal(pick.kind, "lines");
    assert.equal(pick.lines.filter(Boolean).length, 1, "exactly one speaker");
    assert.notEqual(pick.lines.find(Boolean).kind, "conversation");
  }
});

test("fallback: a reactive line has exactly one speaker", () => {
  const [x, y] = unconnected;
  const pick = selectPreMatch(ctx, { left: x, right: y, facts: { [x]: { hasPlayedBefore: true, daysSinceLastPlay: 30 }, [y]: {} } });
  if (pick.kind === "lines") assert.equal(pick.lines.filter(Boolean).length, 1);
});

test("a named rivalry plays in its authored order whichever seats the fighters take", () => {
  const rivalry = { name: "Test Rivalry", fighters: unconnected, lines: ["Setup line.", "Payoff line."] };
  for (const [left, right] of [unconnected, [...unconnected].reverse()]) {
    const pick = selectPreMatch(context({ legacyRivalry: rivalry }), { left, right, facts: {} });
    assert.equal(pick.kind, "conversation");
    assert.equal(pick.rivalry, "Test Rivalry");
    assert.deepEqual(pick.turns.map((turn) => [turn.speakerId, turn.text]), [[unconnected[0], "Setup line."], [unconnected[1], "Payoff line."]]);
  }
});

test("reply fragments (rivalry_exchange) are never picked as standalone pre-match lines", () => {
  const exchangeIds = new Set(ids.flatMap((id) => (ctx.voices[id].lines ?? []).filter((line) => line.context === "rivalry_exchange").map((line) => line.id)));
  assert.ok(exchangeIds.size > 0, "reply fragments exist in the data");
  for (const x of ids.slice(0, 12)) for (const y of ids.slice(12, 24)) {
    const pick = selectPreMatch(context({ matchId: `${x}${y}` }), { left: x, right: y, priorPairMatches: 1, facts: {} });
    if (pick.kind === "lines") for (const line of pick.lines.filter(Boolean)) assert.ok(!exchangeIds.has(line.id), line.id);
  }
});
